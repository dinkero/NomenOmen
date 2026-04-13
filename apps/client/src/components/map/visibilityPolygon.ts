// ---------------------------------------------------------------------------
// visibilityPolygon.ts — 2-D visibility / line-of-sight computation
//
// Given an observer position, a sight radius (pixels), and a list of wall
// segments that block vision, this module computes the set of points that
// are visible to the observer (the "visibility polygon").
//
// Algorithm (shadow-casting / angular sweep):
//   1. Clip every blocking wall segment to the sight circle so that all
//      geometry we test against lies within (or on) the radius boundary.
//   2. Weld nearly-coincident segment endpoints to eliminate micro-gaps.
//   3. Build a vertex adjacency map — for each unique vertex, know which
//      wall segments meet there.
//   4. For every unique vertex, emit smart offset rays:
//      - If the vertex is a shared corner (2+ segments meet), cast offset
//        rays aimed at points slightly along each wall arm.  This avoids
//        the classic "convex corner leakage" bug where blind ±ε angular
//        offsets shoot into the angular dead-zone between two walls.
//      - If the vertex is a free endpoint (only 1 segment), cast the
//        traditional angle ± ε offsets to peek around the wall's end.
//   5. For every angle, cast a ray and find the nearest wall intersection.
//   6. Sort hit points by angle → connect them into a polygon.
//   7. Clamp points to the circle, interpolate arcs between boundary hits.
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

/**
 * Vertex welding tolerance (world pixels).
 *
 * Wall endpoints that are closer than this are snapped to the same
 * coordinate.  This eliminates micro-gaps at corners caused by either:
 *   • Imprecise manual placement in the level editor, or
 *   • Floating-point drift introduced by clipSegmentToCircle().
 *
 * 0.5 px is well below visual threshold but large enough to catch
 * float rounding noise.
 */
const WELD_TOLERANCE = 0.5;

// ── Low-level geometry helpers ────────────────────────────────────────────

/**
 * Ray-segment intersection.
 * Ray:     origin + t * dir   (t ≥ 0)
 * Segment: a + u * (b - a)    (0 ≤ u ≤ 1)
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
  const s_dx = bx - ax;
  const s_dy = by - ay;

  const denom = dx * s_dy - dy * s_dx;
  if (Math.abs(denom) < EPS) return -1; // parallel / collinear

  const t = ((ax - ox) * s_dy - (ay - oy) * s_dx) / denom;
  const u = ((ax - ox) * dy - (ay - oy) * dx) / denom;

  if (t < -EPS || u < -EPS || u > 1 + EPS) return -1;
  return Math.max(0, t);
}

/** Squared distance between two points. */
function dist2(ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  return dx * dx + dy * dy;
}

// ── Vertex welding ────────────────────────────────────────────────────────

interface Seg {
  ax: number;
  ay: number;
  bx: number;
  by: number;
}

/**
 * Weld segment endpoints that are within `WELD_TOLERANCE` of each other
 * to the same canonical coordinate.  Mutates segments in place.
 */
function weldSegmentVertices(segments: Seg[]): void {
  const canonical: { x: number; y: number }[] = [];
  const tolerance2 = WELD_TOLERANCE * WELD_TOLERANCE;

  function weld(x: number, y: number): { x: number; y: number } {
    for (const c of canonical) {
      const ddx = x - c.x;
      const ddy = y - c.y;
      if (ddx * ddx + ddy * ddy <= tolerance2) {
        return c;
      }
    }
    const pt = { x, y };
    canonical.push(pt);
    return pt;
  }

  for (const seg of segments) {
    const a = weld(seg.ax, seg.ay);
    seg.ax = a.x;
    seg.ay = a.y;
    const b = weld(seg.bx, seg.by);
    seg.bx = b.x;
    seg.by = b.y;
  }
}

// ── Collinear segment merging ─────────────────────────────────────────────

