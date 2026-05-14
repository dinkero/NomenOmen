// ---------------------------------------------------------------------------
// MapCanvas — React + PixiJS 8 VTT canvas
//
// Architecture:
//  <div (container)>
//    <canvas (PixiJS)>
//      Stage
//        └─ worldContainer  (pan/zoom applied here)
//             ├─ backgroundSprite   zIndex=0
//             ├─ gridLayer          zIndex=10
//             ├─ lightLayer         zIndex=25
//             ├─ fogLayer           zIndex=30
//             ├─ tokenLayer         zIndex=20
//             └─ wallLayer          zIndex=40  (DM only)
//
// DM Drawing tools:
//   'fog'   → left-click to add polygon vertices; double-click/Enter to close;
//             Escape to cancel; right-click existing region to toggle revealed.
//   'wall'  → left-click to start/chain wall segments; Enter or double-click
//             to finish chain; Escape or right-click to cancel;
//             right-click existing wall to toggle door state.
//   'light' → left-click to place a light source at the pointer; right-click
//             existing light to delete it.
// ---------------------------------------------------------------------------

import { useEffect, useRef, useCallback, useState } from 'react';
import {
  Application,
  Container,
  Sprite,
  Assets,
  type FederatedPointerEvent,
  type FederatedWheelEvent,
} from 'pixi.js';
import { GridLayer } from './GridLayer';
import { TokenLayer } from './TokenLayer';
import { FogLayer } from './FogLayer';
import { WallLayer } from './WallLayer';
import { LightLayer } from './LightLayer';
import { PingLayer } from './PingLayer';
import { snapToGrid, pixelToGrid } from './gridUtils';
import { computeVisibilityPolygon } from './visibilityPolygon';
import type {
  MapCanvasProps,
  FogToolOptions,
  WallToolOptions,
  LightToolOptions,
  TokenHoverPayload,
} from './types';
import { TOKEN_DRAG_MIME, type TokenDragData } from '../session/TokenBar';
import type {
  Point,
  FogShape,
  WallType,
  DoorState,
  FogRegion,
  Wall,
  LightSource,
} from '@nomenomen/shared';

const MIN_SCALE = 0.2;
const MAX_SCALE = 4.0;
const ZOOM_SPEED = 0.001;

// Default tool options — used when parent doesn't pass them
const DEFAULT_FOG_OPTS: FogToolOptions = {
  shape: 'rectangle',
  revealOnDraw: false,
};

const DEFAULT_WALL_OPTS: WallToolOptions = {
  wallType: 'wall',
  doorState: 'closed',
  blocksVision: true,
  blocksMovement: true,
};

const DEFAULT_LIGHT_OPTS: LightToolOptions = {
  brightRadius: 4,
  dimRadius: 8,
  color: '#ffa040',
  intensity: 1,
};

// ── Drawing state types ──────────────────────────────────────────────────

interface FogDrawState {
  active: boolean;
  points: Point[]; // World-pixel polygon vertices collected so far
  cursorPt: Point | null;
}

interface WallDrawState {
  active: boolean;
  points: Point[]; // Chain of endpoints; each adjacent pair is one wall segment
  cursorPt: Point | null;
}

interface LightDrawState {
  cursorPt: Point | null;
}

