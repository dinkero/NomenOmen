// ---------------------------------------------------------------------------
// MapCanvas — React + PixiJS 8 VTT canvas
//
// Architecture:
//  <div (container)>
//    <canvas (PixiJS)>
//      Stage
//        └─ worldContainer  (pan/zoom applied here)
//             ├─ backgroundSprite
//             ├─ gridLayer
//             └─ tokenLayer
// ---------------------------------------------------------------------------

import { useEffect, useRef, useCallback } from 'react';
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
import { snapToGrid, pixelToGrid } from './gridUtils';
import type { MapCanvasProps } from './types';
import { TOKEN_DRAG_MIME, type TokenDragData } from '../session/TokenBar';

const MIN_SCALE = 0.2;
const MAX_SCALE = 4.0;
const ZOOM_SPEED = 0.001;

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
}: MapCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const appRef = useRef<Application | null>(null);
  const worldRef = useRef<Container | null>(null);
  const gridLayerRef = useRef<GridLayer | null>(null);
  const tokenLayerRef = useRef<TokenLayer | null>(null);
  const bgSpriteRef = useRef<Sprite | null>(null);
  /** Native image pixel dimensions — used to clip the grid to the image bounds. */
  const imgDimsRef = useRef<{ w: number; h: number } | null>(null);

  // Stable callback refs — the TokenLayer closure captures these refs so it
  // always calls the *latest* callback even if the prop identity changes.
  // This avoids stale-closure bugs after map re-initialisation or React re-renders.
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

  // Pan state
  const panState = useRef({
    panning: false,
    lastX: 0,
    lastY: 0,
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

        // ── World container (holds everything) ──────────────────────────────
        const world = new Container();
        world.sortableChildren = true;
        app.stage.addChild(world);
        worldRef.current = world;

        // ── Background image ─────────────────────────────────────────────────
        // The sprite is sized to the image's native pixel dimensions so it is
        // never stretched.  The grid overlay sits on top at its own spacing.
        if (map.imageUrl) {
          Assets.load(map.imageUrl)
            .then((texture) => {
              if (destroyed) return;
              const sprite = new Sprite(texture);
              // Keep native texture dimensions — no stretching
              sprite.width = texture.width;
              sprite.height = texture.height;
              sprite.zIndex = 0;
              world.addChild(sprite);
              bgSpriteRef.current = sprite;
              imgDimsRef.current = { w: texture.width, h: texture.height };

              // Update grid clip to match the actual image dimensions
              gridLayerRef.current?.refresh({
                clipWidth: texture.width,
                clipHeight: texture.height,
              });
            })
            .catch(() => {
              /* no background — fine */
            });
        }

        // ── Grid layer ────────────────────────────────────────────────────────
        const gridLayer = new GridLayer({
          gridWidth: map.gridWidth,
          gridHeight: map.gridHeight,
          cellPx: map.gridCellPx,
          offsetX: map.gridOffsetX ?? 0,
          offsetY: map.gridOffsetY ?? 0,
          ...(gridOpacity !== undefined ? { alpha: gridOpacity } : {}),
          // clipWidth/clipHeight will be set once the image loads
        });
        gridLayer.zIndex = 10;
        world.addChild(gridLayer);
        gridLayerRef.current = gridLayer;

        // ── Token layer ───────────────────────────────────────────────────────
        const tokenLayer = new TokenLayer({
          cellPx: map.gridCellPx,
          gridWidth: map.gridWidth,
          gridHeight: map.gridHeight,
          gridOffsetX: map.gridOffsetX ?? 0,
          gridOffsetY: map.gridOffsetY ?? 0,
          playerTokenId,
          isDm,
          // Use stable refs so the TokenLayer always dispatches to the latest
          // callback without recreating the whole layer on each render.
          onTokenMove: (tokenId, x, y) => onTokenMoveRef.current?.(tokenId, x, y),
          onTokenSelect: (id) => onTokenSelectRef.current?.(id),
          // Supply live world-container transform so drag math stays correct
          // after any pan/zoom change.
          getWorldTransform: () => ({
            x: world.x,
            y: world.y,
            scaleX: world.scale.x,
          }),
          // Supply the canvas DOM element for bounding-rect lookups.
          getCanvasEl: () => app.canvas as HTMLCanvasElement,
        });
        tokenLayer.zIndex = 20;
        world.addChild(tokenLayer);
        tokenLayerRef.current = tokenLayer;
        tokenLayer.sync(tokens);

        // ── Centre view — fit the entire map into the viewport ──────────────
        const mapPixelW = map.gridWidth * map.gridCellPx;
        const mapPixelH = map.gridHeight * map.gridCellPx;
        const fitScale = Math.min(w / mapPixelW, h / mapPixelH);
        world.scale.set(fitScale);
        world.x = (w - mapPixelW * fitScale) / 2;
        world.y = (h - mapPixelH * fitScale) / 2;

        // ── Pan / zoom event listeners ────────────────────────────────────────
        app.stage.eventMode = 'static';
        app.stage.hitArea = app.screen;

        app.stage.on('pointerdown', _onStagePointerDown);
        app.stage.on('pointermove', _onStagePointerMove);
        app.stage.on('pointerup', _onStagePointerUp);
        app.stage.on('pointerupoutside', _onStagePointerUp);
        app.stage.on('wheel', _onWheel as (e: FederatedWheelEvent) => void);
      });

    // ── Pointer event handlers (defined as closures so they can reference world) ──

    function _onStagePointerDown(e: FederatedPointerEvent) {
      // Middle-button or right-button → pan
      if (e.button === 1 || e.button === 2) {
        panState.current.panning = true;
        panState.current.lastX = e.globalX;
        panState.current.lastY = e.globalY;
        e.preventDefault?.();
      }
    }

    function _onStagePointerMove(e: FederatedPointerEvent) {
      if (!panState.current.panning || !worldRef.current) return;
      const dx = e.globalX - panState.current.lastX;
      const dy = e.globalY - panState.current.lastY;
      worldRef.current.x += dx;
      worldRef.current.y += dy;
      panState.current.lastX = e.globalX;
      panState.current.lastY = e.globalY;
    }

    function _onStagePointerUp() {
      panState.current.panning = false;
    }

    function _onWheel(e: WheelEvent) {
      if (!worldRef.current || !appRef.current) return;
      e.preventDefault();

      const scaleChange = -e.deltaY * ZOOM_SPEED;
      const newScale = Math.max(
        MIN_SCALE,
        Math.min(MAX_SCALE, worldRef.current.scale.x + scaleChange),
      );

      // Zoom toward pointer position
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
      resizeObs.disconnect();
      if (appRef.current) {
        appRef.current.destroy(true);
        appRef.current = null;
      }
      worldRef.current = null;
      gridLayerRef.current = null;
      tokenLayerRef.current = null;
      bgSpriteRef.current = null;
      imgDimsRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map.id]); // Re-init when map changes

  // ── React to imageUrl changes (without full PixiJS reinit) ───────────────

  useEffect(() => {
    const world = worldRef.current;
    if (!world || !appRef.current) return;

    // Remove old background sprite if any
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
          // Keep native texture dimensions — no stretching
          sprite.width = texture.width;
          sprite.height = texture.height;
          sprite.zIndex = 0;
          world.addChild(sprite);
          bgSpriteRef.current = sprite;
          imgDimsRef.current = { w: texture.width, h: texture.height };

          // Clip the grid to the image bounds
          gridLayerRef.current?.refresh({
            clipWidth: texture.width,
            clipHeight: texture.height,
          });

          // Fit the view to the new image so the entire map is visible
          const vw = pixi.screen.width;
          const vh = pixi.screen.height;
          const fitScale = Math.min(vw / texture.width, vh / texture.height);
          world.scale.set(fitScale);
          world.x = (vw - texture.width * fitScale) / 2;
          world.y = (vh - texture.height * fitScale) / 2;
        })
        .catch(() => {
          /* no background — fine */
        });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map.imageUrl]);

  // ── React to grid setting changes (cellPx, offset) ───────────────────────

  useEffect(() => {
    if (!gridLayerRef.current || !tokenLayerRef.current) return;

    gridLayerRef.current.refresh({
      gridWidth: map.gridWidth,
      gridHeight: map.gridHeight,
      cellPx: map.gridCellPx,
      offsetX: map.gridOffsetX ?? 0,
      offsetY: map.gridOffsetY ?? 0,
      ...(gridOpacity !== undefined ? { alpha: gridOpacity } : {}),
      // Preserve clip to the image bounds (set when the image loaded)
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

    // Re-sync tokens so positions are recalculated with the new grid params
    tokenLayerRef.current.sync(tokens);

    // NOTE: The background sprite keeps its native texture dimensions and is
    // never resized when grid settings change.  Only the grid overlay and
    // token snap positions change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    map.gridCellPx,
    map.gridOffsetX,
    map.gridOffsetY,
    map.gridWidth,
    map.gridHeight,
    gridOpacity,
  ]);

  // ── Sync tokens when props change (without reinitialising PixiJS) ────────

  useEffect(() => {
    tokenLayerRef.current?.sync(tokens);
  }, [tokens]);

  // ── Update playerTokenId / callbacks when they change ───────────────────

  // (TokenLayer stores callback refs internally; for now we sync the whole layer)
  useEffect(() => {
    if (!tokenLayerRef.current) return;
    tokenLayerRef.current.updateOptions({ playerTokenId, isDm });
    tokenLayerRef.current.sync(tokens);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playerTokenId, isDm]);

  // ── Debug overlay ref callback ───────────────────────────────────────────

  const canvasStyle: React.CSSProperties = {
    width: width ? `${width}px` : '100%',
    height: height ? `${height}px` : '100%',
    display: 'block',
    overflow: 'hidden',
    position: 'relative',
    background: '#1a1a2e',
    borderRadius: '0.5rem',
    cursor: 'default',
  };

  // Prevent context menu on right-click (used for pan)
  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
  }, []);

  // ── HTML5 drag-and-drop — accept token drops from the Token Bar ──────

  const handleDragOver = useCallback((e: React.DragEvent) => {
    // Only accept if the drag carries our custom MIME type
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

      // Convert browser client coords → world coords → grid coords
      const world = worldRef.current;
      const app = appRef.current;
      if (!world || !app) return;

      const canvasEl = app.canvas as HTMLCanvasElement;
      const rect = canvasEl.getBoundingClientRect();
      const scale = world.scale.x || 1;

      // Screen → world pixel
      const worldX = (e.clientX - rect.left - world.x) / scale;
      const worldY = (e.clientY - rect.top - world.y) / scale;

      // Snap to grid
      const cellPx = map.gridCellPx;
      const offsetX = map.gridOffsetX ?? 0;
      const offsetY = map.gridOffsetY ?? 0;
      const snapped = snapToGrid(worldX, worldY, cellPx, offsetX, offsetY);
      const grid = pixelToGrid(snapped.px, snapped.py, cellPx, offsetX, offsetY);

      // Clamp to map bounds
      const gx = Math.max(0, Math.min(grid.gx, map.gridWidth - (data.width ?? 1)));
      const gy = Math.max(0, Math.min(grid.gy, map.gridHeight - (data.height ?? 1)));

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
    ></div>
  );
}
