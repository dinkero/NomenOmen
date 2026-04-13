// ---------------------------------------------------------------------------
// TokenSprite — PixiJS display object for a single map token
//
// Visual design matches the Token Bar panel circles exactly:
//   • Filled circle:  tokenColor at 15% opacity (matches `${color}1a` CSS)
//   • Border ring:    tokenColor at full opacity, 3px wide (matches `border-2`)
//   • Icon sprite:    high-res SVG clipped to the circle
//   • Label:         white bold text with drop-shadow below the circle
//   • HP bar:        thin coloured bar above the circle
//   • Selection ring: pulsing yellow ring (replaces static CSS outline)
//
// Animations (PixiJS ticker):
//   • Entry pop       — scale from 0 → 1 with elastic overshoot (mount)
//   • Selection pulse — ring opacity oscillates while token is selected
//   • Idle glow       — subtle scale breathing (0.98 ↔ 1.02) always active
// ---------------------------------------------------------------------------

import {
  Container,
  Graphics,
  Text,
  TextStyle,
  Sprite,
  Assets,
  Ticker,
  type FederatedPointerEvent,
} from 'pixi.js';
import type { CanvasToken, TokenHpBar } from './types';

/** Emitted when the user starts dragging this token. */
export type DragStartCb = (tokenId: string, startX: number, startY: number) => void;
/** Emitted on each pointer-move during drag with the new world-space position. */
export type DragMoveCb = (tokenId: string, worldX: number, worldY: number) => void;
/** Emitted when the user releases the token with the final world-space position. */
export type DragEndCb = (tokenId: string, finalX: number, finalY: number) => void;
/** Emitted when the token is clicked (no drag). */
export type TokenClickCb = (tokenId: string) => void;

/** Token colour palette based on type — matches TOKEN_COLORS in the panel */
const TOKEN_COLORS: Record<string, number> = {
  character: 0x5b8dd9,
  npc: 0xe07b3a,
  object: 0x888888,
};

export type GetWorldTransformFn = () => { x: number; y: number; scaleX: number };
export type GetCanvasElFn = () => HTMLCanvasElement | null;

export interface TokenSpriteOptions {
  token: CanvasToken;
  cellPx: number;
  gridOffsetX?: number;
  gridOffsetY?: number;
  draggable?: boolean;
  onDragStart?: DragStartCb;
  onDragMove?: DragMoveCb;
  onDragEnd?: DragEndCb;
  onClick?: TokenClickCb;
  getWorldTransform: GetWorldTransformFn;
  getCanvasEl: GetCanvasElFn;
}

// ── Animation constants ────────────────────────────────────────────────────

/** Duration (ms) of the entry pop animation. */
const ENTRY_DURATION_MS = 320;
/** Frequency of the idle breathing cycle (full period in ms). */
const BREATH_PERIOD_MS = 3000;
/** Scale amplitude for the idle breathing. */
const BREATH_AMPLITUDE = 0.025;
/** Frequency of the selection ring pulse (full period in ms). */
const PULSE_PERIOD_MS = 1200;

export class TokenSprite extends Container {
  _token: CanvasToken;
  private _cellPx: number;
  private _gridOffsetX: number;
  private _gridOffsetY: number;

  // ── Graphics layers ──────────────────────────────────────────────────────
  /** Coloured circle fill + border ring — bottom layer */
  private _bg: Graphics;
  /** Selection / hover ring — top layer */
  private _ring: Graphics;
  /** Token name label */
  private _label: Text;
  /** HP bar graphics */
  private _hpBar: Graphics;
  /** Loaded image sprite (icon or portrait) */
  private _imageSprite: Sprite | null = null;
  /** Circle clip mask for image sprite */
  private _imageMask: Graphics | null = null;

  // ── Drag state ───────────────────────────────────────────────────────────
  private _isDraggable = false;
  private _dragging = false;
  private _dragOffsetX = 0;
  private _dragOffsetY = 0;
  private _pointerDownWorldX = 0;
  private _pointerDownWorldY = 0;
  private _activePointerId: number | null = null;