/**
 * Merge collinear segments that share a welded vertex into a single longer
 * segment.  This eliminates interior vertices along straight walls built
 * from multiple end-to-end pieces.
 *
 * Without this, a ray passing through the shared interior vertex of two
 * collinear segments can leak through because:
 *   1. The ray is nearly parallel to the wall, making `denom` in the
 *      ray-segment intersection very small → numerically unstable.
 *   2. Both segments report u ≈ 0 or u ≈ 1 at the shared vertex, and
 *      floating-point noise can push u just outside [0, 1] on BOTH
 *      segments simultaneously → the ray misses both and leaks through.
 *   3. The "smart offset" rays aimed along the wall arms don't peek to
 *      the *side* of the wall — they aim along it — so they provide no
 *      side coverage.
 *
 * By merging A→B + B→C into A→C, vertex B is removed entirely, and the
 * ray must hit the single A→C segment at an interior u value (well away
 * from the numerically dangerous 0/1 boundary).
 *
 * Algorithm:
 *   1. Build an adjacency map: for each vertex, which segments touch it.
 *   2. Find interior vertices: vertices touched by exactly 2 segments
 *      where the two segments are collinear.
 *   3. Merge the two segments into one, remove the old two, add the new.
 *   4. Repeat until no more merges are possible (handles chains A-B-C-D).
 */
function mergeCollinearSegments(segments: Seg[]): Seg[] {
  // 2-D cross product of vectors (bx-ax, by-ay) and (cx-ax, cy-ay)
  function cross2(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number {
    return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  }

  /**
   * Check if three points are collinear within a tolerance proportional to
   * the segment lengths.  Uses the area-of-triangle test:
   *   |cross(B-A, C-A)| / |B-A| < threshold  (pixel distance from C to line AB)
   */
  function areCollinear3(
    ax: number,
    ay: number,
    bx: number,
    by: number,
    cx: number,
    cy: number,
  ): boolean {
    const c = Math.abs(cross2(ax, ay, bx, by, cx, cy));
    const lenAB = Math.sqrt((bx - ax) ** 2 + (by - ay) ** 2);
    if (lenAB < 1e-9) return true; // degenerate
    // Distance from C to line AB must be < 1 px
    return c / lenAB < 1.0;
  }

  // Work on a mutable copy
  let segs = segments.slice();
  let changed = true;

  while (changed) {
    changed = false;

    // Build vertex → segment-index adjacency
    const vtxSegs = new Map<string, number[]>();
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i]!;
      for (const key of [vtxKey(s.ax, s.ay), vtxKey(s.bx, s.by)]) {
        let list = vtxSegs.get(key);
        if (!list) {
          list = [];
          vtxSegs.set(key, list);
        }
        list.push(i);
      }
    }

    // Find a mergeable pair
    const merged = new Set<number>();
    const newSegs: Seg[] = [];

    for (const [_key, idxs] of vtxSegs) {
      if (idxs.length !== 2) continue;
      const [i, j] = idxs as [number, number];
      if (merged.has(i) || merged.has(j)) continue;

      const si = segs[i]!;
      const sj = segs[j]!;

      // Find the shared vertex and the two outer endpoints
      let shared: { x: number; y: number } | null = null;
      let outerI: { x: number; y: number } | null = null;
      let outerJ: { x: number; y: number } | null = null;

      const ai = { x: si.ax, y: si.ay };
      const bi = { x: si.bx, y: si.by };
      const aj = { x: sj.ax, y: sj.ay };
      const bj = { x: sj.bx, y: sj.by };

      if (ai.x === aj.x && ai.y === aj.y) {
        shared = ai;
        outerI = bi;
        outerJ = bj;
      } else if (ai.x === bj.x && ai.y === bj.y) {
        shared = ai;
        outerI = bi;
        outerJ = aj;
      } else if (bi.x === aj.x && bi.y === aj.y) {
        shared = bi;
        outerI = ai;
        outerJ = bj;
      } else if (bi.x === bj.x && bi.y === bj.y) {
        shared = bi;
        outerI = ai;
        outerJ = aj;
      }

      if (!shared || !outerI || !outerJ) continue;

      // Check collinearity: all three points (outerI, shared, outerJ) on one line
      if (!areCollinear3(outerI.x, outerI.y, shared.x, shared.y, outerJ.x, outerJ.y)) {
        continue;
      }

      // Merge: replace both segments with outerI → outerJ
      merged.add(i);
      merged.add(j);
      newSegs.push({ ax: outerI.x, ay: outerI.y, bx: outerJ.x, by: outerJ.y });
      changed = true;
    }

    if (changed) {
      // Rebuild: keep unmerged + add new merged
      const kept: Seg[] = [];
      for (let i = 0; i < segs.length; i++) {
        if (!merged.has(i)) kept.push(segs[i]!);
      }
      segs = [...kept, ...newSegs];
    }
  }

  return segs;
}

