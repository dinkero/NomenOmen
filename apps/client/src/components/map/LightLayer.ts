// ---------------------------------------------------------------------------
// LightLayer — visualises light source positions and radii on the map canvas
//
// Architecture:
//   • One Container per LightSource, containing:
//       - Dim light circle (outer, soft gradient-style)
//       - Bright light circle (inner, stronger)
//       - Centre icon marker (DM-only identifier dot)
//   • Light radii are in grid-cell units; cellPx converts them to pixels.
//   • Placement preview: live preview graphic during light tool.
//
// Visual design (Owlbear-inspired):
//   - Bright zone: strong radial fade, coloured tint
//   - Dim zone: softer, more transparent extension
//   - Both use additive blending to stack naturally (BLEND_MODES.ADD)
//   - DM sees all lights; players currently see them too (as ambiance)
//     — full player-visibility filtering deferred to Phase 5.
//
// Coordinate system: world pixels.
// LightSource.position is in world pixels.
//
// zIndex: 25 (above TokenLayer=20, below FogLayer=30, so fog obscures lights)
// ---------------------------------------------------------------------------

import { Container, Graphics, BLEND_MODES } from 'pixi.js';
import type { LightSource } from '@nomenomen/shared';

// Colour presets used for preview validation
const DEFAULT_LIGHT_COLOR = 0xffdd88;

export interface LightLayerOptions {
  /** Pixels per grid cell — used to convert radius (cells) → pixels. */
  cellPx: number;
}

/**
 * LightLayer visualises all light sources on the map.
 * Call `sync(lights, cellPx)` whenever the light source array or grid changes.
 * Call `setPlacementPreview(...)` during the light tool.
 */
export class LightLayer extends Container {
  private _sprites = new Map<string, Container>();
  private _preview: Graphics;
  private _cellPx: number;

  constructor(opts: LightLayerOptions) {
    super();
    // Purely visual — never intercept pointer events.
    this.eventMode = 'none';
    this._cellPx = opts.cellPx;
    this._preview = new Graphics();
    this._preview.zIndex = 100;
    this.sortableChildren = true;
    this.addChild(this._preview);
  }

  /** Update grid cell size (without full re-sync). */
  updateCellPx(cellPx: number) {
    this._cellPx = cellPx;
  }

  /**
   * Reconcile the layer with the current array of LightSources.
   */
  sync(lights: LightSource[], cellPx?: number) {
    if (cellPx !== undefined) this._cellPx = cellPx;

    const incoming = new Set(lights.map((l) => l.id));

    // Remove stale containers
    for (const [id, c] of this._sprites) {
      if (!incoming.has(id)) {
        this.removeChild(c);
        c.destroy({ children: true });
        this._sprites.delete(id);
      }
    }

    // Add or update
    for (const light of lights) {
      if (!this._sprites.has(light.id)) {
        const c = new Container();
        this._sprites.set(light.id, c);
        this.addChild(c);
      }
      const c = this._sprites.get(light.id)!;
      this._drawLight(c, light);
    }
  }

  private _drawLight(container: Container, light: LightSource) {
    // Destroy old children and redraw
    container.removeChildren().forEach((c) => c.destroy());

    const px = light.position.x;
    const py = light.position.y;
    const brightR = light.brightRadius * this._cellPx;
    const dimR = light.dimRadius * this._cellPx;
    const hexColor = _cssColorToHex(light.color) ?? DEFAULT_LIGHT_COLOR;

    // ── Dim ring (outer, very faint) ─────────────────────────────────────
    if (dimR > 0) {
      const dimG = new Graphics();
      dimG.blendMode = 'add' as unknown as BLEND_MODES;
      dimG.circle(px, py, dimR);
      dimG.fill({ color: hexColor, alpha: (light.intensity ?? 1) * 0.12 });
      container.addChild(dimG);
    }

    // ── Bright ring (inner, stronger) ────────────────────────────────────
    if (brightR > 0) {
      const brightG = new Graphics();
      brightG.blendMode = 'add' as unknown as BLEND_MODES;
      brightG.circle(px, py, brightR);
      brightG.fill({ color: hexColor, alpha: (light.intensity ?? 1) * 0.28 });
      container.addChild(brightG);
    }

    // ── DM marker ────────────────────────────────────────────────────────
    const markerG = new Graphics();
    // Outer ring
    const markerR = Math.max(5, this._cellPx * 0.18);
    markerG.circle(px, py, markerR);
    markerG.stroke({ width: 2, color: hexColor, alpha: 0.9 });
    // Inner dot
    markerG.circle(px, py, markerR * 0.35);
    markerG.fill({ color: hexColor, alpha: 0.95 });
    container.addChild(markerG);
  }

  // ── Placement preview ──────────────────────────────────────────────────

  /**
   * Show a preview of a light source at a given world position.
   * Called during `light` tool hover/drag.
   */
  setPlacementPreview(
    pos: { x: number; y: number } | null,
    brightRadius: number,
    dimRadius: number,
    color: string,
  ) {
    const g = this._preview;
    g.clear();

    if (!pos) return;

    const brightR = brightRadius * this._cellPx;
    const dimR = dimRadius * this._cellPx;
    const hexColor = _cssColorToHex(color) ?? DEFAULT_LIGHT_COLOR;

    if (dimR > brightR && dimR > 0) {
      g.circle(pos.x, pos.y, dimR);
      g.stroke({ width: 1.5, color: hexColor, alpha: 0.5 });
      g.circle(pos.x, pos.y, dimR);
      g.fill({ color: hexColor, alpha: 0.08 });
    }

    if (brightR > 0) {
      g.circle(pos.x, pos.y, brightR);
      g.stroke({ width: 2, color: hexColor, alpha: 0.75 });
      g.circle(pos.x, pos.y, brightR);
      g.fill({ color: hexColor, alpha: 0.18 });
    }

    // Centre crosshair
    const cross = 8;
    g.moveTo(pos.x - cross, pos.y);
    g.lineTo(pos.x + cross, pos.y);
    g.moveTo(pos.x, pos.y - cross);
    g.lineTo(pos.x, pos.y + cross);
    g.stroke({ width: 1.5, color: hexColor, alpha: 0.85 });
  }

  clearPreview() {
    this._preview.clear();
  }
}

// ── Colour helpers ────────────────────────────────────────────────────────

/**
 * Convert a CSS hex colour string ('#rrggbb' or '#rgb') to a PixiJS 0xRRGGBB number.
 * Returns null if the string is not a valid CSS hex colour.
 */
function _cssColorToHex(css: string): number | null {
  if (!css) return null;
  const cleaned = css.trim().replace('#', '');
  if (cleaned.length === 3) {
    const r = parseInt((cleaned[0] ?? '0') + (cleaned[0] ?? '0'), 16);
    const g = parseInt((cleaned[1] ?? '0') + (cleaned[1] ?? '0'), 16);
    const b = parseInt((cleaned[2] ?? '0') + (cleaned[2] ?? '0'), 16);
    return (r << 16) | (g << 8) | b;
  }
  if (cleaned.length === 6) {
    return parseInt(cleaned, 16);
  }
  return null;
}