  private _onDragStart?: DragStartCb;
  private _onDragMove?: DragMoveCb;
  private _onDragEnd?: DragEndCb;
  private _onClick?: TokenClickCb;
  private _getWorldTransform: GetWorldTransformFn;
  private _getCanvasEl: GetCanvasElFn;

  // ── Animation state ──────────────────────────────────────────────────────
  /** Wall-clock time (ms) when this sprite was first mounted (for entry anim). */
  private _birthTime = 0;
  /** Whether the entry animation has finished. */
  private _entryDone = false;
  /** Ticker bound method — removed on destroy. */
  private _tickerCb: ((ticker: Ticker) => void) | null = null;
  /** Cached base scale applied after entry (always 1.0 between drags). */
  private _baseScale = 1.0;

  // ── Image caching ────────────────────────────────────────────────────────
  private _loadedImageUrl: string | null = null;

  constructor(opts: TokenSpriteOptions) {
    super();

    this._token = opts.token;
    this._cellPx = opts.cellPx;
    this._gridOffsetX = opts.gridOffsetX ?? 0;
    this._gridOffsetY = opts.gridOffsetY ?? 0;
    this._onDragStart = opts.onDragStart;
    this._onDragMove = opts.onDragMove;
    this._onDragEnd = opts.onDragEnd;
    this._onClick = opts.onClick;
    this._getWorldTransform = opts.getWorldTransform;
    this._getCanvasEl = opts.getCanvasEl;

    // ── Layer order (bottom → top) ─────────────────────────────────────────
    this._bg = new Graphics();
    this._ring = new Graphics();
    this._hpBar = new Graphics();
    this._label = new Text({ text: '', style: this._makeLabelStyle() });
    this._label.anchor.set(0.5, 0);

    this.addChild(this._bg);
    this.addChild(this._ring);
    this.addChild(this._hpBar);
    this.addChild(this._label);

    // Initial render
    this._render();

    // Position in world space
    this.x = opts.token.x * this._cellPx + this._gridOffsetX;
    this.y = opts.token.y * this._cellPx + this._gridOffsetY;
    this.zIndex = opts.token.zIndex;

    // Pivot at cell centre for scale animations
    const wPx = (opts.token.width ?? 1) * this._cellPx;
    const hPx = (opts.token.height ?? 1) * this._cellPx;
    this.pivot.set(wPx / 2, hPx / 2);
    this.x += wPx / 2;
    this.y += hPx / 2;

    // Start animations
    this._startAnimations();

    if (opts.draggable) {
      this._setupDrag();
      this._isDraggable = true;
    }
  }

  // ── Public API ────────────────────────────────────────────────────────────

  update(token: CanvasToken, cellPx?: number, gridOffsetX?: number, gridOffsetY?: number) {
    const prevWidth = (this._token.width ?? 1) * this._cellPx;
    const prevHeight = (this._token.height ?? 1) * this._cellPx;

    this._token = token;
    if (cellPx !== undefined) this._cellPx = cellPx;
    if (gridOffsetX !== undefined) this._gridOffsetX = gridOffsetX;
    if (gridOffsetY !== undefined) this._gridOffsetY = gridOffsetY;

    this._render();

    const wPx = (token.width ?? 1) * this._cellPx;
    const hPx = (token.height ?? 1) * this._cellPx;

    // Re-centre pivot if size changed
    if (wPx !== prevWidth || hPx !== prevHeight) {
      this.pivot.set(wPx / 2, hPx / 2);
    }

    // Snap to grid position (pivot-aware)
    this.x = token.x * this._cellPx + this._gridOffsetX + wPx / 2;
    this.y = token.y * this._cellPx + this._gridOffsetY + hPx / 2;
    this.zIndex = token.zIndex;
  }

