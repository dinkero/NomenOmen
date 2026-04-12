// ---------------------------------------------------------------------------
// GridLayer — draws the square grid overlay using PixiJS Graphics API v8
// Supports grid offset (offsetX / offsetY) so the grid can be aligned to
// pre-drawn map art by shifting the origin away from (0, 0).
//
// When clipWidth / clipHeight are provided the grid is masked to a rectangle
// of that size so grid lines never extend beyond the background image.
// ---------------------------------------------------------------------------

import { Container, Graphics } from 'pixi.js';

export interface GridLayerOptions {
  gridWidth: number; // cells
  gridHeight: number; // cells
  cellPx: number; // pixels per cell
  color?: number; // line colour (default 0x444466)
  alpha?: number; // line alpha (default 0.45)
  lineWidth?: number; // line width in px (default 1)
  /** Horizontal pixel offset of the grid origin (default 0). */
  offsetX?: number;
  /** Vertical pixel offset of the grid origin (default 0). */
  offsetY?: number;
  /** If set, the grid is masked to this width in pixels (typically image width). */
  clipWidth?: number;
  /** If set, the grid is masked to this height in pixels (typically image height). */
  clipHeight?: number;
}

/**
 * GridLayer renders a square-grid graphic that can be offset from the
 * canvas origin so it aligns to pre-drawn map art.
 * Re-create or call `refresh()` whenever options change.
 */
export class GridLayer extends Container {
  private _g: Graphics;
  private _mask: Graphics;
  private _opts: Required<GridLayerOptions>;

  constructor(opts: GridLayerOptions) {
    super();
    // Purely visual — never intercept pointer events.
    this.eventMode = 'none';
    this._opts = {
      color: 0x444466,
      alpha: 0.45,
      lineWidth: 1,
      offsetX: 0,
      offsetY: 0,
      clipWidth: 0,
      clipHeight: 0,
      ...opts,
    };
    this._g = new Graphics();
    this._mask = new Graphics();
    this.addChild(this._g);
    this.addChild(this._mask);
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
    const {
      gridWidth,
      gridHeight,
      cellPx,
      color,
      alpha,
      lineWidth,
      offsetX,
      offsetY,
      clipWidth,
      clipHeight,
    } = this._opts;
    const g = this._g;
    g.clear();

    const totalW = gridWidth * cellPx;
    const totalH = gridHeight * cellPx;

    // Use clip dimensions as the drawing area when available, otherwise use
    // the computed grid area.  This ensures lines never extend past the image.
    const drawW = clipWidth > 0 ? clipWidth : totalW;
    const drawH = clipHeight > 0 ? clipHeight : totalH;

    // Normalise offset to [0, cellPx) so it stays within one cell
    const ox = ((offsetX % cellPx) + cellPx) % cellPx;
    const oy = ((offsetY % cellPx) + cellPx) % cellPx;

    g.setStrokeStyle({ width: lineWidth, color, alpha });

    // Vertical lines — start one column before the origin so a partial column
    // at x < ox is also drawn, then continue until we cover drawW.
    const maxCol = Math.ceil(drawW / cellPx) + 1;
    for (let col = -1; col <= maxCol; col++) {
      const x = ox + col * cellPx;
      if (x < 0 || x > drawW) continue;
      g.moveTo(x, 0);
      g.lineTo(x, drawH);
    }

    // Horizontal lines — same approach for rows.
    const maxRow = Math.ceil(drawH / cellPx) + 1;
    for (let row = -1; row <= maxRow; row++) {
      const y = oy + row * cellPx;
      if (y < 0 || y > drawH) continue;
      g.moveTo(0, y);
      g.lineTo(drawW, y);
    }

    g.stroke();

    // Apply rectangular mask so the grid is clipped to the image bounds
    const m = this._mask;
    m.clear();
    if (clipWidth > 0 && clipHeight > 0) {
      m.rect(0, 0, clipWidth, clipHeight).fill({ color: 0xffffff });
      this._g.mask = m;
    } else {
      this._g.mask = null;
    }
  }
}
