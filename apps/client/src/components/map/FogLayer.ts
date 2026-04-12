// ---------------------------------------------------------------------------
// FogLayer — renders fog-of-war regions on the map canvas
//
// Architecture:
//   ┌─ FogLayer (Container, sortableChildren, eventMode='none')
//   │
//   ├─ For DM:
//   │    ├─ _dmHiddenContainer   — hidden regions, 55% alpha dark fill  (zIndex 1)
//   │    └─ _dmRevealedContainer — revealed regions, light-blue tint    (zIndex 2)
//   │
//   └─ For Players:
//        └─ _playerFogGroup — Container with cacheAsTexture(true)
//             ├─ _fogContainer   — hidden fog fills, opaque
//             └─ _eraseContainer — revealed regions + sight polygon,
//                                  blendMode='erase' (punches holes)
//
// Player fog rendering:
//   The _playerFogGroup uses cacheAsTexture(true) which renders all its
//   children into an off-screen RenderTexture.  Within that texture, the
//   erase blend mode works: _eraseContainer's shapes subtract alpha from
//   the fog fills drawn by _fogContainer.  The result is opaque fog with
//   transparent holes where revealed regions and the player's sight area are.
//
// Coordinate system: world pixels.
// zIndex: 30 (above grid=10, tokens=20, below DM-only WallLayer=40)
// ---------------------------------------------------------------------------

import { Container, Graphics } from 'pixi.js';
import type { FogRegion, FogShape } from '@nomenomen/shared';
import type { Pt } from './visibilityPolygon';

// Colours
const HIDDEN_FILL_ALPHA_DM = 0.55;
const HIDDEN_FILL_ALPHA_PLAYER = 1.0;
const HIDDEN_FILL_COLOR_DM = 0x0a0a14;
const HIDDEN_FILL_COLOR_PLAYER = 0x1a1a2e;
const REVEALED_FILL_COLOR = 0x88aaff;
const REVEALED_FILL_ALPHA_DM = 0.18;
const DRAW_PREVIEW_COLOR = 0x4488ff;
const DRAW_PREVIEW_FILL_ALPHA = 0.25;
const DRAW_PREVIEW_STROKE_ALPHA = 0.8;
const DRAW_PREVIEW_STROKE_WIDTH = 2;

export interface FogLayerOptions {
  isDm: boolean;
}

/** Default player sight radius in D&D 5e feet. */
export const DEFAULT_SIGHT_FEET = 30;

export class FogLayer extends Container {
  private _isDm: boolean;

  // ── DM-only ──────────────────────────────────────────────────────────────
  private _dmHiddenSprites = new Map<string, Graphics>();
  private _dmRevealedSprites = new Map<string, Graphics>();
  private _dmHiddenContainer: Container;
  private _dmRevealedContainer: Container;

  // ── Player-only ───────────────────────────────────────────────────────────
  private _playerFogSprites = new Map<string, Graphics>();
  /** Off-screen render group — cacheAsTexture enables erase blend mode. */
  private _playerFogGroup: Container;
  /** Contains the opaque hidden-fog fills. */
  private _fogContainer: Container;
  /** Contains erase shapes (revealed regions + sight). blendMode='erase'. */
  private _eraseContainer: Container;
  /** Single Graphics used for all erase shapes (revealed + sight). */
  private _eraseGraphics: Graphics;

  /** Last synced region list, needed for sight-only erase rebuilds. */
  private _lastRegions: FogRegion[] = [];
  /** Current player sight circle parameters (fallback when no polygon set). */
  private _sight = { cx: 0, cy: 0, r: 0 };
  /** Visibility polygon computed by raycasting (replaces plain circle when set). */
  private _sightPolygon: Pt[] | null = null;

  // ── Shared ────────────────────────────────────────────────────────────────
  private _preview: Graphics;

