// ---------------------------------------------------------------------------
// WallLayer — DM-only rendering of wall segments on the map canvas
//
// Architecture:
//   • One Graphics object per Wall (keyed by wall id).
//   • Walls are only visible to the DM — the MapCanvas component passes
//     `isDm` and only renders this layer when true.
//   • Wall types use different colours/styles:
//       wall       → solid white/grey line
//       door       → blue line with door-open/closed marker
//       window     → cyan dashed line
//       invisible  → dashed semi-transparent line (DM hint)
//   • Doors show a small arc/handle indicating open (gap) vs. closed (block).
//   • Drawing preview: live Graphics updated on pointer move.
//
// Coordinate system: world pixels (same as FogLayer / TokenLayer).
// Wall.start and Wall.end are world pixel coordinates.
//
// zIndex: 40 (above FogLayer=30, above TokenLayer=20, above GridLayer=10)
// ---------------------------------------------------------------------------

import { Container, Graphics } from 'pixi.js';
import type { Wall, WallType, DoorState } from '@nomenomen/shared';

// Wall type colours
const WALL_COLORS: Record<WallType, number> = {
  wall: 0xddddee,
  door: 0x66aaff,
  window: 0x44dddd,
  invisible: 0x888888,
};

const WALL_ALPHAS: Record<WallType, number> = {
  wall: 0.9,
  door: 0.85,
  window: 0.8,
  invisible: 0.4,
};

const WALL_WIDTH = 3;
const DOOR_HANDLE_RADIUS = 6;
const DOOR_OPEN_GAP_FRACTION = 0.35; // How much of the door segment is "open" visual gap
const PREVIEW_COLOR = 0xff9900;
const PREVIEW_ALPHA = 0.85;
const PREVIEW_WIDTH = 2.5;

export interface WallLayerOptions {
  // No options needed currently; reserved for future configuration.
}

/**
 * WallLayer renders DM-visible wall segments on the canvas.
 * Call `sync(walls)` whenever the wall array changes.
 * Call `setDrawingPreview(...)` during DM drawing to show a live preview.
 */
export class WallLayer extends Container {
  private _sprites = new Map<string, Graphics>();
  private _preview: Graphics;

  constructor(_opts?: WallLayerOptions) {
    super();
    // Purely visual — never intercept pointer events.
    this.eventMode = 'none';
    this._preview = new Graphics();
    this._preview.zIndex = 100;
    this.sortableChildren = true;
    this.addChild(this._preview);
  }

  /**
   * Reconcile the layer with the current array of Walls.
   */
  sync(walls: Wall[]) {
    const incoming = new Set(walls.map((w) => w.id));

    // Remove stale graphics
    for (const [id, g] of this._sprites) {
      if (!incoming.has(id)) {
        this.removeChild(g);
        g.destroy();
        this._sprites.delete(id);
      }
    }

    // Add or update
    for (const wall of walls) {
      if (!this._sprites.has(wall.id)) {
        const g = new Graphics();
        this._sprites.set(wall.id, g);
        this.addChild(g);
      }
      const g = this._sprites.get(wall.id)!;
      this._drawWall(g, wall);
    }
  }

  private _drawWall(g: Graphics, wall: Wall) {
    g.clear();

    const color = WALL_COLORS[wall.wallType];
    const alpha = WALL_ALPHAS[wall.wallType];
    const sx = wall.start.x;
    const sy = wall.start.y;
    const ex = wall.end.x;
    const ey = wall.end.y;

    if (wall.wallType === 'invisible') {
      // Dashed line via segments
      _drawDashedLine(g, sx, sy, ex, ey, {
        color,
        alpha,
        width: WALL_WIDTH,
        dashLen: 10,
        gapLen: 6,
      });
      return;
    }

    if (wall.wallType === 'window') {
      // Dashed cyan
      _drawDashedLine(g, sx, sy, ex, ey, {
        color,
        alpha,
        width: WALL_WIDTH,
        dashLen: 8,
        gapLen: 4,
      });
      return;
    }

    if (wall.wallType === 'door') {
      _drawDoor(g, sx, sy, ex, ey, wall.doorState, color, alpha);
      return;
    }

    // Standard solid wall
    g.moveTo(sx, sy);
    g.lineTo(ex, ey);
    g.stroke({ width: WALL_WIDTH, color, alpha });

    // Endpoint dots for DM clarity
    g.circle(sx, sy, 3);
    g.fill({ color, alpha: alpha * 0.8 });
    g.circle(ex, ey, 3);
    g.fill({ color, alpha: alpha * 0.8 });
  }