  updateAppearance(
    token: CanvasToken,
    cellPx?: number,
    gridOffsetX?: number,
    gridOffsetY?: number,
  ) {
    this._token = token;
    if (cellPx !== undefined) this._cellPx = cellPx;
    if (gridOffsetX !== undefined) this._gridOffsetX = gridOffsetX;
    if (gridOffsetY !== undefined) this._gridOffsetY = gridOffsetY;
    this._render();
    this.zIndex = token.zIndex;
  }

  /** Move the sprite to a raw world-pixel position (pivot-aware). */
  moveTo(worldX: number, worldY: number) {
    const wPx = (this._token.width ?? 1) * this._cellPx;
    const hPx = (this._token.height ?? 1) * this._cellPx;
    this.x = worldX + wPx / 2;
    this.y = worldY + hPx / 2;
  }

  setDraggable(draggable: boolean) {
    if (draggable && !this._isDraggable) {
      this._setupDrag();
      this._isDraggable = true;
    } else if (!draggable && this._isDraggable) {
      this._teardownDrag();
      this._isDraggable = false;
    }
  }

  override destroy() {
    this._stopAnimations();
    this._teardownDrag();
    super.destroy({ children: true });
  }

  // ── Animations ────────────────────────────────────────────────────────────

  private _startAnimations() {
    this._birthTime = performance.now();
    this.scale.set(0.01); // start collapsed for entry pop

    const cb = (ticker: Ticker) => {
      const now = performance.now();
      const elapsed = now - this._birthTime;

      // ── Entry pop ───────────────────────────────────────────────────────
      if (!this._entryDone) {
        const t = Math.min(elapsed / ENTRY_DURATION_MS, 1);
        // Elastic ease-out: overshoot then settle
        const eased = _elasticOut(t);
        this._baseScale = eased;
        this.scale.set(eased);
        if (t >= 1) {
          this._entryDone = true;
          this._baseScale = 1.0;
          this.scale.set(1.0);
        }
        return;
      }

      // ── Idle breathing glow ─────────────────────────────────────────────
      const breathPhase = (elapsed % BREATH_PERIOD_MS) / BREATH_PERIOD_MS;
      const breath = 1.0 + Math.sin(breathPhase * Math.PI * 2) * BREATH_AMPLITUDE;
      this._baseScale = breath;

      // ── Selection pulse ─────────────────────────────────────────────────
      // The ring alpha is driven here so it pulses independently of the draw call.
      if (this._token.selected) {
        const pulsePhase = (elapsed % PULSE_PERIOD_MS) / PULSE_PERIOD_MS;
        const alpha = 0.55 + Math.sin(pulsePhase * Math.PI * 2) * 0.45;
        this._ring.alpha = Math.max(0, alpha);
      } else {
        this._ring.alpha = 1;
      }

      this.scale.set(this._baseScale);
    };

    this._tickerCb = cb;
    Ticker.shared.add(cb);
  }

  private _stopAnimations() {
    if (this._tickerCb) {
      Ticker.shared.remove(this._tickerCb);
      this._tickerCb = null;
    }
  }

  // ── Rendering ─────────────────────────────────────────────────────────────

  private _makeLabelStyle(): TextStyle {
    return new TextStyle({
      fontFamily: 'Inter, sans-serif',
      fontSize: Math.max(11, this._cellPx * 0.18),
      fill: 0xffffff,
      fontWeight: 'bold',
      dropShadow: {
        color: 0x000000,
        blur: 3,
        distance: 1,
        alpha: 0.9,
      },
    });
  }

