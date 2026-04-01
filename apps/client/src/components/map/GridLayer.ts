// ---------------------------------------------------------------------------
// GridLayer — draws the square grid overlay using PixiJS Graphics API v8
// ---------------------------------------------------------------------------

import { Container, Graphics } from 'pixi.js';

export interface GridLayerOptions {
  gridWidth: number;   // cells
  gridHeight: number;  // cells
  cellPx: number;      // pixels per cell
  color?: number;      // line colour (default 0x444466)
  alpha?: number;      // line alpha (default 0.45)
  lineWidth?: number;  // line width in px (default 1)
}

/**
 * GridLayer renders a static square-grid graphic.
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
    const { gridWidth, gridHeight, cellPx, color, alpha, lineWidth } = this._opts;
    const g = this._g;
    g.clear();

    const totalW = gridWidth * cellPx;
    const totalH = gridHeight * cellPx;

    g.setStrokeStyle({ width: lineWidth, color, alpha });

    // Vertical lines
    for (let col = 0; col <= gridWidth; col++) {
      const x = col * cellPx;
      g.moveTo(x, 0);
      g.lineTo(x, totalH);
    }

    // Horizontal lines
    for (let row = 0; row <= gridHeight; row++) {
      const y = row * cellPx;
      g.moveTo(0, y);
      g.lineTo(totalW, y);
    }

    g.stroke();
  }
}
