/**
 * grid-detection.ts
 *
 * Server-side automatic grid-parameter detection for RPG battle maps.
 *
 * Three detection methods tried in priority order:
 *   1. Filename parsing  — "tavern_40x22.jpg" → 40 columns × 22 rows
 *   2. Autocorrelation   — frequency analysis of pixel darkness projections
 *   3. Fallback          — 70px cells, scaled up if image is very large
 *
 * Autocorrelation algorithm:
 *   1. Decode image to raw greyscale pixels via `sharp`.
 *   2. Crop the centre 60% to exclude decorative borders.
 *   3. Build two 1-D projection arrays:
 *        colSum[x] = Σ (1 - brightness(x,y))   -- dark pixels signal grid lines
 *        rowSum[y] = Σ (1 - brightness(x,y))
 *   4. Normalise each projection to zero mean, then compute autocorrelation.
 *   5. Find the first dominant peak at lag > MIN_CELL_PX to get candidate
 *      cellWidth and cellHeight.
 *   6. For square grids, average them into a single `cellPx`.
 *   7. Snap to a list of VTT-standard cell sizes.
 *   8. Find phase offset from the first local maximum in each projection.
 *   9. Score the result; classify confidence as high / medium / low.
 *
 * Returns null when no periodic grid signal can be found.
 */

import sharp from 'sharp';

// ─── Public types ────────────────────────────────────────────────────────────

/** How the grid parameters were determined. */
export type GridDetectionSource = 'filename' | 'detection' | 'fallback';

export interface GridDetectionResult {
  cellPx: number;
  offsetX: number;
  offsetY: number;
  cellCountX: number;
  cellCountY: number;
  confidence: 'high' | 'medium' | 'low';
  score: number;
  /** Which method produced this result. */
  source: GridDetectionSource;
}

/** Raw image dimensions in pixels. */
export interface ImageDimensions {
  width: number;
  height: number;
}

// ─── Constants ───────────────────────────────────────────────────────────────

/** Maximum edge length used for analysis — downsampled if larger. */
const MAX_ANALYSIS_PX = 2000;

/** Smallest grid cell we will attempt to detect (px in analysis space). */
const MIN_CELL_PX = 15;

/** Largest grid cell we will attempt to detect (px in analysis space). */
const MAX_CELL_PX = 300;

/**
 * VTT standard cell sizes.  Detection result is snapped to the nearest one
 * when the raw candidate is within SNAP_TOLERANCE pixels.
 */
const STANDARD_SIZES = [40, 50, 60, 70, 80, 100, 110, 120, 140, 150, 160, 200];
const SNAP_TOLERANCE = 10;

/** Autocorrelation score threshold for high / medium / low classification. */
const HIGH_THRESHOLD = 0.25;
const MED_THRESHOLD = 0.1;

// ─── Main export ─────────────────────────────────────────────────────────────

/**
 * Analyse a map image file and return detected grid parameters.
 *
 * @param filePath   Absolute path to the saved image on disk.
 * @returns Detected parameters, or null if no grid found.
 */
