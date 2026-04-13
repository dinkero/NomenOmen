// ---------------------------------------------------------------------------
// PingLayer — Animated map-ping display
//
// Each ping shows an exclamation-mark (!) drawn in the pinging player's token
// colour, with two concentric rings that pulse outward and fade over 5 s.
// Multiple pings can be active simultaneously; each expires independently.
//
// Coordinate system: world pixels (same as other layers).
// zIndex: 50 (above walls, fog, tokens — always visible).
// ---------------------------------------------------------------------------

import { Container, Graphics, Ticker } from 'pixi.js';
import type { Point } from '@nomenomen/shared';

const PING_DURATION_MS = 5000;
const DEFAULT_PING_COLOR = 0xff4444;
const PING_OUTER_MAX_RADIUS = 44;
const PING_INNER_MAX_RADIUS = 22;

/** Parse a CSS hex colour string (e.g. '#8bc34a') to a PixiJS number. */
function cssColorToHex(css: string): number {
  const cleaned = css.replace('#', '');
  return parseInt(cleaned, 16);
}

interface ActivePing {
  id: string;
  x: number;
  y: number;
  /** Epoch ms when the ping was added */
  startMs: number;
  /** PixiJS colour number */
  color: number;
  g: Graphics;
}

/**
 * PingLayer renders short-lived animated pings on the map canvas.
 *
 * Call `addPing(id, position, color?)` to show a ping.
 * The layer self-manages expiry via PixiJS Ticker.
 */
export class PingLayer extends Container {
  private _pings = new Map<string, ActivePing>();
  private _ticker: Ticker;

  constructor() {
    super();
    this._ticker = new Ticker();
    this._ticker.add(this._update);
    this._ticker.start();
  }

  /** Show an animated ping at the given world-pixel position. */
  addPing(id: string, position: Point, color?: string): void {
    // Remove any existing ping with the same id (re-ping)
    this.removePing(id);

    const g = new Graphics();
    this.addChild(g);

    const pixiColor = color && color.startsWith('#') ? cssColorToHex(color) : DEFAULT_PING_COLOR;

    const ping: ActivePing = {
      id,
      x: position.x,
      y: position.y,
      startMs: performance.now(),
      color: pixiColor,
      g,
    };

    this._pings.set(id, ping);
    this._drawPing(ping, 0);
  }

  /** Immediately remove a ping by id. */
  removePing(id: string): void {
    const ping = this._pings.get(id);
    if (!ping) return;
    this.removeChild(ping.g);
    ping.g.destroy();
    this._pings.delete(id);
  }

  /** Remove all active pings. */
  clear(): void {
    for (const id of this._pings.keys()) {
      this.removePing(id);
    }
  }

  override destroy(options?: Parameters<Container['destroy']>[0]): void {
    this._ticker.destroy();
    super.destroy(options);
  }

  // ── Internal ─────────────────────────────────────────────────────────────

  private _update = (): void => {
    const now = performance.now();
    const expired: string[] = [];

    for (const [id, ping] of this._pings) {
      const elapsed = now - ping.startMs;
      if (elapsed >= PING_DURATION_MS) {
        expired.push(id);
      } else {
        this._drawPing(ping, elapsed / PING_DURATION_MS);
      }
    }

    for (const id of expired) {
      this.removePing(id);
    }
  };

  /** Re-draw a ping graphics object for the given progress (0–1). */
  private _drawPing(ping: ActivePing, t: number): void {
    const g = ping.g;
    g.clear();

    const { x: cx, y: cy, color } = ping;

    // Ease: ring expands quickly then slows
    const outerT = Math.sqrt(t); // easeOut
    const innerT = Math.sqrt(Math.max(0, t - 0.1) / 0.9); // slightly delayed

    const outerR = PING_OUTER_MAX_RADIUS * outerT;
    const innerR = PING_INNER_MAX_RADIUS * innerT;

    // Overall fade: 1 → 0 in the last 40% of the duration
    const alpha = t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4;

    // Outer expanding ring
    if (outerR > 1) {
      g.circle(cx, cy, outerR);
      g.stroke({ width: 2.5, color, alpha: alpha * 0.6 });
    }

    // Inner expanding ring
    if (innerR > 1) {
      g.circle(cx, cy, innerR);
      g.stroke({ width: 2, color, alpha: alpha * 0.75 });
    }

    // ── Exclamation mark (drawn with Graphics paths) ──────────────────────
    // The mark is centred at (cx, cy) and sized to fit inside the inner ring.
    // Scale it with t so it "pops" in at the start.
    const scale = t < 0.15 ? t / 0.15 : 1; // pop-in over first 15 % of duration
    const stemH = 18 * scale; // height of the vertical stem
    const stemW = 5 * scale; // width of the stem
    const dotR = 3 * scale; // radius of the dot
    const gap = 3 * scale; // gap between stem and dot
    const totalH = stemH + gap + dotR * 2;
    const topY = cy - totalH / 2;

    // Stem (rounded rect)
    if (stemH > 0.5) {
      const stemX = cx - stemW / 2;
      const stemY = topY;
      const r = stemW / 2;
      g.roundRect(stemX, stemY, stemW, stemH, r);
      g.fill({ color, alpha: alpha * 0.95 });
    }

    // Dot
    if (dotR > 0.5) {
      const dotY = topY + stemH + gap + dotR;
      g.circle(cx, dotY, dotR);
      g.fill({ color, alpha: alpha * 0.95 });
    }
  }
}