  // ── Drawing preview ─────────────────────────────────────────────────────

  /**
   * Show a preview line from the last placed point to the current cursor.
   * @param points All points so far (chain mode: previous endpoints)
   * @param cursorPt Current pointer position
   */
  setDrawingPreview(points: { x: number; y: number }[], cursorPt: { x: number; y: number } | null) {
    const g = this._preview;
    g.clear();

    if (points.length === 0 || !cursorPt) return;

    const last = points[points.length - 1]!;

    // Chain: draw all confirmed segments
    if (points.length >= 2) {
      for (let i = 0; i < points.length - 1; i++) {
        g.moveTo(points[i]!.x, points[i]!.y);
        g.lineTo(points[i + 1]!.x, points[i + 1]!.y);
      }
      g.stroke({ width: PREVIEW_WIDTH, color: PREVIEW_COLOR, alpha: PREVIEW_ALPHA });
    }

    // In-progress segment from last point to cursor
    g.moveTo(last.x, last.y);
    g.lineTo(cursorPt.x, cursorPt.y);
    g.stroke({ width: PREVIEW_WIDTH, color: PREVIEW_COLOR, alpha: PREVIEW_ALPHA * 0.7 });

    // Vertex dots on confirmed points
    for (const pt of points) {
      g.circle(pt.x, pt.y, 4);
      g.fill({ color: PREVIEW_COLOR, alpha: 0.9 });
    }
  }

  clearPreview() {
    this._preview.clear();
  }
}

// ── Drawing helpers ──────────────────────────────────────────────────────

interface DashOptions {
  color: number;
  alpha: number;
  width: number;
  dashLen: number;
  gapLen: number;
}

function _drawDashedLine(
  g: Graphics,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  opts: DashOptions,
) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.sqrt(dx * dx + dy * dy);
  if (len < 1) return;
  const ux = dx / len;
  const uy = dy / len;

  let pos = 0;
  let drawing = true;
  while (pos < len) {
    const segLen = drawing ? opts.dashLen : opts.gapLen;
    const end = Math.min(pos + segLen, len);
    if (drawing) {
      g.moveTo(x1 + ux * pos, y1 + uy * pos);
      g.lineTo(x1 + ux * end, y1 + uy * end);
    }
    pos = end;
    drawing = !drawing;
  }
  g.stroke({ width: opts.width, color: opts.color, alpha: opts.alpha });
}

function _drawDoor(
  g: Graphics,
  sx: number,
  sy: number,
  ex: number,
  ey: number,
  doorState: DoorState | null,
  color: number,
  alpha: number,
) {
  const isOpen = doorState === 'open';
  const isLocked = doorState === 'locked';

  if (isOpen) {
    // Open door: show a gap in the middle with a small arc to indicate swing
    const mx = (sx + ex) / 2;
    const my = (sy + ey) / 2;
    const dx = ex - sx;
    const dy = ey - sy;
    const len = Math.sqrt(dx * dx + dy * dy);
    const ux = dx / len;
    const uy = dy / len;

    const gapHalf = (len * DOOR_OPEN_GAP_FRACTION) / 2;

    // Left wall segment
    g.moveTo(sx, sy);
    g.lineTo(mx - ux * gapHalf, my - uy * gapHalf);
    // Right wall segment
    g.moveTo(mx + ux * gapHalf, my + uy * gapHalf);
    g.lineTo(ex, ey);
    g.stroke({ width: WALL_WIDTH, color, alpha });

    // Arc showing the door swing direction
    g.circle(mx, my, DOOR_HANDLE_RADIUS);
    g.stroke({ width: 1.5, color, alpha: alpha * 0.6 });
  } else {
    // Closed / locked door: full line + handle marker in middle
    g.moveTo(sx, sy);
    g.lineTo(ex, ey);
    g.stroke({ width: WALL_WIDTH, color, alpha });

    // Handle dot at midpoint
    const mx = (sx + ex) / 2;
    const my = (sy + ey) / 2;
    g.circle(mx, my, DOOR_HANDLE_RADIUS * 0.6);
    g.fill({ color, alpha });

    if (isLocked) {
      // Extra ring for locked
      g.circle(mx, my, DOOR_HANDLE_RADIUS);
      g.stroke({ width: 1.5, color: 0xff4444, alpha: 0.8 });
    }
  }
}