  constructor(opts: FogLayerOptions) {
    super();
    this._isDm = opts.isDm;
    this.sortableChildren = true;

    // Purely visual — never intercept pointer events.
    this.eventMode = 'none';

    // DM containers
    this._dmHiddenContainer = new Container();
    this._dmHiddenContainer.zIndex = 1;
    this._dmRevealedContainer = new Container();
    this._dmRevealedContainer.zIndex = 2;

    // Player containers
    this._playerFogGroup = new Container();
    this._playerFogGroup.sortableChildren = true;
    this._playerFogGroup.zIndex = 1;

    this._fogContainer = new Container();
    this._fogContainer.zIndex = 0;

    this._eraseContainer = new Container();
    this._eraseContainer.zIndex = 1;
    this._eraseContainer.blendMode = 'erase';

    this._eraseGraphics = new Graphics();
    this._eraseContainer.addChild(this._eraseGraphics);

    this._playerFogGroup.addChild(this._fogContainer);
    this._playerFogGroup.addChild(this._eraseContainer);

    this._preview = new Graphics();
    this._preview.zIndex = 100;

    this._applyLayout();
  }

  /** Rebuild the display tree for the current isDm state. */
  private _applyLayout() {
    this.removeChildren();

    // Disable cacheAsTexture when switching away from player mode
    // so we don't leave a stale texture around.
    this._playerFogGroup.cacheAsTexture(false);

    if (this._isDm) {
      this.addChild(this._dmHiddenContainer);
      this.addChild(this._dmRevealedContainer);
    } else {
      // cacheAsTexture creates an intermediate RenderTexture which makes
      // blendMode='erase' on _eraseContainer work correctly.
      this._playerFogGroup.cacheAsTexture(true);
      this.addChild(this._playerFogGroup);
    }
    this.addChild(this._preview);
  }

  /** Update DM status. Caller must call sync() afterwards to refresh graphics. */
  setIsDm(isDm: boolean) {
    if (this._isDm === isDm) return;
    this._isDm = isDm;
    this._applyLayout();
  }

  /**
   * Reconcile the layer with the current array of FogRegions.
   */
  sync(regions: FogRegion[]) {
    this._lastRegions = regions;
    if (this._isDm) {
      this._syncDm(regions);
    } else {
      this._syncPlayer(regions);
    }
  }

  // ── DM sync ──────────────────────────────────────────────────────────────

  private _syncDm(regions: FogRegion[]) {
    const hiddenIds = new Set(regions.filter((r) => !r.revealed).map((r) => r.id));
    const revealedIds = new Set(regions.filter((r) => r.revealed).map((r) => r.id));

    for (const [id, g] of this._dmHiddenSprites) {
      if (!hiddenIds.has(id)) {
        this._dmHiddenContainer.removeChild(g);
        g.destroy();
        this._dmHiddenSprites.delete(id);
      }
    }
    for (const [id, g] of this._dmRevealedSprites) {
      if (!revealedIds.has(id)) {
        this._dmRevealedContainer.removeChild(g);
        g.destroy();
        this._dmRevealedSprites.delete(id);
      }
    }

    for (const region of regions) {
      if (region.revealed) {
        if (this._dmHiddenSprites.has(region.id)) {
          const g = this._dmHiddenSprites.get(region.id)!;
          this._dmHiddenContainer.removeChild(g);
          g.destroy();
          this._dmHiddenSprites.delete(region.id);
        }
      } else {
        if (this._dmRevealedSprites.has(region.id)) {
          const g = this._dmRevealedSprites.get(region.id)!;
          this._dmRevealedContainer.removeChild(g);
          g.destroy();
          this._dmRevealedSprites.delete(region.id);
        }
      }
    }

    for (const region of regions) {
      if (region.revealed) {
        if (!this._dmRevealedSprites.has(region.id)) {
          const g = new Graphics();
          this._dmRevealedSprites.set(region.id, g);
          this._dmRevealedContainer.addChild(g);
        }
        const g = this._dmRevealedSprites.get(region.id)!;
        g.clear();
        _drawShape(g, region.shape, region.points);
        g.fill({ color: REVEALED_FILL_COLOR, alpha: REVEALED_FILL_ALPHA_DM });
        _drawShape(g, region.shape, region.points);
        g.stroke({ width: 1.5, color: 0x6699ff, alpha: 0.5 });
      } else {
        if (!this._dmHiddenSprites.has(region.id)) {
          const g = new Graphics();
          this._dmHiddenSprites.set(region.id, g);
          this._dmHiddenContainer.addChild(g);
        }
        const g = this._dmHiddenSprites.get(region.id)!;
        g.clear();
        _drawShape(g, region.shape, region.points);
        g.fill({ color: HIDDEN_FILL_COLOR_DM, alpha: HIDDEN_FILL_ALPHA_DM });
      }
    }
  }

