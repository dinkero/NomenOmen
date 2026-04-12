// ---------------------------------------------------------------------------
// visibilityPolygon.ts — 2-D visibility / line-of-sight computation
//
// Given an observer position, a sight radius (pixels), and a list of wall
// segments that block vision, this module computes the set of points that
// are visible to the observer (the "visibility polygon").
//
// Algorithm (shadow-casting / angular sweep):
//   1. Collect all unique wall endpoints within (or near) the sight circle.
//   2. For every unique angle formed by those endpoints (plus tiny ±ε offsets
//      to handle grazing walls), cast a ray from the observer.
//   3. Find the nearest intersection of that ray with any blocking wall.
//   4. Sort hit points by angle → connect them into a polygon.
//   5. The polygon is clipped to the sight-radius circle: if no wall is hit
//      within radius, the hit point is placed on the circle boundary.
//   6. When two adjacent boundary hits are both on the circle boundary,
//      interpolate arc points between them so the polygon edge follows the
//      circle arc instead of cutting a straight chord.
//
// Coordinate system: world pixels (same as everything else in the VTT).
// ---------------------------------------------------------------------------

/** A 2-D point. */
export interface Pt {
  x: number;
  y: number;
}

/** A wall segment that may block vision. */
export interface VisionWall {
  start: Pt;
  end: Pt;
  /** If false this segment is skipped (open doors, windows, etc.). */
  blocksVision: boolean;
  /** Optional door state — open doors don't block vision. */
  doorState?: string | null;
  wallType?: string;
}

const EPS = 1e-6;

// ── Low-level segment math ────────────────────────────────────────────────

/**
 * Ray-segment intersection.
 * Ray: origin + t * dir  (t ≥ 0)
 * Segment: a + u * (b - a)  (0 ≤ u ≤ 1)
 * Returns t (ray parameter) if they intersect, or -1.
 */
function raySegmentIntersect(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const r_px = ox,
    r_py = oy;
  const r_dx = dx,
    r_dy = dy;
  const s_px = ax,
    s_py = ay;
  const s_dx = bx - ax,
    s_dy = by - ay;

  const denom = r_dx * s_dy - r_dy * s_dx;
  if (Math.abs(denom) < EPS) return -1; // parallel

  const t = ((s_px - r_px) * s_dy - (s_py - r_py) * s_dx) / denom;
  const u = ((s_px - r_px) * r_dy - (s_py - r_py) * r_dx) / denom;

  if (t < -EPS || u < -EPS || u > 1 + EPS) return -1;
  return t;
}

/** Squared distance between two points. */
function dist2(ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  return dx * dx + dy * dy;
}

// ── Main export ───────────────────────────────────────────────────────────

/**
 * Compute the visibility polygon for an observer at (cx, cy) with sight
 * radius `radiusPx`, blocked by the provided wall segments.
 *
 * Returns an array of {x, y} points (world pixels) forming the boundary of
 * the visible area.  If there are no blocking walls the result is a regular
 * N-gon approximating the sight circle.
 *
 * @param cx        Observer X in world pixels
 * @param cy        Observer Y in world pixels
 * @param radiusPx  Maximum sight distance in pixels
 * @param walls     All wall segments (only those with blocksVision=true and
 *                  not open doors are used)
 */
