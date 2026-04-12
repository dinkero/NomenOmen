// ---------------------------------------------------------------------------
// FogLayer — renders fog-of-war regions on the map canvas
//
// Architecture:
//   ┌─ FogLayer (Container, sortableChildren)
//   │
//   ├─ For DM:
//   │    ├─ _dmHiddenContainer   — hidden regions, 55% alpha dark fill  (zIndex 1)
//   │    └─ _dmRevealedContainer — revealed regions, light-blue tint    (zIndex 2)
//   │
//   └─ For Players:
//        ├─ _visibleMask  — Graphics with revealed regions + sight circle;
//        │                  added to tree at alpha=0 (invisible but required
//        │                  by PixiJS for masking to work)
//        └─ _fogContainer — hidden fog fills, opaque                    (zIndex 1)
//             └─ setMask({ mask: _visibleMask, inverse: true })
//                Inverse stencil mask: fog is suppressed wherever the
//                mask draws (revealed areas + sight circle).
//
// Why stencil mask instead of erase blend mode:
//   In PixiJS v8, blendMode='erase' only erases alpha from an off-screen
//   RenderTexture. The default isRenderGroup=true (without cacheAsTexture)
//   renders DIRECTLY into the current render target with no intermediate
//   texture — so erase has no effect and draws a solid shape instead.
//   The inverse stencil mask uses the GPU stencil buffer, which works
//   correctly in this scenario.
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
  private _fogContainer: Container;
  /**
   * Graphics used as an inverse stencil mask on _fogContainer.
   * Contains all revealed-region shapes + the sight circle.
   * Alpha is 0 so it is invisible; it is still processed for masking.
   */
  private _visibleMask: Graphics;

  /** Last synced region list, needed for sight-only mask rebuilds. */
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

    // The fog layer is purely visual — it should never intercept pointer events.
    // Setting eventMode='none' tells PixiJS to skip this entire subtree during
    // hit testing, allowing clicks to pass through to tokens underneath.
    this.eventMode = 'none';

    // DM containers
    this._dmHiddenContainer = new Container();
    this._dmHiddenContainer.zIndex = 1;
    this._dmRevealedContainer = new Container();
    this._dmRevealedContainer.zIndex = 2;

    // Player containers + mask
    this._fogContainer = new Container();
    this._fogContainer.zIndex = 1;
    this._visibleMask = new Graphics();
    this._visibleMask.zIndex = 0;
    this._visibleMask.alpha = 0; // invisible but required in tree for masking

    this._preview = new Graphics();
    this._preview.zIndex = 100;

    this._applyLayout();
  }

  /** Rebuild the display tree for the current isDm state. */
  private _applyLayout() {
    this.removeChildren();
    if (this._isDm) {
      this.addChild(this._dmHiddenContainer);
      this.addChild(this._dmRevealedContainer);
    } else {
      // Mask object MUST be in the display tree for PixiJS stencil masking
      this.addChild(this._visibleMask);
      this.addChild(this._fogContainer);
      this._fogContainer.setMask({ mask: this._visibleMask, inverse: true });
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

    // Rebuild the inverse mask (revealed regions + sight circle)
    this._rebuildVisibleMask(regions);
  }

  /** Redraw _visibleMask from revealed regions + current sight polygon/circle. */
  private _rebuildVisibleMask(regions: FogRegion[]) {
    const g = this._visibleMask;
    g.clear();
    for (const region of regions) {
      if (region.revealed) {
        _drawShape(g, region.shape, region.points);
        g.fill({ color: 0xffffff, alpha: 1.0 });
      }
    }
    if (this._sightPolygon && this._sightPolygon.length >= 3) {
      // Draw visibility polygon (wall-occluded sight area)
      _drawPolygon(g, this._sightPolygon);
      g.fill({ color: 0xffffff, alpha: 1.0 });
    } else if (this._sight.r > 0) {
      // Fallback: plain circle (no walls)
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
    this._rebuildVisibleMask(this._lastRegions);
  }

  clearPlayerSight() {
    this._sight = { cx: 0, cy: 0, r: 0 };
    this._sightPolygon = null;
    this._rebuildVisibleMask(this._lastRegions);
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
