/**
 * grid-detection.ts
 *
 * Server-side automatic grid-parameter detection for RPG battle maps.
 *
 * Algorithm:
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

export interface GridDetectionResult {
  cellPx: number;
  offsetX: number;
  offsetY: number;
  cellCountX: number;
  cellCountY: number;
  confidence: 'high' | 'medium' | 'low';
  score: number;
}

// ─── Constants ───────────────────────────────────────────────────────────────

/** Maximum edge length used for analysis — downsampled if larger. */
const MAX_ANALYSIS_PX = 2000;

/** Smallest grid cell we will attempt to detect (px in analysis space). */
const MIN_CELL_PX = 30;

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

  // ── Step 4: Autocorrelation to find dominant period ────────────────────────
  const {
    period: rawCellW,
    peakScore: scoreX,
    phase: phaseX,
  } = autocorrelationPeak(colSum, MIN_CELL_PX, MAX_CELL_PX);
  const {
    period: rawCellH,
    peakScore: scoreY,
    phase: phaseY,
  } = autocorrelationPeak(rowSum, MIN_CELL_PX, MAX_CELL_PX);

  if (rawCellW === null || rawCellH === null) return null;

  const combinedScore = (scoreX + scoreY) / 2;
  if (combinedScore < MED_THRESHOLD) return null;

  // ── Step 5: Average cell size for square grids ─────────────────────────────
  const rawCellPx = (rawCellW + rawCellH) / 2;

  // ── Step 6: Snap to nearest VTT-standard size ──────────────────────────────
  //   But work in *original* pixel space for the final output.
  const rawCellPxOriginal = rawCellPx / scale;
  const snappedCellPx = snapToStandard(rawCellPxOriginal);

  // ── Step 7: Compute offsets in original pixel space ────────────────────────
  //   Phase is the position of the first peak in analysis space; scale back.
  //   Offset = (phase + cropX0_in_orig) mod cellPx, clamped to [0, cellPx)
  const phaseXOrig = phaseX / scale + cropX0 / scale;
  const phaseYOrig = phaseY / scale + cropY0 / scale;

  const offsetX = Math.round(((phaseXOrig % snappedCellPx) + snappedCellPx) % snappedCellPx);
  const offsetY = Math.round(((phaseYOrig % snappedCellPx) + snappedCellPx) % snappedCellPx);

  // ── Step 8: Cell counts ────────────────────────────────────────────────────
  const cellCountX = Math.round(origW / snappedCellPx);
  const cellCountY = Math.round(origH / snappedCellPx);

  // ── Step 9: Confidence classification ─────────────────────────────────────
  const confidence: GridDetectionResult['confidence'] =
    combinedScore >= HIGH_THRESHOLD ? 'high' : combinedScore >= MED_THRESHOLD ? 'medium' : 'low';

  return {
    cellPx: snappedCellPx,
    offsetX,
    offsetY,
    cellCountX,
    cellCountY,
    confidence,
    score: combinedScore,
  };
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

/**
 * Compute the normalised autocorrelation of `signal` and return the lag of
 * the first dominant peak within [minLag, maxLag].
 *
 * Returns null for period/phase when no clear peak is found.
 */
function autocorrelationPeak(
  signal: Float64Array,
  minLag: number,
  maxLag: number,
): { period: number | null; peakScore: number; phase: number } {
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
  if (norm < 1e-12) return { period: null, peakScore: 0, phase: 0 };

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

  // Find the first local maximum that exceeds its neighbours
  let bestLag = 0;
  let bestVal = -Infinity;
  for (let lag = minLag + 1; lag < clampedMax; lag++) {
    if (acorr[lag]! > acorr[lag - 1]! && acorr[lag]! > acorr[lag + 1]! && acorr[lag]! > bestVal) {
      bestLag = lag;
      bestVal = acorr[lag]!;
    }
  }

  if (bestVal <= 0 || bestLag < minLag) {
    return { period: null, peakScore: 0, phase: 0 };
  }

  // Phase: find the first peak in the *original* signal within one period
  const phase = findFirstPeak(signal, bestLag);

  return { period: bestLag, peakScore: bestVal, phase };
}

/**
 * Find the position of the first local maximum in `signal` whose value
 * is at least half the global maximum, within the first `period` samples.
 */
function findFirstPeak(signal: Float64Array, period: number): number {
  const end = Math.min(period, signal.length - 1);
  let best = -1;
  let bestVal = -Infinity;
  for (let i = 1; i < end; i++) {
    if (signal[i]! > signal[i - 1]! && signal[i]! > (signal[i + 1] ?? 0)) {
      if (signal[i]! > bestVal) {
        bestVal = signal[i]!;
        best = i;
      }
    }
  }
  return best < 0 ? 0 : best;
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