// ── Clip segment to circle ────────────────────────────────────────────────

/**
 * Clip a line segment to a circle centred at (ccx, ccy) with radius r.
 * Returns the clipped segment, or null if entirely outside.
 */
function clipSegmentToCircle(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  ccx: number,
  ccy: number,
  r: number,
): Seg | null {
  const dx = bx - ax;
  const dy = by - ay;
  const fx = ax - ccx;
  const fy = ay - ccy;
  const a = dx * dx + dy * dy;

  if (a < 1e-12) {
    return fx * fx + fy * fy <= r * r + EPS ? { ax, ay, bx, by } : null;
  }

  const b = 2 * (fx * dx + fy * dy);
  const c = fx * fx + fy * fy - r * r;
  const disc = b * b - 4 * a * c;

  const dA2 = fx * fx + fy * fy;
  const gx = bx - ccx;
  const gy = by - ccy;
  const dB2 = gx * gx + gy * gy;
  const r2 = r * r;

  if (dA2 <= r2 + EPS && dB2 <= r2 + EPS) {
    return { ax, ay, bx, by };
  }

  if (disc < 0) return null;

  const sqrtDisc = Math.sqrt(disc);
  const tEnter = (-b - sqrtDisc) / (2 * a);
  const tExit = (-b + sqrtDisc) / (2 * a);

  const t0 = Math.max(0, tEnter);
  const t1 = Math.min(1, tExit);

  if (t0 > t1 + EPS) return null;

  return {
    ax: ax + t0 * dx,
    ay: ay + t0 * dy,
    bx: ax + t1 * dx,
    by: ay + t1 * dy,
  };
}

// ── Vertex adjacency & smart offset rays ──────────────────────────────────

/**
 * Encode a vertex coordinate into a string key for map lookups.
 * Because we've already welded vertices, exact equality works.
 */
function vtxKey(x: number, y: number): string {
  return `${x},${y}`;
}

/**
 * For each unique vertex, collect the "other end" of every segment meeting
 * there.  This tells us the wall arm directions at each corner.
 */
function buildVertexAdjacency(segments: Seg[]): Map<string, { x: number; y: number }[]> {
  const adj = new Map<string, { x: number; y: number }[]>();

  function addArm(vx: number, vy: number, ox: number, oy: number) {
    const key = vtxKey(vx, vy);
    let arms = adj.get(key);
    if (!arms) {
      arms = [];
      adj.set(key, arms);
    }
    // Avoid duplicate arms (same wall registered from both endpoints)
    for (const a of arms) {
      if (Math.abs(a.x - ox) < EPS && Math.abs(a.y - oy) < EPS) return;
    }
    arms.push({ x: ox, y: oy });
  }

  for (const seg of segments) {
    // At endpoint A, the wall arm goes toward B
    addArm(seg.ax, seg.ay, seg.bx, seg.by);
    // At endpoint B, the wall arm goes toward A
    addArm(seg.bx, seg.by, seg.ax, seg.ay);
  }

  return adj;
}

/**
 * Collect ray angles for all segment vertices.  This is the key fix for
 * corner leakage:
 *
 * - **Shared corners** (vertex touched by 2+ segments): Instead of blind
 *   angular ±ε offsets (which can shoot into the angular dead-zone between
 *   two wall arms at convex corners), we cast offset rays aimed at points
 *   slightly *along each wall arm*.  These rays are geometrically guaranteed
 *   to intersect their respective wall segments, not leak past them.
 *
 * - **Free endpoints** (vertex touched by only 1 segment): We use the
 *   traditional angular ±ε offsets to correctly peek around the wall's end
 *   into the open space behind it.
 */