  private _render() {
    const { tokenType, width: wCells, height: hCells, label, hp, selected, imageUrl } = this._token;
    const wPx = (wCells ?? 1) * this._cellPx;
    const hPx = (hCells ?? 1) * this._cellPx;
    // Circle radius: slightly smaller than half the cell, matching the panel's
    // `h-[52px] w-[52px] rounded-full border-2` which leaves a little padding.
    const r = Math.min(wPx, hPx) * 0.46;
    const cx = wPx / 2;
    const cy = hPx / 2;

    // Resolve token colour (hex number)
    const tokenColorStr = (this._token as { color?: string }).color;
    const color = tokenColorStr
      ? (parseInt(tokenColorStr.replace('#', ''), 16) as number)
      : (TOKEN_COLORS[tokenType] ?? 0x888888);

    // ── Background circle ─────────────────────────────────────────────────
    // Fill: near-black (app bg colour) — same for every token type
    // Stroke: tokenColor at full opacity — the coloured ring is the identity
    // Outer halo: tokenColor at very low alpha for a subtle glow aura
    this._bg.clear();

    // Outer soft glow halo (barely visible, just enough to bleed colour)
    this._bg.setFillStyle({ color, alpha: 0.06 });
    this._bg.circle(cx, cy, r + 6);
    this._bg.fill();

    // Token color fill at 20% opacity — same hue as the border, darkened 80%
    this._bg.setFillStyle({ color: 0x000000, alpha: 0.3 });
    this._bg.setStrokeStyle({ width: 3, color, alpha: 1 });
    this._bg.circle(cx, cy, r);
    this._bg.fill();
    this._bg.stroke();

    // ── Selection ring ────────────────────────────────────────────────────
    // Two rings for depth, pulsed by the ticker
    this._ring.clear();
    if (selected) {
      // Outer glow ring
      this._ring.setStrokeStyle({ width: 5, color: 0xffff55, alpha: 0.25 });
      this._ring.circle(cx, cy, r + 10);
      this._ring.stroke();
      // Inner sharp ring
      this._ring.setStrokeStyle({ width: 2.5, color: 0xffff00, alpha: 0.95 });
      this._ring.circle(cx, cy, r + 4);
      this._ring.stroke();
    }

    // ── Label below the circle ────────────────────────────────────────────
    this._label.style = this._makeLabelStyle();
    this._label.text = label.length > 14 ? label.substring(0, 13) + '…' : label;
    this._label.x = cx;
    this._label.y = cy + r + 6;

    // ── HP bar (above the circle) ─────────────────────────────────────────
    this._renderHpBar(hp, wPx);

    // ── Image sprite ──────────────────────────────────────────────────────
    if (imageUrl) {
      this._loadImage(imageUrl, cx, cy, r);
    } else if (this._imageSprite) {
      this.removeChild(this._imageSprite);
      this._imageSprite.destroy();
      this._imageSprite = null;
      if (this._imageMask) {
        this.removeChild(this._imageMask);
        this._imageMask.destroy();
        this._imageMask = null;
      }
      this._loadedImageUrl = null;
    }
  }

  private _renderHpBar(hp: TokenHpBar | undefined, wPx: number) {
    this._hpBar.clear();
    if (!hp || hp.max <= 0) return;

    const barH = Math.max(5, this._cellPx * 0.06);
    // Place bar above the circle top
    const r = Math.min(wPx, (this._token.height ?? 1) * this._cellPx) * 0.46;
    const cx = wPx / 2;
    const cy = ((this._token.height ?? 1) * this._cellPx) / 2;
    const barY = cy - r - barH - 4;
    const barW = wPx * 0.85;
    const barX = cx - barW / 2;
    const pct = Math.max(0, Math.min(1, hp.current / hp.max));
    // Gradient: red (0%) → yellow (50%) → green (100%)
    const barColor = _hpGradientHex(pct);

    // Track
    this._hpBar.setFillStyle({ color: 0x111111, alpha: 0.75 });
    this._hpBar.roundRect(barX, barY, barW, barH, barH / 2);
    this._hpBar.fill();

    // Fill
    if (pct > 0) {
      this._hpBar.setFillStyle({ color: barColor, alpha: 1 });
      this._hpBar.roundRect(barX, barY, barW * pct, barH, barH / 2);
      this._hpBar.fill();
    }
  }