export async function analyzeGridFromImage(filePath: string): Promise<GridDetectionResult | null> {
  // ── Step 1: Decode to greyscale, downsample if needed ──────────────────────
  let image = sharp(filePath).greyscale();

  const meta = await sharp(filePath).metadata();
  const origW = meta.width ?? 0;
  const origH = meta.height ?? 0;

  if (origW === 0 || origH === 0) return null;

  // Compute downsample scale so the longest edge ≤ MAX_ANALYSIS_PX
  const scale = Math.min(1, MAX_ANALYSIS_PX / Math.max(origW, origH));
  const analysisW = Math.round(origW * scale);
  const analysisH = Math.round(origH * scale);

  if (scale < 1) {
    image = image.resize(analysisW, analysisH, { fit: 'fill' });
  }

  const { data, info } = await image.raw().toBuffer({ resolveWithObject: true });

  const W = info.width;
  const H = info.height;

  // ── Step 2: Crop centre 60% to remove decorative borders ───────────────────
  const cropX0 = Math.floor(W * 0.2);
  const cropX1 = Math.floor(W * 0.8);
  const cropY0 = Math.floor(H * 0.2);
  const cropY1 = Math.floor(H * 0.8);
  const cropW = cropX1 - cropX0;
  const cropH = cropY1 - cropY0;

  if (cropW < MIN_CELL_PX * 3 || cropH < MIN_CELL_PX * 3) return null;

  // ── Step 3: Build 1-D projections (inverted brightness = darkness) ──────────
  const colSum = new Float64Array(cropW);
  const rowSum = new Float64Array(cropH);

  for (let y = cropY0; y < cropY1; y++) {
    for (let x = cropX0; x < cropX1; x++) {
      const brightness = data[y * W + x]! / 255; // greyscale: single channel
      const darkness = 1 - brightness;
      colSum[x - cropX0]! += darkness;
      rowSum[y - cropY0]! += darkness;
    }
  }

  // ── Step 4: Autocorrelation — collect ALL peaks per axis ─────────────────
  const colPeaks = autocorrelationPeaks(colSum, MIN_CELL_PX, MAX_CELL_PX);
  const rowPeaks = autocorrelationPeaks(rowSum, MIN_CELL_PX, MAX_CELL_PX);

  if (colPeaks.length === 0 || rowPeaks.length === 0) return null;

  // ── Step 5: Harmonic-aware cross-axis consensus ────────────────────────────
  //
  // For each candidate lag in one axis, score it by:
  //   a) its own autocorrelation score
  //   b) whether harmonics (2×, 3×) also appear as peaks (fundamental test)
  //   c) whether the other axis has a similar lag
  //
  // This prevents picking a harmonic (e.g. lag=33) when the true fundamental
  // (lag=40) has strong harmonic support in both axes.

  interface ScoredCandidate {
    lag: number;
    score: number;
  }
  const candidates: ScoredCandidate[] = [];

  for (const cp of colPeaks) {
    // Find matching row peak within ±3px
    const rp = rowPeaks.find((r) => Math.abs(r.lag - cp.lag) <= 3);
    if (!rp) continue; // no cross-axis match — skip

    // Harmonic support: check if 2× and 3× multiples appear in the col peaks
    let harmonicBonus = 0;
    for (const mult of [2, 3]) {
      const target = cp.lag * mult;
      const colH = colPeaks.find((p) => Math.abs(p.lag - target) <= 3);
      const rowH = rowPeaks.find((p) => Math.abs(p.lag - target) <= 3);
      if (colH) harmonicBonus += colH.score * 0.3;
      if (rowH) harmonicBonus += rowH.score * 0.3;
    }

    const combinedBase = (cp.score + rp.score) / 2;
    candidates.push({ lag: cp.lag, score: combinedBase + harmonicBonus });
  }

  if (candidates.length === 0) {
    // Fallback: just use the best single-axis peak from each axis
    const best = colPeaks[0]!;
    const bestRow = rowPeaks[0]!;
    const combined = (best.score + bestRow.score) / 2;
    if (combined < MED_THRESHOLD) return null;
    candidates.push({ lag: Math.round((best.lag + bestRow.lag) / 2), score: combined });
  }

  // Sort by score descending and pick the best
  candidates.sort((a, b) => b.score - a.score);
  const winner = candidates[0]!;
  const rawCellPx = winner.lag;
  const combinedScore = winner.score;

  if (combinedScore < MED_THRESHOLD) return null;

  // ── Step 6: Snap to nearest VTT-standard size ──────────────────────────────
  const rawCellPxOriginal = rawCellPx / scale;
  const snappedCellPx = snapToStandard(rawCellPxOriginal);

  // ── Step 7: Brute-force offset search on full-image projection ─────────────
  //
  // For each candidate offset [0, cellPx), compute the average darkness at
  // every grid-line column/row.  The offset producing the highest average
  // means grid lines are sitting on the darkest pixels — i.e. correct alignment.

  // Build full-image projections (not cropped) for offset search
  const fullColSum = new Float64Array(W);
  const fullRowSum = new Float64Array(H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const darkness = 1 - data[y * W + x]! / 255;
      fullColSum[x]! += darkness;
      fullRowSum[y]! += darkness;
    }
  }

  const cellPxInAnalysis = Math.round(snappedCellPx * scale);
  const offsetX = findBestOffset(fullColSum, cellPxInAnalysis);
  const offsetY = findBestOffset(fullRowSum, cellPxInAnalysis);

  // Scale offsets back to original pixel space
  const offsetXOrig = Math.round(offsetX / scale);
  const offsetYOrig = Math.round(offsetY / scale);

  // Clamp to [0, snappedCellPx)
  const finalOffsetX = ((offsetXOrig % snappedCellPx) + snappedCellPx) % snappedCellPx;
  const finalOffsetY = ((offsetYOrig % snappedCellPx) + snappedCellPx) % snappedCellPx;

  // ── Step 8: Cell counts ────────────────────────────────────────────────────
  const cellCountX = Math.round(origW / snappedCellPx);
  const cellCountY = Math.round(origH / snappedCellPx);

  // ── Step 9: Confidence classification ─────────────────────────────────────
  const confidence: GridDetectionResult['confidence'] =
    combinedScore >= HIGH_THRESHOLD ? 'high' : combinedScore >= MED_THRESHOLD ? 'medium' : 'low';

  return {
    cellPx: snappedCellPx,
    offsetX: finalOffsetX,
    offsetY: finalOffsetY,
    cellCountX,
    cellCountY,
    confidence,
    score: combinedScore,
    source: 'detection' as GridDetectionSource,
  };
}