function collectVertexAngles(
  segments: Seg[],
  adj: Map<string, { x: number; y: number }[]>,
  cx: number,
  cy: number,
): number[] {
  const angles: number[] = [];
  const visited = new Set<string>();

  /** Small fraction of the wall arm to offset along (5% of arm length). */
  const ARM_FRAC = 0.05;
  /** Angular offset for free endpoints (radians). */
  const TINY = 0.0003;

  for (const seg of segments) {
    for (const ep of [
      { x: seg.ax, y: seg.ay },
      { x: seg.bx, y: seg.by },
    ]) {
      const key = vtxKey(ep.x, ep.y);
      if (visited.has(key)) continue;
      visited.add(key);

      // Always cast a ray directly at the vertex
      const vAngle = Math.atan2(ep.y - cy, ep.x - cx);
      angles.push(vAngle);

      const arms = adj.get(key);
      if (!arms || arms.length === 0) continue;

      if (arms.length >= 2) {
        // ── Shared corner: cast offset rays along each wall arm ──────────
        // For each arm emanating from this vertex, aim a ray at a point
        // slightly along the arm.  This is guaranteed to hit the wall
        // segment (since the target is on the segment), and correctly
        // avoids the angular dead-zone at convex corners.
        for (const arm of arms) {
          const tx = ep.x + (arm.x - ep.x) * ARM_FRAC;
          const ty = ep.y + (arm.y - ep.y) * ARM_FRAC;
          const armAngle = Math.atan2(ty - cy, tx - cx);
          angles.push(armAngle);
        }
      } else {
        // ── Free endpoint: traditional angular ±ε offsets ────────────────
        // Only one segment meets here, so we need the classic peek-around
        // behaviour to see into the open space on the other side of the
        // wall's end.
        angles.push(vAngle - TINY, vAngle + TINY);
      }
    }
  }

  return angles;
}

// ── Main export ───────────────────────────────────────────────────────────

/**
 * Compute the visibility polygon for an observer at (cx, cy) with sight
 * radius `radiusPx`, blocked by the provided wall segments.
 *
 * Returns an array of {x, y} points (world pixels) forming the boundary of
 * the visible area.  If there are no blocking walls the result is a regular
 * N-gon approximating the sight circle.
 */