  // ── Player sync ───────────────────────────────────────────────────────────

  private _syncPlayer(regions: FogRegion[]) {
    const hiddenIds = new Set(regions.filter((r) => !r.revealed).map((r) => r.id));

    // Prune stale / moved-to-revealed fog sprites
    for (const [id, g] of this._playerFogSprites) {
      if (!hiddenIds.has(id)) {
        this._fogContainer.removeChild(g);
        g.destroy();
        this._playerFogSprites.delete(id);
      }
    }

    // Add / update hidden fog sprites
    for (const region of regions) {
      if (!region.revealed) {
        if (!this._playerFogSprites.has(region.id)) {
          const g = new Graphics();
          this._playerFogSprites.set(region.id, g);
          this._fogContainer.addChild(g);
        }
        const g = this._playerFogSprites.get(region.id)!;
        g.clear();
        _drawShape(g, region.shape, region.points);
        g.fill({ color: HIDDEN_FILL_COLOR_PLAYER, alpha: HIDDEN_FILL_ALPHA_PLAYER });
      }
    }

    // Rebuild the erase shapes (revealed regions + sight)
    this._rebuildEraseGraphics(regions);

    // Mark the cached texture dirty so PixiJS re-renders it.
    this._playerFogGroup.updateCacheTexture();
  }

  /**
   * Redraw _eraseGraphics with revealed regions + current sight polygon/circle.
   * These shapes use blendMode='erase' to punch transparent holes in the fog.
   */
  private _rebuildEraseGraphics(regions: FogRegion[]) {
    const g = this._eraseGraphics;
    g.clear();

    // Draw revealed regions as erase shapes
    for (const region of regions) {
      if (region.revealed) {
        _drawShape(g, region.shape, region.points);
        g.fill({ color: 0xffffff, alpha: 1.0 });
      }
    }

    // Draw player sight as erase shape
    if (this._sightPolygon && this._sightPolygon.length >= 3) {
      _drawPolygon(g, this._sightPolygon);
      g.fill({ color: 0xffffff, alpha: 1.0 });
    } else if (this._sight.r > 0) {
      g.circle(this._sight.cx, this._sight.cy, this._sight.r);
      g.fill({ color: 0xffffff, alpha: 1.0 });
    }
  }

  // ── Player sight circle / polygon ─────────────────────────────────────────

  /**
   * Set the player's sight using a pre-computed visibility polygon.
   * The circle parameters are kept as a fallback for the DM mode guard.
   */
  setPlayerSight(cx: number, cy: number, radiusPx: number, polygon?: Pt[]) {
    if (this._isDm) return;
    this._sight = { cx, cy, r: radiusPx };
    this._sightPolygon = polygon && polygon.length >= 3 ? polygon : null;
    this._rebuildEraseGraphics(this._lastRegions);
    // Mark dirty so the cache texture is re-rendered with the new sight.
    this._playerFogGroup.updateCacheTexture();
  }

  clearPlayerSight() {
    this._sight = { cx: 0, cy: 0, r: 0 };
    this._sightPolygon = null;
    this._rebuildEraseGraphics(this._lastRegions);
    this._playerFogGroup.updateCacheTexture();
  }

