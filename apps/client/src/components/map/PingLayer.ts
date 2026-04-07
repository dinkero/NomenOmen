// ---------------------------------------------------------------------------
// PingLayer — Animated map-ping display
//
// Each ping shows two concentric rings that pulse outward and fade over 5 s.
// Multiple pings can be active simultaneously; each expires independently.
//
// Coordinate system: world pixels (same as other layers).
// zIndex: 50 (above walls, fog, tokens — always visible).
// ---------------------------------------------------------------------------

import { Container, Graphics, Ticker } from 'pixi.js';
import type { Point } from '@nomenomen/shared';

const PING_DURATION_MS = 5000;
const PING_COLOR = 0xff4444;
const PING_OUTER_MAX_RADIUS = 40;
const PING_INNER_MAX_RADIUS = 20;
const PING_CENTER_RADIUS = 5;

interface ActivePing {
  id: string;
  x: number;
  y: number;
  /** Epoch ms when the ping was added */
  startMs: number;
  g: Graphics;
}

/**
 * PingLayer renders short-lived animated pings on the map canvas.
 *
 * Call `addPing(id, position)` to show a ping.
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
  addPing(id: string, position: Point): void {
    // Remove any existing ping with the same id (re-ping)
    this.removePing(id);

    const g = new Graphics();
    this.addChild(g);

    const ping: ActivePing = {
      id,
      x: position.x,
      y: position.y,
      startMs: performance.now(),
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

    // Ease: ring expands quickly then slows
    const outerT = Math.sqrt(t); // easeOut
    const innerT = Math.sqrt(Math.max(0, t - 0.1) / 0.9); // slightly delayed

    const outerR = PING_OUTER_MAX_RADIUS * outerT;
    const innerR = PING_INNER_MAX_RADIUS * innerT;

    // Overall fade: 1 → 0 in the last 40% of the duration
    const alpha = t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4;

    const cx = ping.x;
    const cy = ping.y;

    // Outer expanding ring
    if (outerR > 1) {
      g.circle(cx, cy, outerR);
      g.stroke({ width: 2.5, color: PING_COLOR, alpha: alpha * 0.7 });
    }

    // Inner expanding ring
    if (innerR > 1) {
      g.circle(cx, cy, innerR);
      g.stroke({ width: 2, color: PING_COLOR, alpha: alpha * 0.85 });
    }

    // Static center dot (bright, fades with everything)
    g.circle(cx, cy, PING_CENTER_RADIUS);
    g.fill({ color: PING_COLOR, alpha: alpha * 0.95 });

    // Cross-hair lines
    const ch = 8;
    g.moveTo(cx - ch, cy);
    g.lineTo(cx + ch, cy);
    g.moveTo(cx, cy - ch);
    g.lineTo(cx, cy + ch);
    g.stroke({ width: 1.5, color: PING_COLOR, alpha: alpha * 0.7 });
  }
}