// ─── Additional public helpers ───────────────────────────────────────────────

/**
 * Return the raw pixel dimensions of an image file without full decoding.
 * Returns null when sharp cannot read the file.
 */
export async function getImageDimensions(filePath: string): Promise<ImageDimensions | null> {
  try {
    const meta = await sharp(filePath).metadata();
    const w = meta.width;
    const h = meta.height;
    if (!w || !h) return null;
    return { width: w, height: h };
  } catch {
    return null;
  }
}

/**
 * Parse grid cell counts embedded in a filename and compute a full
 * GridDetectionResult when the dimensions are plausible.
 *
 * Recognises patterns like:
 *   tavern_40x22.jpg   →  40 columns × 22 rows
 *   dungeon-30X20.png  →  30 columns × 20 rows
 *   map_15x15_v2.webp  →  15 columns × 15 rows
 *
 * Validation:
 *   - Cell width and height derived from image dimensions must agree within 20%
 *     (ensures the parsed numbers are actually a square-cell grid, not a
 *     coincidental NN×NN substring in the filename).
 *   - Grid counts must be in [2, 200].
 *
 * Returns null when no valid grid pattern is found.
 */
export function parseGridFromFilename(
  filename: string,
  imageWidth: number,
  imageHeight: number,
): GridDetectionResult | null {
  // Match a standalone WxH token — must be preceded by a non-digit boundary
  // and followed by a non-digit (or end of string / extension dot).
  const match = /(?:^|[^0-9])(\d{1,4})[xX](\d{1,4})(?:[^0-9]|$)/.exec(filename);
  if (!match) return null;

  const cellCountX = parseInt(match[1]!, 10);
  const cellCountY = parseInt(match[2]!, 10);

  // Sanity check — grids smaller than 2×2 or larger than 200×200 are nonsensical
  if (cellCountX < 2 || cellCountY < 2 || cellCountX > 200 || cellCountY > 200) return null;

  // Compute implied cell sizes in each axis
  const cellW = imageWidth / cellCountX;
  const cellH = imageHeight / cellCountY;

  // Reject if the implied cells are wildly non-square (>20% difference)
  // — this filters out coincidental NN×NN strings that don't represent a grid.
  const ratio = Math.max(cellW, cellH) / Math.min(cellW, cellH);
  if (ratio > 1.2) return null;

  // Average to get a single cell size and snap to standard
  const cellPx = snapToStandard((cellW + cellH) / 2);

  return {
    cellPx,
    offsetX: 0,
    offsetY: 0,
    cellCountX,
    cellCountY,
    confidence: 'high',
    score: 1,
    source: 'filename' as GridDetectionSource,
  };
}

/**
 * Compute a fallback grid when neither filename parsing nor autocorrelation
 * produced a result.
 *
 * Strategy:
 *  1. Use 70 px cells (a typical VTT default).
 *  2. If that would produce more than MAX_CELLS cells on either axis, scale
 *     the cell size up so the count stays reasonable.
 *
 * Always returns a non-null result.
 */
const FALLBACK_CELL_PX = 70;
const MAX_CELLS = 100;

