// ---------------------------------------------------------------------------
// GridLayer — draws the square grid overlay using PixiJS Graphics API v8
// Supports grid offset (offsetX / offsetY) so the grid can be aligned to
// pre-drawn map art by shifting the origin away from (0, 0).
// ---------------------------------------------------------------------------

import { Container, Graphics } from 'pixi.js';

export interface GridLayerOptions {
  gridWidth: number;   // cells
  gridHeight: number;  // cells
  cellPx: number;      // pixels per cell
  color?: number;      // line colour (default 0x444466)
  alpha?: number;      // line alpha (default 0.45)
  lineWidth?: number;  // line width in px (default 1)
  /** Horizontal pixel offset of the grid origin (default 0). */
  offsetX?: number;
  /** Vertical pixel offset of the grid origin (default 0). */
  offsetY?: number;
}

/**
 * GridLayer renders a square-grid graphic that can be offset from the
 * canvas origin so it aligns to pre-drawn map art.
 * Re-create or call `refresh()` whenever options change.
 */
export class GridLayer extends Container {
  private _g: Graphics;
  private _opts: Required<GridLayerOptions>;

  constructor(opts: GridLayerOptions) {
    super();
    this._opts = {
      color: 0x444466,
      alpha: 0.45,
      lineWidth: 1,
      offsetX: 0,
      offsetY: 0,
      ...opts,
    };
    this._g = new Graphics();
    this.addChild(this._g);
    this._draw();
  }

  /** Re-draw the grid (call after resizing or changing options). */
  refresh(opts?: Partial<GridLayerOptions>) {
    if (opts) {
      this._opts = { ...this._opts, ...opts };
    }
    this._draw();
  }

  private _draw() {
    const { gridWidth, gridHeight, cellPx, color, alpha, lineWidth, offsetX, offsetY } =
      this._opts;
    const g = this._g;
    g.clear();

    const totalW = gridWidth * cellPx;
    const totalH = gridHeight * cellPx;

    // Normalise offset to [0, cellPx) so it stays within one cell
    const ox = ((offsetX % cellPx) + cellPx) % cellPx;
    const oy = ((offsetY % cellPx) + cellPx) % cellPx;

    g.setStrokeStyle({ width: lineWidth, color, alpha });

    // Vertical lines — start one column before the origin so a partial column
    // at x < ox is also drawn, then continue until we cover totalW.
    for (let col = -1; col <= gridWidth; col++) {
      const x = ox + col * cellPx;
      if (x < -cellPx || x > totalW + cellPx) continue;
      const clampedX = Math.max(0, Math.min(totalW, x));
      g.moveTo(clampedX, 0);
      g.lineTo(clampedX, totalH);
    }

    // Horizontal lines — same approach for rows.
    for (let row = -1; row <= gridHeight; row++) {
      const y = oy + row * cellPx;
      if (y < -cellPx || y > totalH + cellPx) continue;
      const clampedY = Math.max(0, Math.min(totalH, y));
      g.moveTo(0, clampedY);
      g.lineTo(totalW, clampedY);
    }

    g.stroke();
  }
}
