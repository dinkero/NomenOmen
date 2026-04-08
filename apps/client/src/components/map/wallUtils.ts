// ---------------------------------------------------------------------------
// Wall geometry utilities — collinearity, overlap, and segment splitting.
//
// These helpers are used when placing a door or window on top of an existing
// wall segment. The overlapping portion of the wall is replaced by the new
// door/window, and the remaining wall pieces (before and after the overlap)
// are re-created as separate wall segments.
//
// Coordinate system: world pixels, same as Wall.start / Wall.end.
// ---------------------------------------------------------------------------

import type { Point, Wall } from '@nomenomen/shared';

/** Minimum segment length (px) to bother creating a remainder piece. */
const MIN_SEGMENT_PX = 4;

/** Tolerance for collinearity check (pixels). */
const COLLINEAR_TOLERANCE = 6;

/**
 * Cross product of vectors (b-a) × (c-a).
 */
function cross(a: Point, b: Point, c: Point): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

/**
 * Returns the length of a segment.
 */
function segLen(a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return Math.sqrt(dx * dx + dy * dy);
}

/**
 * Project point `p` onto the line defined by `a`→`b`.
 * Returns the scalar `t` such that the closest point on the line is
 * `a + t*(b-a)`. No clamping — can be outside [0,1].
 */
function projectOntoLine(a: Point, b: Point, p: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-10) return 0;
  return ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
}

/**
 * Interpolate between two points by scalar t.
 */
function lerp(a: Point, b: Point, t: number): Point {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
  };
}

/**
 * Returns true if the two segments are collinear (lie on the same infinite
 * line) within the given pixel tolerance.
 */
function areCollinear(a1: Point, a2: Point, b1: Point, b2: Point): boolean {
  const len = segLen(a1, a2);
  if (len < 1e-6) return false;
  // Check that both endpoints of segment B lie on the line of segment A
  const c1 = Math.abs(cross(a1, a2, b1)) / len;
  const c2 = Math.abs(cross(a1, a2, b2)) / len;
  return c1 <= COLLINEAR_TOLERANCE && c2 <= COLLINEAR_TOLERANCE;
}

/**
 * Result of splitting a wall:
 * - `toDelete` — the id of the wall segment to remove.
 * - `toCreate` — 0, 1, or 2 remainder wall pieces (same properties as the
 *   original wall, but truncated start/end).
 */
export interface WallSplitResult {
  toDelete: string;
  toCreate: Array<{ start: Point; end: Point }>;
}

/**
 * Given an existing wall segment and a new segment (door/window) being placed,
 * compute how to split the existing wall.
 *
 * Returns `null` if the segments are not collinear or do not overlap.
 * Otherwise returns the split result.
 *
 * The new segment is [newStart, newEnd].  The existing wall is
 * [wall.start, wall.end].
 *
 * After the split:
 *   • The portion of the wall that falls inside [newStart, newEnd] is removed.
 *   • Portions outside that range become new wall stubs.
 */
export function computeWallSplit(
  wall: Wall,
  newStart: Point,
  newEnd: Point,
): WallSplitResult | null {
  const { start: wA, end: wB } = wall;

  if (!areCollinear(wA, wB, newStart, newEnd)) return null;

  // Express the new segment's endpoints as scalars along the wall's line.
  const tNew1 = projectOntoLine(wA, wB, newStart);
  const tNew2 = projectOntoLine(wA, wB, newEnd);

  // Normalise so tLo ≤ tHi
  const tLo = Math.min(tNew1, tNew2);
  const tHi = Math.max(tNew1, tNew2);

  // The wall occupies [0, 1]. Compute the overlap interval.
  const overlapLo = Math.max(0, tLo);
  const overlapHi = Math.min(1, tHi);

  // No overlap — the new segment is entirely outside the wall.
  if (overlapHi - overlapLo < 1e-4) return null;

  const remainder: Array<{ start: Point; end: Point }> = [];
  const wallLength = segLen(wA, wB);

  // Left stub: wall from t=0 to t=overlapLo
  if (overlapLo > 1e-4 && wallLength * overlapLo >= MIN_SEGMENT_PX) {
    remainder.push({ start: wA, end: lerp(wA, wB, overlapLo) });
  }

  // Right stub: wall from t=overlapHi to t=1
  if (overlapHi < 1 - 1e-4 && wallLength * (1 - overlapHi) >= MIN_SEGMENT_PX) {
    remainder.push({ start: lerp(wA, wB, overlapHi), end: wB });
  }

  return { toDelete: wall.id, toCreate: remainder };
}

/**
 * Given the full list of current walls and a new segment being placed,
 * return all splits that need to happen.
 *
 * Only walls of type `'wall'` are candidates for splitting — doors and
 * windows are never split by this operation.
 */
export function computeAllWallSplits(
  walls: Wall[],
  newStart: Point,
  newEnd: Point,
): WallSplitResult[] {
  const results: WallSplitResult[] = [];
  for (const wall of walls) {
    if (wall.wallType !== 'wall') continue;
    const split = computeWallSplit(wall, newStart, newEnd);
    if (split) results.push(split);
  }
  return results;
}