export function MapCanvas({
  map,
  tokens,
  playerTokenId,
  isDm = false,
  onTokenMove,
  onTokenSelect,
  onTokenDrop,
  width,
  height,
  gridOpacity,
  fogRegions = [],
  walls = [],
  lightSources = [],
  activeTool = 'select',
  fogToolOptions,
  wallToolOptions,
  lightToolOptions,
  drawingCallbacks,
  incomingPings = [],
  onTokenHover,
  tokenHpMap,
}: MapCanvasProps) {
  // Flips to `true` once the async PixiJS `app.init()` promise resolves and all
  // layers (token, fog, wall, etc.) have been created and added to the stage.
  // This is used as a dependency in the sync effects so they re-run after init,
  // fixing a race condition where the fog layer exists but player sight hasn't
  // been computed yet (because the sync effects ran before the init promise resolved).
  const [pixiReady, setPixiReady] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const appRef = useRef<Application | null>(null);
  const worldRef = useRef<Container | null>(null);
  const gridLayerRef = useRef<GridLayer | null>(null);
  const tokenLayerRef = useRef<TokenLayer | null>(null);
  const fogLayerRef = useRef<FogLayer | null>(null);
  const wallLayerRef = useRef<WallLayer | null>(null);
  const lightLayerRef = useRef<LightLayer | null>(null);
  const pingLayerRef = useRef<PingLayer | null>(null);
  const bgSpriteRef = useRef<Sprite | null>(null);
  const imgDimsRef = useRef<{ w: number; h: number } | null>(null);
  // Track which ping IDs have already been added to avoid re-adding on array growth
  const addedPingIdsRef = useRef<Set<string>>(new Set());

  // Stable refs for the current live fog/wall/light data (for eraser hit-testing)
  const fogRegionsRef = useRef<FogRegion[]>(fogRegions);
  const wallsRef = useRef<Wall[]>(walls);
  const lightSourcesRef = useRef<LightSource[]>(lightSources);
  useEffect(() => {
    fogRegionsRef.current = fogRegions;
  }, [fogRegions]);
  useEffect(() => {
    wallsRef.current = walls;
  }, [walls]);
  useEffect(() => {
    lightSourcesRef.current = lightSources;
  }, [lightSources]);

  // Stable callback refs
  const onTokenMoveRef = useRef(onTokenMove);
  const onTokenSelectRef = useRef(onTokenSelect);
  const onTokenDropRef = useRef(onTokenDrop);
  useEffect(() => {
    onTokenMoveRef.current = onTokenMove;
  }, [onTokenMove]);
  useEffect(() => {
    onTokenSelectRef.current = onTokenSelect;
  }, [onTokenSelect]);
  useEffect(() => {
    onTokenDropRef.current = onTokenDrop;
  }, [onTokenDrop]);

  // Token hover ref
  const onTokenHoverRef = useRef(onTokenHover);
  useEffect(() => {
    onTokenHoverRef.current = onTokenHover;
  }, [onTokenHover]);

  // Track the currently hovered token id to avoid redundant callbacks
  const hoveredTokenIdRef = useRef<string | null>(null);

  // Track the player token's last known position to avoid redundant visibility
  // polygon recomputation when other tokens move.
  const lastPlayerPosRef = useRef<{ x: number; y: number } | null>(null);

  // Timer ID for deferred visibility polygon computation — lets us cancel
  // pending computations when a newer one is queued and ensures the heavy
  // raycast runs outside the current React commit, yielding to the event
  // loop so socket pings and UI interactions remain responsive.
  const visibilityTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Drawing callbacks ref
  const drawingCbRef = useRef(drawingCallbacks);
  useEffect(() => {
    drawingCbRef.current = drawingCallbacks;
  }, [drawingCallbacks]);

  // Active tool ref — keeps drawing handlers up-to-date without re-running the main effect
  const activeToolRef = useRef(activeTool);
  useEffect(() => {
    activeToolRef.current = activeTool;
  }, [activeTool]);

  // Tool options refs
  const fogOptsRef = useRef<FogToolOptions>(fogToolOptions ?? DEFAULT_FOG_OPTS);
  const wallOptsRef = useRef<WallToolOptions>(wallToolOptions ?? DEFAULT_WALL_OPTS);
  const lightOptsRef = useRef<LightToolOptions>(lightToolOptions ?? DEFAULT_LIGHT_OPTS);
  useEffect(() => {
    fogOptsRef.current = fogToolOptions ?? DEFAULT_FOG_OPTS;
  }, [fogToolOptions]);
  useEffect(() => {
    wallOptsRef.current = wallToolOptions ?? DEFAULT_WALL_OPTS;
  }, [wallToolOptions]);
  useEffect(() => {
    lightOptsRef.current = lightToolOptions ?? DEFAULT_LIGHT_OPTS;
  }, [lightToolOptions]);

  // Pan state
  const panState = useRef({ panning: false, lastX: 0, lastY: 0 });

  // Drawing state refs — mutable without re-rendering
  const fogDraw = useRef<FogDrawState>({ active: false, points: [], cursorPt: null });
  const wallDraw = useRef<WallDrawState>({ active: false, points: [], cursorPt: null });
  const lightDraw = useRef<LightDrawState>({ cursorPt: null });

  /** Fog drag-erase state: start world-pixel position of the drag rectangle. */
  const fogEraseDrag = useRef<{ active: boolean; startX: number; startY: number; curX: number; curY: number }>({
    active: false, startX: 0, startY: 0, curX: 0, curY: 0,
  });

  // ── PixiJS app initialisation ────────────────────────────────────────────

  useEffect(() => {
    if (!containerRef.current) return;

    const el = containerRef.current;
    const w = width ?? (el.clientWidth || 800);
    const h = height ?? (el.clientHeight || 600);

    const app = new Application();
    let destroyed = false;

    app
      .init({
        width: w,
        height: h,
        backgroundColor: 0x1a1a2e,
        antialias: true,
        resolution: window.devicePixelRatio || 1,
        autoDensity: true,
      })
      .then(() => {
        if (destroyed) {
          app.destroy(true);
          return;
        }

        el.appendChild(app.canvas as HTMLCanvasElement);
        appRef.current = app;

        // ── World container ─────────────────────────────────────────────────
        const world = new Container();
        world.sortableChildren = true;
        app.stage.addChild(world);
        worldRef.current = world;

        // ── Background image ─────────────────────────────────────────────────
        if (map.imageUrl) {
          Assets.load(map.imageUrl)
            .then((texture) => {
              if (destroyed) return;
              const sprite = new Sprite(texture);
              sprite.width = texture.width;
              sprite.height = texture.height;
              sprite.zIndex = 0;
              world.addChild(sprite);
              bgSpriteRef.current = sprite;
              imgDimsRef.current = { w: texture.width, h: texture.height };
              gridLayerRef.current?.refresh({
                clipWidth: texture.width,
                clipHeight: texture.height,
              });
            })
            .catch(() => {
              /* no background */
            });
        }

        // ── Grid layer (zIndex 10) ────────────────────────────────────────────
        const gridLayer = new GridLayer({
          gridWidth: map.gridWidth,
          gridHeight: map.gridHeight,
          cellPx: map.gridCellPx,
          offsetX: map.gridOffsetX ?? 0,
          offsetY: map.gridOffsetY ?? 0,
          ...(gridOpacity !== undefined ? { alpha: gridOpacity } : {}),
        });
        gridLayer.zIndex = 10;
        world.addChild(gridLayer);
        gridLayerRef.current = gridLayer;

        // ── Token layer (zIndex 20) ───────────────────────────────────────────
        const tokenLayer = new TokenLayer({
          cellPx: map.gridCellPx,
          gridWidth: map.gridWidth,
          gridHeight: map.gridHeight,
          gridOffsetX: map.gridOffsetX ?? 0,
          gridOffsetY: map.gridOffsetY ?? 0,
          playerTokenId,
          isDm,
          onTokenMove: (tokenId, x, y) => onTokenMoveRef.current?.(tokenId, x, y),
          onTokenSelect: (id) => onTokenSelectRef.current?.(id),
          getWorldTransform: () => ({ x: world.x, y: world.y, scaleX: world.scale.x }),
          getCanvasEl: () => app.canvas as HTMLCanvasElement,
          walls: wallsRef.current,
        });
        tokenLayer.zIndex = 20;
        world.addChild(tokenLayer);
        tokenLayerRef.current = tokenLayer;
        tokenLayer.sync(tokens);

        // ── Light layer (zIndex 25 — below fog, above tokens) ─────────────────
        const lightLayer = new LightLayer({ cellPx: map.gridCellPx });
        lightLayer.zIndex = 25;
        world.addChild(lightLayer);
        lightLayerRef.current = lightLayer;
        lightLayer.sync(lightSources);

        // ── Fog layer (zIndex 30) ─────────────────────────────────────────────
        const fogLayer = new FogLayer({ isDm });
        fogLayer.zIndex = 30;
        world.addChild(fogLayer);
        fogLayerRef.current = fogLayer;
        fogLayer.sync(fogRegions);
        // DM fog overlay is hidden by default; it becomes visible only while the
        // fog tool is active (controlled by the setDmFogVisible effect below).
        if (isDm) fogLayer.setDmFogVisible(activeToolRef.current === 'fog');

        // Compute player sight during init — deferred via setTimeout(0) so
        // the browser can process socket pings and other events first.
        // A brief flash of opaque fog is acceptable vs freezing the tab.
        if (!isDm && playerTokenId) {
          const pt = tokens.find((t) => t.id === playerTokenId);
          if (pt) {
            lastPlayerPosRef.current = { x: pt.x, y: pt.y };
            const initWalls = walls;
            visibilityTimerRef.current = setTimeout(() => {
              visibilityTimerRef.current = null;
              if (destroyed) return;
              const cx = (map.gridOffsetX ?? 0) + (pt.x + (pt.width ?? 1) / 2) * map.gridCellPx;
              const cy = (map.gridOffsetY ?? 0) + (pt.y + (pt.height ?? 1) / 2) * map.gridCellPx;
              const sightFeet = pt.visionRange ?? 30;
              const radiusPx = (sightFeet / 5) * map.gridCellPx;
              const poly = computeVisibilityPolygon(cx, cy, radiusPx, initWalls);
              fogLayer.setPlayerSight(cx, cy, radiusPx, poly);
            }, 0);
          }
        }

        // ── Wall layer (zIndex 40 — DM only, rendered always, alpha 0 for players)
        const wallLayer = new WallLayer();
        wallLayer.zIndex = 40;
        wallLayer.alpha = isDm ? 1 : 0; // Players don't see walls
        world.addChild(wallLayer);
        wallLayerRef.current = wallLayer;
        wallLayer.sync(walls);

        // ── Ping layer (zIndex 50 — always on top so pings are always visible)
        const pingLayer = new PingLayer();
        pingLayer.zIndex = 50;
        world.addChild(pingLayer);
        pingLayerRef.current = pingLayer;

        // ── Centre view ───────────────────────────────────────────────────────
        const mapPixelW = map.gridWidth * map.gridCellPx;
        const mapPixelH = map.gridHeight * map.gridCellPx;
        const fitScale = Math.min(w / mapPixelW, h / mapPixelH);
        world.scale.set(fitScale);
        world.x = (w - mapPixelW * fitScale) / 2;
        world.y = (h - mapPixelH * fitScale) / 2;

        // ── Stage event listeners ─────────────────────────────────────────────
        app.stage.eventMode = 'static';
        app.stage.hitArea = app.screen;

        app.stage.on('pointerdown', _onStagePointerDown);
        app.stage.on('pointermove', _onStagePointerMove);
        app.stage.on('pointerup', _onStagePointerUp);
        app.stage.on('pointerupoutside', _onStagePointerUp);
        app.stage.on('wheel', _onWheel as (e: FederatedWheelEvent) => void);

        // Signal that PixiJS and all layers are ready.  The sync effects
        // (tokens, fog, walls, etc.) include `pixiReady` in their deps so
        // they re-run now that the layer refs are populated.
        setPixiReady(true);
      });

    // ── Pointer helpers ────────────────────────────────────────────────────

    /** Convert a stage (screen) pointer position to world pixel coords. */
    function stageToWorld(sx: number, sy: number): Point {
      const world = worldRef.current!;
      return {
        x: (sx - world.x) / world.scale.x,
        y: (sy - world.y) / world.scale.y,
      };
    }

    function _onStagePointerDown(e: FederatedPointerEvent) {
      const tool = activeToolRef.current;

      // Middle button (button === 1 / scroll click): trigger ping at cursor position
      if (e.button === 1) {
        const worldPt = stageToWorld(e.globalX, e.globalY);
        drawingCbRef.current?.onPingPlace?.(worldPt);
        e.preventDefault?.();
        return;
      }

      // Right button always pans (in select tool)
      if (e.button === 2 && tool === 'select') {
        panState.current.panning = true;
        panState.current.lastX = e.globalX;
        panState.current.lastY = e.globalY;
        e.preventDefault?.();
        return;
      }

      if (e.button === 2) {
        // Right-click in drawing tools: finish/cancel
        _handleRightClick(e);
        return;
      }

      if (e.button !== 0) return;

      // Left click — route to the active tool
      switch (tool) {
        case 'fog':
          _handleFogClick(e);
          break;
        case 'wall':
          _handleWallClick(e);
          break;
        case 'light':
          _handleLightClick(e);
          break;
        case 'eraser':
          _handleEraserClick(e);
          break;
        case 'ping':
          _handlePingClick(e);
          break;
        case 'select':
          _handleSelectClick(e);
          break;
        default:
          break; // grid: TokenLayer handles pointer events internally
      }
    }

    function _onStagePointerMove(e: FederatedPointerEvent) {
      // ── Token hover detection ───────────────────────────────────────────
      // Hit-test pointer against all visible token bounding boxes (world pixels).
      // Emit onTokenHover when entering/leaving a token.
      if (onTokenHoverRef.current) {
        const wld = stageToWorld(e.globalX, e.globalY);
        const cellPx = map.gridCellPx;
        const offsetX = map.gridOffsetX ?? 0;
        const offsetY = map.gridOffsetY ?? 0;

        let hitTokenId: string | null = null;
        // Iterate in reverse zIndex order so topmost token wins
        const sortedTokens = [...tokens].sort((a, b) => (b.zIndex ?? 0) - (a.zIndex ?? 0));
        for (const t of sortedTokens) {
          const tx = offsetX + t.x * cellPx;
          const ty = offsetY + t.y * cellPx;
          const tw = (t.width ?? 1) * cellPx;
          const th = (t.height ?? 1) * cellPx;
          if (wld.x >= tx && wld.x <= tx + tw && wld.y >= ty && wld.y <= ty + th) {
            hitTokenId = t.id;
            break;
          }
        }

        if (hitTokenId !== hoveredTokenIdRef.current) {
          hoveredTokenIdRef.current = hitTokenId;
          if (hitTokenId) {
            onTokenHoverRef.current({
              tokenId: hitTokenId,
              screenX: e.clientX,
              screenY: e.clientY,
            });
          } else {
            onTokenHoverRef.current(null);
          }
        } else if (hitTokenId) {
          // Update screen position even if same token (mouse moved within token)
          onTokenHoverRef.current({ tokenId: hitTokenId, screenX: e.clientX, screenY: e.clientY });
        }
      }

      if (panState.current.panning && worldRef.current) {
        const dx = e.globalX - panState.current.lastX;
        const dy = e.globalY - panState.current.lastY;
        worldRef.current.x += dx;
        worldRef.current.y += dy;
        panState.current.lastX = e.globalX;
        panState.current.lastY = e.globalY;
        return;
      }

      const tool = activeToolRef.current;
      const rawPt = stageToWorld(e.globalX, e.globalY);
      const snappedPt = snapToGrid(
        rawPt.x,
        rawPt.y,
        map.gridCellPx,
        map.gridOffsetX ?? 0,
        map.gridOffsetY ?? 0,
      );
      const worldPt = { x: snappedPt.px, y: snappedPt.py };

      if (tool === 'fog' && fogLayerRef.current) {
        const opts = fogOptsRef.current;
        if (opts.eraseMode && fogEraseDrag.current.active) {
          // Update erase drag rectangle and show preview
          fogEraseDrag.current.curX = rawPt.x;
          fogEraseDrag.current.curY = rawPt.y;
          const { startX, startY, curX, curY } = fogEraseDrag.current;
          // Show the erase rect as a preview using the rectangle draw preview
          fogLayerRef.current.setDrawingPreview('rectangle', [
            { x: Math.min(startX, curX), y: Math.min(startY, curY) },
            { x: Math.max(startX, curX), y: Math.max(startY, curY) },
          ], null);
        } else if (!opts.eraseMode) {
          fogDraw.current.cursorPt = worldPt;
          fogLayerRef.current.setDrawingPreview(opts.shape, fogDraw.current.points, worldPt);
        }
      } else if (tool === 'wall' && wallLayerRef.current) {
        wallDraw.current.cursorPt = worldPt;
        wallLayerRef.current.setDrawingPreview(wallDraw.current.points, worldPt);
      } else if (tool === 'light' && lightLayerRef.current) {
        lightDraw.current.cursorPt = rawPt;
        const opts = lightOptsRef.current;
        lightLayerRef.current.setPlacementPreview(
          rawPt,
          opts.brightRadius,
          opts.dimRadius,
          opts.color,
        );
      }
    }

    function _onStagePointerUp() {
      panState.current.panning = false;

      // Commit fog drag-erase on pointer-up
      if (activeToolRef.current === 'fog' && fogEraseDrag.current.active) {
        _commitFogErase();
      }
    }

    // ── Fog tool ────────────────────────────────────────────────────────────

    function _handleFogClick(e: FederatedPointerEvent) {
      if (!fogLayerRef.current || !worldRef.current) return;
      const rawPt = stageToWorld(e.globalX, e.globalY);

      // Erase mode: start a drag-erase operation instead of drawing
      if (fogOptsRef.current.eraseMode) {
        fogEraseDrag.current = { active: true, startX: rawPt.x, startY: rawPt.y, curX: rawPt.x, curY: rawPt.y };
        return;
      }

      const snappedPt = snapToGrid(
        rawPt.x,
        rawPt.y,
        map.gridCellPx,
        map.gridOffsetX ?? 0,
        map.gridOffsetY ?? 0,
      );
      const worldPt = { x: snappedPt.px, y: snappedPt.py };

      // Double-click: close polygon and commit
      if (e.detail === 2 && fogDraw.current.points.length >= 3) {
        _commitFog();
        return;
      }

      fogDraw.current.active = true;
      fogDraw.current.points = [...fogDraw.current.points, worldPt];
      const opts = fogOptsRef.current;

      // For rectangle/circle, two points is enough to commit
      if (
        (opts.shape === 'rectangle' || opts.shape === 'circle') &&
        fogDraw.current.points.length === 2
      ) {
        _commitFog();
      } else {
        fogLayerRef.current.setDrawingPreview(
          opts.shape,
          fogDraw.current.points,
          fogDraw.current.cursorPt,
        );
      }
    }

    function _commitFog() {
      const pts = fogDraw.current.points;
      const opts = fogOptsRef.current;
      if (pts.length < 2) {
        _cancelFog();
        return;
      }

      drawingCbRef.current?.onFogCreate?.(opts.shape, pts, opts.revealOnDraw);
      _cancelFog();
    }

    function _cancelFog() {
      fogDraw.current = { active: false, points: [], cursorPt: null };
      fogLayerRef.current?.clearPreview();
    }

    /** Commit fog drag-erase: delete all fog regions that overlap the drag rect. */
    function _commitFogErase() {
      const { startX, startY, curX, curY } = fogEraseDrag.current;
      const eraseMinX = Math.min(startX, curX);
      const eraseMaxX = Math.max(startX, curX);
      const eraseMinY = Math.min(startY, curY);
      const eraseMaxY = Math.max(startY, curY);

      // Need minimum size to avoid accidental single-click erases
      if (eraseMaxX - eraseMinX < 5 && eraseMaxY - eraseMinY < 5) {
        fogEraseDrag.current.active = false;
        fogLayerRef.current?.clearPreview();
        return;
      }

      const cbs = drawingCbRef.current;
      for (const region of fogRegionsRef.current) {
        if (_fogRegionOverlapsRect(region, eraseMinX, eraseMinY, eraseMaxX, eraseMaxY)) {
          cbs?.onFogDelete?.(region.id);
        }
      }
      fogEraseDrag.current.active = false;
      fogLayerRef.current?.clearPreview();
    }

    /** Returns true if a fog region's bounding box overlaps the given rectangle. */
    function _fogRegionOverlapsRect(
      region: FogRegion,
      rMinX: number, rMinY: number, rMaxX: number, rMaxY: number,
    ): boolean {
      const pts = region.points;
      if (pts.length === 0) return false;

      if (region.shape === 'rectangle') {
        if (pts.length < 2) return false;
        const fMinX = Math.min(pts[0]!.x, pts[1]!.x);
        const fMaxX = Math.max(pts[0]!.x, pts[1]!.x);
        const fMinY = Math.min(pts[0]!.y, pts[1]!.y);
        const fMaxY = Math.max(pts[0]!.y, pts[1]!.y);
        return fMinX <= rMaxX && fMaxX >= rMinX && fMinY <= rMaxY && fMaxY >= rMinY;
      }

      if (region.shape === 'circle') {
        if (pts.length < 2) return false;
        const cx = pts[0]!.x;
        const cy = pts[0]!.y;
        const r = Math.sqrt((pts[1]!.x - cx) ** 2 + (pts[1]!.y - cy) ** 2);
        // Circle overlaps rect if the closest point on rect to circle center is within r
        const closestX = Math.max(rMinX, Math.min(cx, rMaxX));
        const closestY = Math.max(rMinY, Math.min(cy, rMaxY));
        const dx = cx - closestX;
        const dy = cy - closestY;
        return dx * dx + dy * dy <= r * r;
      }

      // Polygon: check if any vertex is inside the rect, or rect center in polygon
      for (const pt of pts) {
        if (pt.x >= rMinX && pt.x <= rMaxX && pt.y >= rMinY && pt.y <= rMaxY) return true;
      }
      // Also check if rect center is inside polygon (catches fully-contained rects)
      const rcx = (rMinX + rMaxX) / 2;
      const rcy = (rMinY + rMaxY) / 2;
      return _pointInPolygon({ x: rcx, y: rcy }, pts);
    }

    function _pointInPolygon(pt: Point, pts: Point[]): boolean {
      let inside = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const xi = pts[i]!.x; const yi = pts[i]!.y;
        const xj = pts[j]!.x; const yj = pts[j]!.y;
        const intersect = yi > pt.y !== yj > pt.y &&
          pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi) + xi;
        if (intersect) inside = !inside;
      }
      return inside;
    }

    // ── Wall tool ───────────────────────────────────────────────────────────

    function _handleWallClick(e: FederatedPointerEvent) {
      if (!wallLayerRef.current || !worldRef.current) return;
      const rawPt = stageToWorld(e.globalX, e.globalY);
      const snappedPt = snapToGrid(
        rawPt.x,
        rawPt.y,
        map.gridCellPx,
        map.gridOffsetX ?? 0,
        map.gridOffsetY ?? 0,
      );
      const worldPt = { x: snappedPt.px, y: snappedPt.py };

      // Double-click: end the chain at this point (don't add duplicate)
      if (e.detail === 2) {
        // Emit the last segment if there are at least 2 points
        if (wallDraw.current.points.length >= 2) {
          _flushWallSegments();
        }
        _cancelWall();
        return;
      }

      wallDraw.current.active = true;
      wallDraw.current.points = [...wallDraw.current.points, worldPt];

      // Each new point (beyond the first) creates a wall segment from prev → new
      if (wallDraw.current.points.length >= 2) {
        const allPts = wallDraw.current.points;
        const prev = allPts[allPts.length - 2]!;
        const cur = allPts[allPts.length - 1]!;
        const opts = wallOptsRef.current;
        drawingCbRef.current?.onWallCreate?.(prev, cur, {
          wallType: opts.wallType,
          doorState: opts.wallType === 'door' ? opts.doorState : null,
          blocksVision: opts.blocksVision,
          blocksMovement: opts.blocksMovement,
        });
      }

      wallLayerRef.current.setDrawingPreview(wallDraw.current.points, wallDraw.current.cursorPt);
    }

    function _flushWallSegments() {
      // All segments already emitted point-by-point in _handleWallClick
    }

    function _cancelWall() {
      wallDraw.current = { active: false, points: [], cursorPt: null };
      wallLayerRef.current?.clearPreview();
    }

    // ── Light tool ──────────────────────────────────────────────────────────

    function _handleLightClick(e: FederatedPointerEvent) {
      if (!lightLayerRef.current || !worldRef.current) return;
      const worldPt = stageToWorld(e.globalX, e.globalY);
      const opts = lightOptsRef.current;
      drawingCbRef.current?.onLightCreate?.(worldPt, opts);
    }

    // ── Eraser tool ─────────────────────────────────────────────────────────
    //
    // Hit-test walls (nearest segment endpoint within 20px), fog regions
    // (point-in-polygon), and light sources (nearest source within 30px).
    // Deletes the first matching element found in priority order:
    //   wall segment → fog region → light source

    function _handleEraserClick(e: FederatedPointerEvent) {
      const worldPt = stageToWorld(e.globalX, e.globalY);
      const cbs = drawingCbRef.current;

      // 1. Wall — find nearest segment whose midpoint or any endpoint is within 20px
      const WALL_HIT_RADIUS = 20;
      let closestWallId: string | null = null;
      let closestWallDist = Infinity;
      for (const wall of wallsRef.current) {
        // Distance from worldPt to the wall segment (line-segment distance)
        const d = _distPointToSegment(
          worldPt.x,
          worldPt.y,
          wall.start.x,
          wall.start.y,
          wall.end.x,
          wall.end.y,
        );
        if (d < WALL_HIT_RADIUS && d < closestWallDist) {
          closestWallDist = d;
          closestWallId = wall.id;
        }
      }
      if (closestWallId) {
        cbs?.onWallDelete?.(closestWallId);
        return;
      }

      // 2. Fog region — point-in-polygon / bounding box test
      for (const region of fogRegionsRef.current) {
        if (_pointInFogRegion(worldPt, region)) {
          cbs?.onFogDelete?.(region.id);
          return;
        }
      }

      // 3. Light source — nearest within 30px
      const LIGHT_HIT_RADIUS = 30;
      let closestLightId: string | null = null;
      let closestLightDist = Infinity;
      for (const ls of lightSourcesRef.current) {
        const dx = worldPt.x - ls.position.x;
        const dy = worldPt.y - ls.position.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < LIGHT_HIT_RADIUS && d < closestLightDist) {
          closestLightDist = d;
          closestLightId = ls.id;
        }
      }
      if (closestLightId) {
        cbs?.onLightDelete?.(closestLightId);
      }
    }

    /** Minimum distance from point (px,py) to line segment (x1,y1)→(x2,y2). */
    function _distPointToSegment(
      px: number,
      py: number,
      x1: number,
      y1: number,
      x2: number,
      y2: number,
    ): number {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const lenSq = dx * dx + dy * dy;
      if (lenSq === 0) return Math.sqrt((px - x1) ** 2 + (py - y1) ** 2);
      const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
      const nx = x1 + t * dx;
      const ny = y1 + t * dy;
      return Math.sqrt((px - nx) ** 2 + (py - ny) ** 2);
    }

    /** Returns true if worldPt is inside the given fog region (any shape). */
    function _pointInFogRegion(pt: { x: number; y: number }, region: FogRegion): boolean {
      const pts = region.points;
      if (pts.length === 0) return false;

      if (region.shape === 'circle') {
        // pts[0] = center, pts[1] = rim point  (radius = distance between them)
        if (pts.length < 2) return false;
        const cx = pts[0]!.x;
        const cy = pts[0]!.y;
        const rx = pts[1]!.x;
        const ry = pts[1]!.y;
        const r = Math.sqrt((rx - cx) ** 2 + (ry - cy) ** 2);
        const HIT_MARGIN = 20;
        return Math.sqrt((pt.x - cx) ** 2 + (pt.y - cy) ** 2) <= r + HIT_MARGIN;
      }

      if (region.shape === 'rectangle') {
        // pts[0] = top-left, pts[1] = bottom-right
        if (pts.length < 2) return false;
        const minX = Math.min(pts[0]!.x, pts[1]!.x);
        const maxX = Math.max(pts[0]!.x, pts[1]!.x);
        const minY = Math.min(pts[0]!.y, pts[1]!.y);
        const maxY = Math.max(pts[0]!.y, pts[1]!.y);
        return pt.x >= minX && pt.x <= maxX && pt.y >= minY && pt.y <= maxY;
      }

      // polygon — ray-casting
      let inside = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const xi = pts[i]!.x;
        const yi = pts[i]!.y;
        const xj = pts[j]!.x;
        const yj = pts[j]!.y;
        const intersect =
          yi > pt.y !== yj > pt.y && pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi) + xi;
        if (intersect) inside = !inside;
      }
      return inside;
    }

    // ── Ping tool ───────────────────────────────────────────────────────────

    function _handlePingClick(e: FederatedPointerEvent) {
      const worldPt = stageToWorld(e.globalX, e.globalY);
      drawingCbRef.current?.onPingPlace?.(worldPt);
    }

    // ── Select tool — wall click detection ──────────────────────────────────

    function _handleSelectClick(e: FederatedPointerEvent) {
      const worldPt = stageToWorld(e.globalX, e.globalY);
      const WALL_HIT_RADIUS = 20 / (worldRef.current?.scale.x ?? 1);

      let closestWallId: string | null = null;
      let closestWallDist = Infinity;
      for (const wall of wallsRef.current) {
        const d = _distPointToSegment(
          worldPt.x,
          worldPt.y,
          wall.start.x,
          wall.start.y,
          wall.end.x,
          wall.end.y,
        );
        if (d < WALL_HIT_RADIUS && d < closestWallDist) {
          closestWallDist = d;
          closestWallId = wall.id;
        }
      }
      drawingCbRef.current?.onWallSelect?.(closestWallId);
    }

    // ── Right-click handling ─────────────────────────────────────────────────

    function _handleRightClick(e: FederatedPointerEvent) {
      const tool = activeToolRef.current;

      if (tool === 'fog') {
        if (fogDraw.current.points.length >= 3) {
          _commitFog();
        } else {
          _cancelFog();
        }
        return;
      }

      if (tool === 'wall') {
        _cancelWall();
        return;
      }

      // Pan on right-click in non-drawing tools
      panState.current.panning = true;
      panState.current.lastX = e.globalX;
      panState.current.lastY = e.globalY;
    }

    // ── Wheel ────────────────────────────────────────────────────────────────

    function _onWheel(e: WheelEvent) {
      if (!worldRef.current || !appRef.current) return;
      e.preventDefault();
      const scaleChange = -e.deltaY * ZOOM_SPEED;
      const newScale = Math.max(
        MIN_SCALE,
        Math.min(MAX_SCALE, worldRef.current.scale.x + scaleChange),
      );
      const pointer = appRef.current.renderer.events.pointer;
      const px = pointer.x;
      const py = pointer.y;
      const worldBefore = worldRef.current.scale.x;
      const ratio = newScale / worldBefore;
      worldRef.current.x = px - (px - worldRef.current.x) * ratio;
      worldRef.current.y = py - (py - worldRef.current.y) * ratio;
      worldRef.current.scale.set(newScale);
    }

    // Resize observer
    const resizeObs = new ResizeObserver(() => {
      if (!appRef.current || !containerRef.current) return;
      const rw = width ?? containerRef.current.clientWidth;
      const rh = height ?? containerRef.current.clientHeight;
      appRef.current.renderer.resize(rw, rh);
      appRef.current.stage.hitArea = appRef.current.screen;
    });
    resizeObs.observe(el);

    return () => {
      destroyed = true;
      setPixiReady(false);
      resizeObs.disconnect();
      // Cancel any pending visibility polygon computation
      if (visibilityTimerRef.current) {
        clearTimeout(visibilityTimerRef.current);
        visibilityTimerRef.current = null;
      }
      if (appRef.current) {
        appRef.current.destroy(true);
        appRef.current = null;
      }
      worldRef.current = null;
      gridLayerRef.current = null;
      tokenLayerRef.current = null;
      fogLayerRef.current = null;
      wallLayerRef.current = null;
      lightLayerRef.current = null;
      pingLayerRef.current = null;
      bgSpriteRef.current = null;
      imgDimsRef.current = null;
      addedPingIdsRef.current.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map.id]);

  // ── Keyboard events — finish/cancel drawing ─────────────────────────────

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const tool = activeToolRef.current;

      // ── Arrow key token movement ─────────────────────────────────────────
      // Only active on the 'select' tool when no input/textarea is focused
      const tag = (e.target as HTMLElement | null)?.tagName ?? '';
      const isTyping =
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        (e.target as HTMLElement | null)?.isContentEditable;
      if (!isTyping && tool === 'select') {
        let dx = 0;
        let dy = 0;
        if (e.key === 'ArrowLeft') dx = -1;
        else if (e.key === 'ArrowRight') dx = 1;
        else if (e.key === 'ArrowUp') dy = -1;
        else if (e.key === 'ArrowDown') dy = 1;

        if (dx !== 0 || dy !== 0) {
          const moved = tokenLayerRef.current?.moveSelected(dx, dy);
          if (moved) {
            // Prevent the browser from scrolling the page
            e.preventDefault();
          }
        }
      }

      if (e.key === 'Escape') {
        if (tool === 'fog') {
          fogDraw.current = { active: false, points: [], cursorPt: null };
          fogLayerRef.current?.clearPreview();
        } else if (tool === 'wall') {
          wallDraw.current = { active: false, points: [], cursorPt: null };
          wallLayerRef.current?.clearPreview();
        } else if (tool === 'light') {
          lightDraw.current = { cursorPt: null };
          lightLayerRef.current?.clearPreview();
        }
      }
      if (e.key === 'Enter') {
        if (tool === 'fog') {
          const pts = fogDraw.current.points;
          const opts = fogOptsRef.current;
          if (pts.length >= 3 || (opts.shape !== 'polygon' && pts.length >= 2)) {
            drawingCbRef.current?.onFogCreate?.(opts.shape, pts, opts.revealOnDraw);
          }
          fogDraw.current = { active: false, points: [], cursorPt: null };
          fogLayerRef.current?.clearPreview();
        } else if (tool === 'wall') {
          // Segments are committed on each click; Enter ends the chain
          wallDraw.current = { active: false, points: [], cursorPt: null };
          wallLayerRef.current?.clearPreview();
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // ── React to imageUrl changes ────────────────────────────────────────────

  useEffect(() => {
    const world = worldRef.current;
    if (!world || !appRef.current) return;

    if (bgSpriteRef.current) {
      world.removeChild(bgSpriteRef.current);
      bgSpriteRef.current.destroy();
      bgSpriteRef.current = null;
      imgDimsRef.current = null;
    }

    if (map.imageUrl) {
      const url = map.imageUrl;
      Assets.load(url)
        .then((texture) => {
          const world = worldRef.current;
          const pixi = appRef.current;
          if (!world || !pixi) return;
          const sprite = new Sprite(texture);
          sprite.width = texture.width;
          sprite.height = texture.height;
          sprite.zIndex = 0;
          world.addChild(sprite);
          bgSpriteRef.current = sprite;
          imgDimsRef.current = { w: texture.width, h: texture.height };
          gridLayerRef.current?.refresh({ clipWidth: texture.width, clipHeight: texture.height });
          const vw = pixi.screen.width;
          const vh = pixi.screen.height;
          const fitScale = Math.min(vw / texture.width, vh / texture.height);
          world.scale.set(fitScale);
          world.x = (vw - texture.width * fitScale) / 2;
          world.y = (vh - texture.height * fitScale) / 2;
        })
        .catch(() => {
          /* no background */
        });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map.imageUrl]);

  // ── React to grid setting changes ────────────────────────────────────────

  useEffect(() => {
    if (!gridLayerRef.current || !tokenLayerRef.current) return;

    gridLayerRef.current.refresh({
      gridWidth: map.gridWidth,
      gridHeight: map.gridHeight,
      cellPx: map.gridCellPx,
      offsetX: map.gridOffsetX ?? 0,
      offsetY: map.gridOffsetY ?? 0,
      ...(gridOpacity !== undefined ? { alpha: gridOpacity } : {}),
      ...(imgDimsRef.current
        ? { clipWidth: imgDimsRef.current.w, clipHeight: imgDimsRef.current.h }
        : {}),
    });

    tokenLayerRef.current.updateGrid({
      cellPx: map.gridCellPx,
      gridOffsetX: map.gridOffsetX ?? 0,
      gridOffsetY: map.gridOffsetY ?? 0,
      gridWidth: map.gridWidth,
      gridHeight: map.gridHeight,
    });
    tokenLayerRef.current.sync(tokens);

    lightLayerRef.current?.updateCellPx(map.gridCellPx);
    lightLayerRef.current?.sync(lightSources, map.gridCellPx);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    map.gridCellPx,
    map.gridOffsetX,
    map.gridOffsetY,
    map.gridWidth,
    map.gridHeight,
    gridOpacity,
  ]);

  // ── Sync tokens ─────────────────────────────────────────────────────────

  useEffect(() => {
    tokenLayerRef.current?.sync(tokens);

    // Update player sight in FogLayer when the PLAYER'S token moves.
    // Skip the expensive visibility polygon computation if the player's
    // token position hasn't changed — other tokens moving shouldn't trigger it.
    if (!isDm && playerTokenId && fogLayerRef.current) {
      const playerToken = tokens.find((t) => t.id === playerTokenId);
      if (playerToken) {
        const lastPos = lastPlayerPosRef.current;
        const posChanged = !lastPos || lastPos.x !== playerToken.x || lastPos.y !== playerToken.y;

        if (posChanged) {
          lastPlayerPosRef.current = { x: playerToken.x, y: playerToken.y };

          // Defer the expensive raycast to a setTimeout(0) so the browser
          // can process socket pings and other events between React commits.
          // Cancel any pending computation first.
          if (visibilityTimerRef.current) clearTimeout(visibilityTimerRef.current);
          const fogLayer = fogLayerRef.current;
          const currentWalls = wallsRef.current;
          visibilityTimerRef.current = setTimeout(() => {
            visibilityTimerRef.current = null;
            const cellPx = map.gridCellPx;
            const offsetX = map.gridOffsetX ?? 0;
            const offsetY = map.gridOffsetY ?? 0;
            const wCells = playerToken.width ?? 1;
            const hCells = playerToken.height ?? 1;
            const cx = offsetX + (playerToken.x + wCells / 2) * cellPx;
            const cy = offsetY + (playerToken.y + hCells / 2) * cellPx;
            const sightFeet = playerToken.visionRange ?? 30;
            const radiusPx = (sightFeet / 5) * cellPx;
            const polygon = computeVisibilityPolygon(cx, cy, radiusPx, currentWalls);
            fogLayer.setPlayerSight(cx, cy, radiusPx, polygon);
          }, 0);
        }
      } else {
        if (visibilityTimerRef.current) clearTimeout(visibilityTimerRef.current);
        lastPlayerPosRef.current = null;
        fogLayerRef.current.clearPlayerSight();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tokens, isDm, playerTokenId, map.gridCellPx, map.gridOffsetX, map.gridOffsetY, pixiReady]);

  useEffect(() => {
    if (!tokenLayerRef.current) return;
    tokenLayerRef.current.updateOptions({ playerTokenId, isDm });
    tokenLayerRef.current.sync(tokens);
    // Update wall layer visibility
    if (wallLayerRef.current) {
      wallLayerRef.current.alpha = isDm ? 1 : 0;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playerTokenId, isDm, pixiReady]);

  // ── Fast-path HP bar updates ─────────────────────────────────────────────
  // When tokenHpMap changes (DM edits HP or socket broadcasts hp_update),
  // only redraw the HP bar graphics — skip the full token sync to avoid
  // triggering an expensive visibility polygon recompute.
  useEffect(() => {
    if (!tokenLayerRef.current || !tokenHpMap) return;
    tokenLayerRef.current.updateHpBars(tokenHpMap);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tokenHpMap]);

  // Keep FogLayer role mode in sync with live auth/session state.
  // The layer is created once per map.id; if isDm flips after reconnect/auth
  // refresh, the fog layout must be rebuilt and re-synced for the new role.
  useEffect(() => {
    if (!fogLayerRef.current) return;
    fogLayerRef.current.setIsDm(isDm);
    fogLayerRef.current.sync(fogRegions);
  }, [isDm, fogRegions, pixiReady]);

  // ── DM fog visibility — only show fog overlay while fog tool is active ───

  useEffect(() => {
    if (!isDm) return;
    fogLayerRef.current?.setDmFogVisible(activeTool === 'fog');
  }, [isDm, activeTool, pixiReady]);

  // ── Sync fog regions ─────────────────────────────────────────────────────

  useEffect(() => {
    fogLayerRef.current?.sync(fogRegions);
  }, [fogRegions, pixiReady]);

  // ── Sync walls ───────────────────────────────────────────────────────────

  useEffect(() => {
    wallLayerRef.current?.sync(walls);
    // Also update the token layer so movement blocking uses the latest walls
    tokenLayerRef.current?.updateWalls(walls);

    // Recompute player sight polygon when walls change (walls affect LOS).
    // Deferred via setTimeout(0) to yield to the event loop.
    if (!isDm && playerTokenId && fogLayerRef.current) {
      const playerToken = tokens.find((t) => t.id === playerTokenId);
      if (playerToken) {
        if (visibilityTimerRef.current) clearTimeout(visibilityTimerRef.current);
        const fogLayer = fogLayerRef.current;
        const currentWalls = walls;
        visibilityTimerRef.current = setTimeout(() => {
          visibilityTimerRef.current = null;
          const cellPx = map.gridCellPx;
          const offsetX = map.gridOffsetX ?? 0;
          const offsetY = map.gridOffsetY ?? 0;
          const wCells = playerToken.width ?? 1;
          const hCells = playerToken.height ?? 1;
          const cx = offsetX + (playerToken.x + wCells / 2) * cellPx;
          const cy = offsetY + (playerToken.y + hCells / 2) * cellPx;
          const sightFeet = playerToken.visionRange ?? 30;
          const radiusPx = (sightFeet / 5) * cellPx;
          const polygon = computeVisibilityPolygon(cx, cy, radiusPx, currentWalls);
          fogLayer.setPlayerSight(cx, cy, radiusPx, polygon);
        }, 0);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [walls, pixiReady]);

  // ── Sync light sources ───────────────────────────────────────────────────

  useEffect(() => {
    lightLayerRef.current?.sync(lightSources);
  }, [lightSources, pixiReady]);

  // ── Incoming pings (from socket) ─────────────────────────────────────────
  // Each new entry in incomingPings triggers an animated ping on the canvas.
  // We track already-added ping IDs so that when the array grows we only
  // trigger the animation for newly-added entries, not all previous ones.

  useEffect(() => {
    if (!pingLayerRef.current || incomingPings.length === 0) return;
    for (const ping of incomingPings) {
      if (addedPingIdsRef.current.has(ping.pingId)) continue;
      addedPingIdsRef.current.add(ping.pingId);
      pingLayerRef.current.addPing(ping.pingId, { x: ping.x, y: ping.y }, ping.color ?? undefined);
    }
  }, [incomingPings]);

  // ── Tool change — clear any in-progress drawing ───────────────────────────

  useEffect(() => {
    // When tool switches away from fog/wall/light, clear in-progress drawing
    if (activeTool !== 'fog') {
      fogDraw.current = { active: false, points: [], cursorPt: null };
      fogLayerRef.current?.clearPreview();
    }
    if (activeTool !== 'wall') {
      wallDraw.current = { active: false, points: [], cursorPt: null };
      wallLayerRef.current?.clearPreview();
    }
    if (activeTool !== 'light') {
      lightDraw.current = { cursorPt: null };
      lightLayerRef.current?.clearPreview();
    }
    // Update fog layer isDm (in case we need different rendering for tool mode)
    // Nothing to update here — isDm covers this already
  }, [activeTool]);

  // ── Cursor style based on active tool ─────────────────────────────────────

  const cursorStyle = (() => {
    switch (activeTool) {
      case 'fog':
        return 'crosshair';
      case 'wall':
        return 'crosshair';
      case 'light':
        return 'cell';
      default:
        return 'default';
    }
  })();

  const canvasStyle: React.CSSProperties = {
    width: width ? `${width}px` : '100%',
    height: height ? `${height}px` : '100%',
    display: 'block',
    overflow: 'hidden',
    position: 'relative',
    background: '#1a1a2e',
    borderRadius: '0.5rem',
    cursor: cursorStyle,
  };

  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
  }, []);

  // ── HTML5 drag-and-drop ──────────────────────────────────────────────────

  const handleDragOver = useCallback((e: React.DragEvent) => {
    if (e.dataTransfer.types.includes(TOKEN_DRAG_MIME)) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    }
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      const raw = e.dataTransfer.getData(TOKEN_DRAG_MIME);
      if (!raw) return;
      e.preventDefault();

      let data: TokenDragData;
      try {
        data = JSON.parse(raw) as TokenDragData;
      } catch {
        return;
      }
      if (data.source !== 'token-bar') return;

      const world = worldRef.current;
      const app = appRef.current;
      if (!world || !app) return;

      const canvasEl = app.canvas as HTMLCanvasElement;
      const rect = canvasEl.getBoundingClientRect();
      const scale = world.scale.x || 1;

      const worldX = (e.clientX - rect.left - world.x) / scale;
      const worldY = (e.clientY - rect.top - world.y) / scale;

      const cellPx = map.gridCellPx;
      const offsetX = map.gridOffsetX ?? 0;
      const offsetY = map.gridOffsetY ?? 0;
      const snapped = snapToGrid(worldX, worldY, cellPx, offsetX, offsetY);
      const grid = pixelToGrid(snapped.px, snapped.py, cellPx, offsetX, offsetY);

      const gx = Math.max(0, Math.min(grid.gx, map.gridWidth - (data.width ?? 1)));
      const gy = Math.max(0, Math.min(grid.gy, map.gridHeight - (data.height ?? 1)));

      // Parse extra bestiary fields from the drag data (if present)
      const extra = data as TokenDragData & {
        hpAverage?: number;
        hpFormula?: string | null;
        ac?: number;
        cr?: string;
        monsterId?: string;
      };

      onTokenDropRef.current?.(
        {
          presetId: data.presetId,
          imageUrl: data.imageUrl,
          color: data.iconColor,
          label: data.label,
          tokenType: data.tokenType,
          width: data.width,
          height: data.height,
          characterId: data.characterId,
          // Bestiary fields — only present when dragged from bestiary panel
          hpAverage: extra.hpAverage,
          hpFormula: extra.hpFormula,
          ac: extra.ac,
          cr: extra.cr,
          monsterId: extra.monsterId,
        },
        gx,
        gy,
      );
    },
    [map.gridCellPx, map.gridOffsetX, map.gridOffsetY, map.gridWidth, map.gridHeight],
  );

  return (
    <div
      ref={containerRef}
      style={canvasStyle}
      onContextMenu={handleContextMenu}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      aria-label={`VTT map canvas: ${map.name}`}
    />
  );
}