export function computeVisibilityPolygon(
  cx: number,
  cy: number,
  radiusPx: number,
  walls: VisionWall[],
): Pt[] {
  // ── 0. Filter & clip wall segments to the sight circle ─────────────────

  const segments: Seg[] = [];
  for (const w of walls) {
    if (!w.blocksVision) continue;
    if (w.wallType === 'door' && w.doorState === 'open') continue;
    const clipped = clipSegmentToCircle(w.start.x, w.start.y, w.end.x, w.end.y, cx, cy, radiusPx);
    if (clipped) segments.push(clipped);
  }

  // ── 1. Weld vertices ──────────────────────────────────────────────────
  weldSegmentVertices(segments);

  // ── 1b. Merge collinear segments ──────────────────────────────────────
  // Walls built from multiple end-to-end collinear pieces (common in VTT
  // editors) leave interior vertices that are numerically fragile.  A ray
  // can leak through the shared endpoint of two collinear segments because
  // the ray-segment intersection is unstable when the ray is nearly
  // parallel to the wall (small denom) and u is right at 0 or 1.
  // Merging A→B + B→C into A→C eliminates these interior cracks entirely.
  const mergedSegments = mergeCollinearSegments(segments);

  const r2 = radiusPx * radiusPx;

  // ── 2. Build vertex adjacency & collect smart offset angles ────────────

  const adj = buildVertexAdjacency(mergedSegments);

  const angles: number[] = [];

  // Fixed circle fan — one ray every ~1.5° for smooth arcs
  const CIRCLE_STEPS = 240;
  for (let i = 0; i < CIRCLE_STEPS; i++) {
    angles.push((i / CIRCLE_STEPS) * Math.PI * 2);
  }

  // Vertex-derived angles (smart offsets)
  const vertexAngles = collectVertexAngles(mergedSegments, adj, cx, cy);
  angles.push(...vertexAngles);

  // ── 2b. Pin rays to clipped boundary vertices ─────────────────────────
  //
  // When clipSegmentToCircle trims a wall to the sight circle, it creates
  // a virtual endpoint exactly on the circumference.  This point is the
  // precise geometric anchor where the wall meets the vision boundary.
  //
  // The fixed circle-fan rays (every 1.5°) and the vertex-derived offset
  // rays may NOT pass through this exact point — its angle can fall between
  // two fan rays, and the arm-offset rays aim *along* the wall, not *at*
  // the boundary intersection.
  //
  // Without an explicit ray aimed at this point, the polygon has no vertex
  // there, and the arc interpolation draws a flat chord across the gap
  // where the wall meets the circle.
  //
  // Fix: for every segment endpoint that sits on (or very near) the circle
  // boundary, emit a ray at its exact angle.  This guarantees the polygon
  // has a vertex pinned to the wall-circle intersection.
  const BOUNDARY_PIN_TOL = 2.0; // px — how close to the radius counts as "on boundary"
  for (const seg of mergedSegments) {
    for (const ep of [
      { x: seg.ax, y: seg.ay },
      { x: seg.bx, y: seg.by },
    ]) {
      const edx = ep.x - cx;
      const edy = ep.y - cy;
      const eDist = Math.sqrt(edx * edx + edy * edy);
      if (Math.abs(eDist - radiusPx) <= BOUNDARY_PIN_TOL) {
        angles.push(Math.atan2(edy, edx));
      }
    }
  }

  // ── 3. Cast rays ──────────────────────────────────────────────────────
  //
  // For each ray, compute the hit point and store both:
  //   • `angle`   — the TRUE angle of the hit point from the observer,
  //                 computed via atan2 on the actual hit coordinates.
  //   • `dist`    — squared distance from observer to hit point.
  //
  // Using the hit-point angle (not the input ray angle) is critical.
  // Near a doorway corner, the input ray angle and the hit-point angle
  // can differ because the wall intersection snaps the hit to the wall
  // surface.  Sorting by input ray angle causes Z-fold self-intersections
  // when three nearby rays (vertex, arm-offset, opening-peeking) produce
  // hit points whose true angles are in a different order than the input
  // ray angles.

  // Threshold for classifying a wall hit as "on the circle boundary".
  // When a wall endpoint was created by clipSegmentToCircle, it sits at
  // distance ≈ radiusPx.  We treat any wall hit within this tolerance of
  // the radius as being "on the boundary" for arc-interpolation purposes.
  const BOUNDARY_TOL = 1.5; // px

  const hits: {
    angle: number;
    x: number;
    y: number;
    dist2: number;
    onBoundary: boolean;
    hitWall: boolean;
  }[] = [];

  for (const angle of angles) {
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);

    let closestT = radiusPx + 1;
    let hitWall = false;

    for (const seg of mergedSegments) {
      const t = raySegmentIntersect(cx, cy, dx, dy, seg.ax, seg.ay, seg.bx, seg.by);
      if (t > EPS && t < closestT) {
        closestT = t;
        hitWall = true;
      }
    }

    // Clamp wall hits that overshoot slightly due to floating point
    if (hitWall && closestT > radiusPx) {
      if (closestT <= radiusPx + 0.5) {
        closestT = radiusPx;
      } else {
        // Wall hit is beyond the radius — treat as no hit
        hitWall = false;
      }
    }

    if (!hitWall) {
      closestT = radiusPx;
    }

    const hx = cx + dx * closestT;
    const hy = cy + dy * closestT;

    // Classify whether this hit sits on the circle boundary.
    // A point is "on boundary" if:
    //   • No wall was hit (ray reached the circle edge), OR
    //   • A wall was hit but the hit distance is within BOUNDARY_TOL of the
    //     radius (i.e. the wall's clipped endpoint sits on the circle).
    //
    // Points on the boundary participate in arc interpolation — the polygon
    // should follow the circle arc between them, not draw a flat chord.
    const onBoundary = !hitWall || radiusPx - closestT < BOUNDARY_TOL;

    hits.push({
      angle: Math.atan2(hy - cy, hx - cx),
      x: hx,
      y: hy,
      dist2: (hx - cx) * (hx - cx) + (hy - cy) * (hy - cy),
      onBoundary,
      hitWall,
    });
  }

  // ── 4. Sort by angle (with distance tiebreaker) ───────────────────────
  //
  // Primary:   angle of hit point (true geometric angle).
  // Secondary: distance from observer — closer hits sort first.
  //
  // The distance tiebreaker prevents Z-fold self-intersections at doorway
  // corners.  When multiple rays land at nearly the same angle (e.g. one
  // hits a wall close up, another sails through an opening to the circle
  // boundary), sorting closer-first ensures the polygon traces:
  //   wall-hit → vertex → far-circle-hit
  // in monotonically increasing distance, rather than:
  //   wall-hit → far-circle-hit → vertex  (Z-fold / self-intersection)
  //
  // The 1e-9 angular tolerance groups hits that are at "effectively the
  // same angle" and lets the distance tiebreaker control their order.

  hits.sort((a, b) => {
    const da = a.angle - b.angle;
    if (Math.abs(da) > 1e-9) return da;
    // Same angle: closer to observer first
    return a.dist2 - b.dist2;
  });

  // ── 5. Deduplicate ────────────────────────────────────────────────────
  // Merge hits at nearly the same position.  When merging, prefer wall
  // hits (hitWall=true) over circle-boundary hits — a wall hit at a
  // given position always takes priority.

  type SortedHit = {
    x: number;
    y: number;
    angle: number;
    dist2: number;
    onBoundary: boolean;
    hitWall: boolean;
  };
  const deduped: SortedHit[] = [];
  for (const h of hits) {
    if (deduped.length > 0) {
      const prev = deduped[deduped.length - 1]!;
      if (dist2(h.x, h.y, prev.x, prev.y) < 0.5) {
        // Prefer wall hits over non-wall hits
        if (h.hitWall && !prev.hitWall) {
          deduped[deduped.length - 1] = { ...h };
        }
        continue;
      }
    }
    deduped.push({ ...h });
  }

  // Wrap-around: last vs first
  if (deduped.length > 1) {
    const first = deduped[0]!;
    const last = deduped[deduped.length - 1]!;
    if (dist2(first.x, first.y, last.x, last.y) < 0.5) {
      if (last.hitWall && !first.hitWall) deduped[0] = last;
      deduped.pop();
    }
  }

  // ── 6. Clamp to the sight circle ──────────────────────────────────────
  for (const p of deduped) {
    const pdx = p.x - cx;
    const pdy = p.y - cy;
    const d2 = pdx * pdx + pdy * pdy;
    if (d2 > r2 + 1) {
      const d = Math.sqrt(d2);
      p.x = cx + (pdx / d) * radiusPx;
      p.y = cy + (pdy / d) * radiusPx;
    }
  }

  if (deduped.length < 3) {
    return _circlePolygon(cx, cy, radiusPx, CIRCLE_STEPS);
  }

  // ── 7. Interpolate arc points between adjacent boundary hits ──────────
  //
  // When two consecutive polygon vertices are both "on the boundary"
  // (either pure circle-edge rays or wall-hits at the clipping radius),
  // the polygon edge should follow the circle arc, not cut a flat chord.
  //
  // The key fix: using `onBoundary` instead of the old `onCircle` flag.
  // Wall endpoints created by clipSegmentToCircle sit at distance ≈ radius
  // and are classified as onBoundary=true.  Without this, the arc between
  // a clipped wall endpoint and the adjacent circle-fan hit would be drawn
  // as a straight chord — creating a visible flat gap at the boundary.

  const ARC_STEP = (Math.PI * 2) / CIRCLE_STEPS;

  const polygon: Pt[] = [];
  for (let i = 0; i < deduped.length; i++) {
    const cur = deduped[i]!;
    polygon.push({ x: cur.x, y: cur.y });

    const next = deduped[(i + 1) % deduped.length]!;
    if (cur.onBoundary && next.onBoundary) {
      let a0 = cur.angle;
      let a1 = next.angle;
      if (a1 < a0) a1 += Math.PI * 2;
      const span = a1 - a0;
      if (span > ARC_STEP * 1.5 && span < Math.PI * 2 - ARC_STEP) {
        const steps = Math.ceil(span / ARC_STEP);
        for (let s = 1; s < steps; s++) {
          const a = a0 + (s / steps) * span;
          polygon.push({
            x: cx + Math.cos(a) * radiusPx,
            y: cy + Math.sin(a) * radiusPx,
          });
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
