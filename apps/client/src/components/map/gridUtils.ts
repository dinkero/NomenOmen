// ---------------------------------------------------------------------------
// Grid utility helpers — coordinate conversions, snapping
// All coordinate functions accept optional offsetX / offsetY (pixels) so
// the grid can be aligned to pre-drawn map art.
// ---------------------------------------------------------------------------

/**
 * Convert a canvas (pixel) position to a grid cell coordinate.
 * @param px     World-space x pixel
 * @param py     World-space y pixel
 * @param cellPx Pixels per grid cell
 * @param offsetX Horizontal grid origin offset in pixels (default 0)
 * @param offsetY Vertical grid origin offset in pixels (default 0)
 */
export function pixelToGrid(
  px: number,
  py: number,
  cellPx: number,
  offsetX = 0,
  offsetY = 0,
): { gx: number; gy: number } {
  return {
    gx: Math.floor((px - offsetX) / cellPx),
    gy: Math.floor((py - offsetY) / cellPx),
  };
}

/**
 * Convert a grid cell coordinate to the top-left pixel of that cell,
 * accounting for the grid offset.
 */
export function gridToPixel(
  gx: number,
  gy: number,
  cellPx: number,
  offsetX = 0,
  offsetY = 0,
): { px: number; py: number } {
  return {
    px: gx * cellPx + offsetX,
    py: gy * cellPx + offsetY,
  };
}

/**
 * Snap a raw pixel position to the nearest grid cell's top-left corner,
 * accounting for the grid offset.
 *
 * The final Math.round call ensures the result is an exact integer,
 * eliminating floating-point rounding noise that would cause adjacent wall
 * segments to share a logical grid point but have non-identical coordinates
 * (e.g. 140 vs 140.00000000000003), leaving micro-gaps in rendered walls.
 */
export function snapToGrid(
  px: number,
  py: number,
  cellPx: number,
  offsetX = 0,
  offsetY = 0,
): { px: number; py: number } {
  return {
    px: Math.round(Math.round((px - offsetX) / cellPx) * cellPx + offsetX),
    py: Math.round(Math.round((py - offsetY) / cellPx) * cellPx + offsetY),
  };
}

/**
 * Clamp a grid position to the map bounds.
 */
export function clampGridPos(
  gx: number,
  gy: number,
  tokenWidthCells: number,
  tokenHeightCells: number,
  mapGridWidth: number,
  mapGridHeight: number,
): { gx: number; gy: number } {
  return {
    gx: Math.max(0, Math.min(gx, mapGridWidth - tokenWidthCells)),
    gy: Math.max(0, Math.min(gy, mapGridHeight - tokenHeightCells)),
  };
}
