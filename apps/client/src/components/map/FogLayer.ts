// ---------------------------------------------------------------------------
// FogLayer — renders fog-of-war regions on the map canvas
//
// Architecture:
//   • One Graphics object per FogRegion (keyed by region id).
//   • Hidden regions: opaque dark overlay (DM sees semi-transparent, players
//     see fully opaque).
//   • Revealed regions: lighter semi-transparent fill (DM only; players see nothing).
//   • Drawing preview: a live Graphics object updated on pointer move showing
//     the shape being drawn.
//
// Coordinate system: world pixels (same space as TokenLayer / GridLayer).
// FogRegion.points are in world pixels.
//
// zIndex: 30 (above grid=10, tokens=20, below DM-only WallLayer=40)
// ---------------------------------------------------------------------------

import { Container, Graphics } from 'pixi.js';
import type { FogRegion, FogShape } from '@nomenomen/shared';

// Colours
const HIDDEN_FILL_ALPHA_DM = 0.55; // DM: semi-transparent so map art is visible
const HIDDEN_FILL_ALPHA_PLAYER = 0.95; // Players: nearly opaque
const HIDDEN_FILL_COLOR = 0x0a0a14; // Very dark blue-black
const REVEALED_FILL_COLOR = 0x88aaff; // Light blue tint
const REVEALED_FILL_ALPHA_DM = 0.18; // DM only — shows revealed area softly
const DRAW_PREVIEW_COLOR = 0x4488ff;
const DRAW_PREVIEW_FILL_ALPHA = 0.25;
const DRAW_PREVIEW_STROKE_ALPHA = 0.8;
const DRAW_PREVIEW_STROKE_WIDTH = 2;

export interface FogLayerOptions {
  /** Whether the viewer is the DM (affects alpha of hidden regions). */
  isDm: boolean;
}

/**
 * FogLayer manages all fog-of-war region display objects.
 * Call `sync(regions, isDm)` whenever the fog region array changes.
 * Call `setDrawingPreview(...)` during DM drawing to show a live preview.
 */
export class FogLayer extends Container {
  /** Map of region id → Graphics for persistent fog regions. */
  private _sprites = new Map<string, Graphics>();
  /** Live preview graphic shown while the DM is drawing. */
  private _preview: Graphics;
  private _isDm: boolean;

  constructor(opts: FogLayerOptions) {
    super();
    this._isDm = opts.isDm;
    this._preview = new Graphics();
    this._preview.zIndex = 100; // On top within the layer
    this.sortableChildren = true;
    this.addChild(this._preview);
  }

  /** Update DM status (e.g. re-render when role changes). */
  setIsDm(isDm: boolean) {
    if (this._isDm === isDm) return;
    this._isDm = isDm;
    // Re-draw all existing regions with new alpha
    for (const [, g] of this._sprites) {
      // We need the region data — handled by re-sync from MapCanvas
      // Just mark as dirty here; caller will re-sync
    }
  }

  /**
   * Reconcile the layer with the current array of FogRegions.
   * Creates, updates, or destroys Graphics objects as needed.
   */
  sync(regions: FogRegion[]) {
    const incoming = new Set(regions.map((r) => r.id));

    // Remove stale graphics
    for (const [id, g] of this._sprites) {
      if (!incoming.has(id)) {
        this.removeChild(g);
        g.destroy();
        this._sprites.delete(id);
      }
    }

    // Add or update
    for (const region of regions) {
      if (!this._sprites.has(region.id)) {
        const g = new Graphics();
        this._sprites.set(region.id, g);
        this.addChild(g);
      }
      const g = this._sprites.get(region.id)!;
      this._drawRegion(g, region);
    }
  }

  /** Draw a single fog region onto a Graphics object. */
  private _drawRegion(g: Graphics, region: FogRegion) {
    g.clear();

    const alpha = region.revealed
      ? this._isDm
        ? REVEALED_FILL_ALPHA_DM
        : 0 // Players see nothing for revealed
      : this._isDm
        ? HIDDEN_FILL_ALPHA_DM
        : HIDDEN_FILL_ALPHA_PLAYER;

    if (alpha === 0) return; // Nothing to draw

    const fillColor = region.revealed ? REVEALED_FILL_COLOR : HIDDEN_FILL_COLOR;
    g.alpha = 1; // We use per-fill alpha instead of container alpha

    _drawShape(g, region.shape, region.points);
    g.fill({ color: fillColor, alpha });

    // DM-only: show a subtle stroke on revealed areas so they're distinguishable
    if (this._isDm && region.revealed) {
      _drawShape(g, region.shape, region.points);
      g.stroke({ width: 1.5, color: 0x6699ff, alpha: 0.5 });
    }
  }

  // ── Drawing preview ─────────────────────────────────────────────────────

  /**
   * Update the live drawing preview.
   * @param shape     The fog shape being drawn
   * @param points    Points collected so far (for polygon) or [start, end] for rect/circle
   * @param cursorPt  Current cursor position (added as the "in progress" endpoint)
   */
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

      // Draw vertex dots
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

  /** Clear the drawing preview (e.g. when tool is deselected or after commit). */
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