  // ── Drawing preview ───────────────────────────────────────────────────────

  setDrawingPreview(
    shape: FogShape,
    points: { x: number; y: number }[],
    cursorPt: { x: number; y: number } | null,
  ) {
    const g = this._preview;
    g.clear();
    if (points.length === 0) return;

    const allPoints = cursorPt ? [...points, cursorPt] : points;

    if (shape === 'polygon') {
      if (allPoints.length < 2) return;
      _drawPolygon(g, allPoints);
      g.fill({ color: DRAW_PREVIEW_COLOR, alpha: DRAW_PREVIEW_FILL_ALPHA });
      _drawPolygon(g, allPoints);
      g.stroke({
        width: DRAW_PREVIEW_STROKE_WIDTH,
        color: DRAW_PREVIEW_COLOR,
        alpha: DRAW_PREVIEW_STROKE_ALPHA,
      });
      for (const pt of points) {
        g.circle(pt.x, pt.y, 4);
        g.fill({ color: 0xffffff, alpha: 0.9 });
      }
    } else if (shape === 'rectangle') {
      if (allPoints.length < 2) return;
      const rA = allPoints[0]!;
      const rB = allPoints[allPoints.length - 1]!;
      _drawRect(g, rA, rB);
      g.fill({ color: DRAW_PREVIEW_COLOR, alpha: DRAW_PREVIEW_FILL_ALPHA });
      _drawRect(g, rA, rB);
      g.stroke({
        width: DRAW_PREVIEW_STROKE_WIDTH,
        color: DRAW_PREVIEW_COLOR,
        alpha: DRAW_PREVIEW_STROKE_ALPHA,
      });
    } else if (shape === 'circle') {
      if (allPoints.length < 2) return;
      const cx = allPoints[0]!.x;
      const cy = allPoints[0]!.y;
      const last = allPoints[allPoints.length - 1]!;
      const dx = last.x - cx;
      const dy = last.y - cy;
      const r = Math.sqrt(dx * dx + dy * dy);
      if (r < 1) return;
      g.circle(cx, cy, r);
      g.fill({ color: DRAW_PREVIEW_COLOR, alpha: DRAW_PREVIEW_FILL_ALPHA });
      g.circle(cx, cy, r);
      g.stroke({
        width: DRAW_PREVIEW_STROKE_WIDTH,
        color: DRAW_PREVIEW_COLOR,
        alpha: DRAW_PREVIEW_STROKE_ALPHA,
      });
    }
  }

  clearPreview() {
    this._preview.clear();
  }
}

// ── Shape drawing helpers ─────────────────────────────────────────────────

function _drawShape(g: Graphics, shape: FogShape, points: { x: number; y: number }[]) {
  if (shape === 'polygon') {
    _drawPolygon(g, points);
  } else if (shape === 'rectangle') {
    if (points.length < 2) return;
    _drawRect(g, points[0]!, points[1]!);
  } else if (shape === 'circle') {
    if (points.length < 2) return;
    const cx = points[0]!.x;
    const cy = points[0]!.y;
    const p1 = points[1]!;
    const dx = p1.x - cx;
    const dy = p1.y - cy;
    const r = Math.sqrt(dx * dx + dy * dy);
    if (r < 1) return;
    g.circle(cx, cy, r);
  }
}

function _drawPolygon(g: Graphics, points: { x: number; y: number }[]) {
  if (points.length < 2) return;
  g.moveTo(points[0]!.x, points[0]!.y);
  for (let i = 1; i < points.length; i++) {
    g.lineTo(points[i]!.x, points[i]!.y);
  }
  g.closePath();
}

function _drawRect(g: Graphics, a: { x: number; y: number }, b: { x: number; y: number }) {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  const w = Math.abs(b.x - a.x);
  const h = Math.abs(b.y - a.y);
  if (w < 1 || h < 1) return;
  g.rect(x, y, w, h);
}