  private async _loadImage(url: string, cx: number, cy: number, r: number) {
    if (this._imageSprite && this._loadedImageUrl === url) {
      this._resizeImageSprite(cx, cy, r);
      return;
    }

    try {
      const texture = await Assets.load(url);

      // Clean up old image/mask
      if (this._imageSprite) {
        this.removeChild(this._imageSprite);
        this._imageSprite.destroy();
        this._imageSprite = null;
      }
      if (this._imageMask) {
        this.removeChild(this._imageMask);
        this._imageMask.destroy();
        this._imageMask = null;
      }

      // The icon sprite fills 70% of the circle diameter (matching the panel
      // where icons are sized to ~26px inside a 52px circle → 50%).
      // Portraits fill the full diameter.
      const isPortrait = !url.startsWith('data:image/svg+xml');
      const spriteSize = isPortrait ? r * 2 : r * 1.45;

      const sprite = new Sprite(texture);
      sprite.width = spriteSize;
      sprite.height = spriteSize;
      sprite.anchor.set(0.5);
      sprite.x = cx;
      sprite.y = cy;

      // Clip to a circle
      const mask = new Graphics();
      mask.setFillStyle({ color: 0xffffff });
      mask.circle(cx, cy, r - 1); // 1px inset so we don't clip the border stroke
      mask.fill();

      this.addChild(mask);
      sprite.mask = mask;

      this._imageMask = mask;
      this._imageSprite = sprite;
      this._loadedImageUrl = url;
      this.addChild(sprite);

      // Keep ring and label on top
      this.removeChild(this._ring);
      this.removeChild(this._label);
      this.addChild(this._ring);
      this.addChild(this._label);
    } catch {
      // silently fall back to coloured circle with no icon
    }
  }

  private _resizeImageSprite(cx: number, cy: number, r: number) {
    if (!this._imageSprite || !this._imageMask) return;
    const isPortrait = !this._loadedImageUrl?.startsWith('data:image/svg+xml');
    const spriteSize = isPortrait ? r * 2 : r * 1.45;
    this._imageSprite.width = spriteSize;
    this._imageSprite.height = spriteSize;
    this._imageSprite.x = cx;
    this._imageSprite.y = cy;
    this._imageMask.clear();
    this._imageMask.setFillStyle({ color: 0xffffff });
    this._imageMask.circle(cx, cy, r - 1);
    this._imageMask.fill();
  }

  // ── Drag interaction ──────────────────────────────────────────────────────

  private _setupDrag() {
    this.eventMode = 'static';
    this.cursor = 'grab';
    this.on('pointerdown', this._handlePointerDown, this);
  }

  private _teardownDrag() {
    this.off('pointerdown', this._handlePointerDown, this);
    this._removeWindowListeners();
    this.eventMode = 'auto';
    this.cursor = 'default';
    this._dragging = false;
    this._activePointerId = null;
  }

  private _removeWindowListeners() {
    window.removeEventListener('pointermove', this._handlePointerMove);
    window.removeEventListener('pointerup', this._handlePointerUp);
    window.removeEventListener('pointercancel', this._handlePointerCancel);
  }

  private _screenToWorld(clientX: number, clientY: number): { x: number; y: number } {
    const canvasEl = this._getCanvasEl();
    const rect = canvasEl?.getBoundingClientRect() ?? { left: 0, top: 0 };
    const { x: wX, y: wY, scaleX } = this._getWorldTransform();
    const scale = scaleX || 1;
    return {
      x: (clientX - rect.left - wX) / scale,
      y: (clientY - rect.top - wY) / scale,
    };
  }