export function computeFallbackGrid(dims: ImageDimensions): GridDetectionResult {
  let cellPx = FALLBACK_CELL_PX;

  // Scale up if image is very large
  const maxCellsByWidth = Math.ceil(dims.width / MAX_CELLS);
  const maxCellsByHeight = Math.ceil(dims.height / MAX_CELLS);
  if (maxCellsByWidth > cellPx || maxCellsByHeight > cellPx) {
    cellPx = Math.max(maxCellsByWidth, maxCellsByHeight);
    // Snap to nearest standard size
    cellPx = snapToStandard(cellPx);
  }

  return {
    cellPx,
    offsetX: 0,
    offsetY: 0,
    cellCountX: Math.ceil(dims.width / cellPx),
    cellCountY: Math.ceil(dims.height / cellPx),
    confidence: 'low',
    score: 0,
    source: 'fallback' as GridDetectionSource,
  };
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

/**
 * Compute the normalised autocorrelation of `signal` and return ALL local
 * maxima (peaks) within [minLag, maxLag], sorted by score descending.
 */
function autocorrelationPeaks(
  signal: Float64Array,
  minLag: number,
  maxLag: number,
): { lag: number; score: number }[] {
  const N = signal.length;

  // Subtract mean to centre the signal
  let mean = 0;
  for (let i = 0; i < N; i++) mean += signal[i]!;
  mean /= N;

  const centred = new Float64Array(N);
  for (let i = 0; i < N; i++) centred[i] = signal[i]! - mean;

  // Normalisation constant: autocorrelation at lag 0
  let norm = 0;
  for (let i = 0; i < N; i++) norm += centred[i]! * centred[i]!;
  if (norm < 1e-12) return [];

  // Build autocorrelation array for lags [minLag, maxLag]
  const clampedMax = Math.min(maxLag, N - 1);
  const acorr = new Float64Array(clampedMax + 1);
  for (let lag = minLag; lag <= clampedMax; lag++) {
    let sum = 0;
    for (let i = 0; i < N - lag; i++) {
      sum += centred[i]! * centred[i + lag]!;
    }
    acorr[lag] = sum / norm;
  }

  // Collect all local maxima
  const peaks: { lag: number; score: number }[] = [];
  for (let lag = minLag + 1; lag < clampedMax; lag++) {
    if (acorr[lag]! > acorr[lag - 1]! && acorr[lag]! > acorr[lag + 1]! && acorr[lag]! > 0) {
      peaks.push({ lag, score: acorr[lag]! });
    }
  }

  // Sort by score descending
  peaks.sort((a, b) => b.score - a.score);
  return peaks;
}

/**
 * Brute-force search for the best grid offset on a 1-D projection.
 *
 * For each candidate offset [0, cellPx), sums the projection values at every
 * grid-line position (offset, offset + cellPx, offset + 2*cellPx, …) using
 * a 3-pixel-wide window.  The offset producing the highest total means grid
 * lines land on the darkest columns/rows — i.e. correct alignment.
 */
function findBestOffset(projection: Float64Array, cellPx: number): number {
  const N = projection.length;
  let bestOff = 0;
  let bestSum = -Infinity;

  for (let off = 0; off < cellPx; off++) {
    let lineSum = 0;
    let count = 0;
    for (let pos = off; pos < N; pos += cellPx) {
      // Sum a 3px window centred on the grid-line position
      for (let d = -1; d <= 1; d++) {
        const idx = pos + d;
        if (idx >= 0 && idx < N) {
          lineSum += projection[idx]!;
          count++;
        }
      }
    }
    const avg = count > 0 ? lineSum / count : 0;
    if (avg > bestSum) {
      bestSum = avg;
      bestOff = off;
    }
  }

  return bestOff;
}

/**
 * Snap `rawPx` to the nearest VTT-standard cell size if within SNAP_TOLERANCE,
 * otherwise round to the nearest integer.
 */
function snapToStandard(rawPx: number): number {
  let nearest = STANDARD_SIZES[0]!;
  let nearestDist = Infinity;
  for (const s of STANDARD_SIZES) {
    const d = Math.abs(rawPx - s);
    if (d < nearestDist) {
      nearestDist = d;
      nearest = s;
    }
  }
  if (nearestDist <= SNAP_TOLERANCE) return nearest;
  return Math.round(rawPx);
}