export function computeVisibilityPolygon(
  cx: number,
  cy: number,
  radiusPx: number,
  walls: VisionWall[],
): Pt[] {
  // Filter to only vision-blocking walls
  const segments = walls.filter((w) => {
    if (!w.blocksVision) return false;
    // Open doors no longer block vision
    if (w.wallType === 'door' && w.doorState === 'open') return false;
    return true;
  });

  const r2 = radiusPx * radiusPx;

  // ── 1. Collect unique candidate angles ───────────────────────────────────
  // We cast rays at:
  //   • each wall endpoint's angle
  //   • ±ε on either side of each endpoint angle (to handle grazing edges)
  //   • a fixed-resolution circle fan (so open areas stay smooth)

  const angles: number[] = [];

  // Fixed circle resolution — one ray every ~1.5° ensures very smooth arcs
  const CIRCLE_STEPS = 240;
  for (let i = 0; i < CIRCLE_STEPS; i++) {
    angles.push((i / CIRCLE_STEPS) * Math.PI * 2);
  }

  // Use a slightly larger epsilon for grazing-edge rays to avoid precision issues
  // at wall corners.  Too small and the offset ray may still clip the wall;
  // too large and it may miss adjacent geometry.
  const TINY = 0.00035;

  for (const seg of segments) {
    for (const pt of [seg.start, seg.end]) {
      // Skip endpoints that are very far beyond the sight radius
      if (dist2(cx, cy, pt.x, pt.y) > (radiusPx + 2) * (radiusPx + 2)) continue;
      const dx = pt.x - cx;
      const dy = pt.y - cy;
      const angle = Math.atan2(dy, dx);
      angles.push(angle - TINY, angle, angle + TINY);
    }
  }

  // ── 2. Cast rays and collect intersections ────────────────────────────────

  // Track whether each hit landed on a wall or on the circle boundary so we
  // can later interpolate arc points between adjacent boundary hits.
  const hits: { angle: number; x: number; y: number; onCircle: boolean }[] = [];

  for (const angle of angles) {
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);

    // Find the closest blocking wall hit
    let closestT = radiusPx; // default — circle boundary
    let onCircle = true;

    for (const seg of segments) {
      const t = raySegmentIntersect(cx, cy, dx, dy, seg.start.x, seg.start.y, seg.end.x, seg.end.y);
      if (t > EPS && t < closestT) {
        closestT = t;
        onCircle = false;
      }
    }

    const hitX = cx + dx * closestT;
    const hitY = cy + dy * closestT;
    hits.push({ angle, x: hitX, y: hitY, onCircle });
  }

  // ── 3. Sort by angle and deduplicate ─────────────────────────────────────

  hits.sort((a, b) => a.angle - b.angle);

  // ── 4. Remove duplicates (same position within floating-point tolerance) ──

  type SortedHit = { x: number; y: number; angle: number; onCircle: boolean };
  const deduped: SortedHit[] = [];
  for (let i = 0; i < hits.length; i++) {
    const h = hits[i]!;
    const prev = hits[(i - 1 + hits.length) % hits.length]!;
    if (dist2(h.x, h.y, prev.x, prev.y) < 0.01) continue;
    deduped.push(h);
  }

  // ── 5. Clamp all points to the sight circle ───────────────────────────────
  // (They should already be ≤ radius but floating point can overshoot)
  for (const p of deduped) {
    const dx = p.x - cx;
    const dy = p.y - cy;
    const d2 = dx * dx + dy * dy;
    if (d2 > r2) {
      const d = Math.sqrt(d2);
      p.x = cx + (dx / d) * radiusPx;
      p.y = cy + (dy / d) * radiusPx;
    }
  }

  if (deduped.length < 3) {
    return _circlePolygon(cx, cy, radiusPx, CIRCLE_STEPS);
  }

  // ── 6. Interpolate arc points between adjacent boundary hits ──────────────
  //
  // When two consecutive polygon vertices are both on the sight-radius
  // circle boundary the polygon edge should follow the circle arc rather
  // than cut a straight chord.  We insert intermediate arc points to
  // approximate the curve.
  //
  // Angular step for arc interpolation — roughly matches the circle-step
  // resolution so arcs look as smooth as the rest of the circle.
  const ARC_STEP = (Math.PI * 2) / CIRCLE_STEPS;

  const polygon: Pt[] = [];
  for (let i = 0; i < deduped.length; i++) {
    const cur = deduped[i]!;
    polygon.push({ x: cur.x, y: cur.y });

    const next = deduped[(i + 1) % deduped.length]!;
    if (cur.onCircle && next.onCircle) {
      // Both on circle — interpolate arc between them
      let a0 = cur.angle;
      let a1 = next.angle;
      // Ensure we go the short way around (positive direction)
      if (a1 < a0) a1 += Math.PI * 2;
      const span = a1 - a0;
      // Only interpolate if the span is non-trivial (> one arc step) and
      // less than a full half-circle (otherwise it's the long way around
      // and the fixed rays already cover it).
      if (span > ARC_STEP * 1.5 && span < Math.PI) {
        const steps = Math.ceil(span / ARC_STEP);
        for (let s = 1; s < steps; s++) {
          const a = a0 + (s / steps) * span;
          polygon.push({ x: cx + Math.cos(a) * radiusPx, y: cy + Math.sin(a) * radiusPx });
        }
      }
    }
  }

  return polygon.length >= 3 ? polygon : _circlePolygon(cx, cy, radiusPx, CIRCLE_STEPS);
}

/** Fallback: plain circle polygon when there are no blocking walls. */
function _circlePolygon(cx: number, cy: number, r: number, steps: number): Pt[] {
  const pts: Pt[] = [];
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
  }
  return pts;
}