  private _handlePointerDown = (e: FederatedPointerEvent) => {
    e.stopPropagation();
    if (e.button !== 0) return;
    if (this._activePointerId !== null) return;

    this._dragging = false;
    this._activePointerId = e.pointerId;

    const world = this._screenToWorld(e.clientX, e.clientY);
    this._pointerDownWorldX = world.x;
    this._pointerDownWorldY = world.y;
    // Offset relative to the sprite's top-left corner (not pivot).
    // this.x/y points at the pivot (centre), so adjust for pivot.
    const wPx = (this._token.width ?? 1) * this._cellPx;
    const hPx = (this._token.height ?? 1) * this._cellPx;
    const topLeftX = this.x - wPx / 2;
    const topLeftY = this.y - hPx / 2;
    this._dragOffsetX = world.x - topLeftX;
    this._dragOffsetY = world.y - topLeftY;

    window.addEventListener('pointermove', this._handlePointerMove);
    window.addEventListener('pointerup', this._handlePointerUp);
    window.addEventListener('pointercancel', this._handlePointerCancel);
  };

  private _handlePointerMove = (e: PointerEvent) => {
    if (this._activePointerId !== null && e.pointerId !== this._activePointerId) return;

    const world = this._screenToWorld(e.clientX, e.clientY);

    if (!this._dragging) {
      const dx = world.x - this._pointerDownWorldX;
      const dy = world.y - this._pointerDownWorldY;
      if (Math.hypot(dx, dy) > 4) {
        this._dragging = true;
        this.cursor = 'grabbing';
        const wPx = (this._token.width ?? 1) * this._cellPx;
        const hPx = (this._token.height ?? 1) * this._cellPx;
        this._onDragStart?.(this._token.id, this.x - wPx / 2, this.y - hPx / 2);
      }
    }

    if (this._dragging) {
      const newX = world.x - this._dragOffsetX;
      const newY = world.y - this._dragOffsetY;
      this._onDragMove?.(this._token.id, newX, newY);
    }
  };

  private _handlePointerUp = (e: PointerEvent) => {
    if (this._activePointerId !== null && e.pointerId !== this._activePointerId) return;

    this._removeWindowListeners();
    this._activePointerId = null;

    if (this._dragging) {
      this._dragging = false;
      this.cursor = 'grab';
      const world = this._screenToWorld(e.clientX, e.clientY);
      this._onDragEnd?.(this._token.id, world.x - this._dragOffsetX, world.y - this._dragOffsetY);
    } else {
      this._onClick?.(this._token.id);
    }
  };

  private _handlePointerCancel = (e: PointerEvent) => {
    if (this._activePointerId !== null && e.pointerId !== this._activePointerId) return;
    this._removeWindowListeners();
    this._activePointerId = null;
    if (this._dragging) {
      this._dragging = false;
      this.cursor = 'grab';
      const wPx = (this._token.width ?? 1) * this._cellPx;
      const hPx = (this._token.height ?? 1) * this._cellPx;
      this._onDragEnd?.(this._token.id, this.x - wPx / 2, this.y - hPx / 2);
    }
  };
}

// ── Easing functions ────────────────────────────────────────────────────────

/**
 * Elastic ease-out — produces a spring-like overshoot effect.
 * t ∈ [0, 1] → output ∈ [0, ~1.1] settling at 1.
 */
function _elasticOut(t: number): number {
  if (t === 0 || t === 1) return t;
  const p = 0.35; // period
  const s = p / 4;
  return Math.pow(2, -10 * t) * Math.sin(((t - s) * (2 * Math.PI)) / p) + 1;
}

/**
 * HP gradient: interpolates from red (0%) → yellow (50%) → green (100%).
 * Returns a PixiJS-compatible hex number (0xRRGGBB).
 */
function _hpGradientHex(pct: number): number {
  const t = Math.max(0, Math.min(1, pct));
  let r: number, g: number;
  if (t < 0.5) {
    // red → yellow
    r = 220;
    g = Math.round(t * 2 * 180);
  } else {
    // yellow → green
    r = Math.round((1 - (t - 0.5) * 2) * 220);
    g = 180;
  }
  const b = 40;
  return (r << 16) | (g << 8) | b;
}
