// ---------------------------------------------------------------------------
// Grid utility helpers — coordinate conversions, snapping
// ---------------------------------------------------------------------------

/** Convert a canvas (pixel) position to a grid cell coordinate. */
export function pixelToGrid(
  px: number,
  py: number,
  cellPx: number,
): { gx: number; gy: number } {
  return {
    gx: Math.floor(px / cellPx),
    gy: Math.floor(py / cellPx),
  };
}

/** Convert a grid cell coordinate to the top-left pixel of that cell. */
export function gridToPixel(
  gx: number,
  gy: number,
  cellPx: number,
): { px: number; py: number } {
  return {
    px: gx * cellPx,
    py: gy * cellPx,
  };
}

/**
 * Snap a raw pixel position to the nearest grid cell's top-left corner.
 * Accounts for a token's width/height in cells so the snap point is
 * relative to the token's own top-left cell corner.
 */
export function snapToGrid(
  px: number,
  py: number,
  cellPx: number,
): { px: number; py: number } {
  return {
    px: Math.round(px / cellPx) * cellPx,
    py: Math.round(py / cellPx) * cellPx,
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
