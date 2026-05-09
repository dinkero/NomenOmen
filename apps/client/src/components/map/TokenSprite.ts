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
//   • Condition arcs: colored arc segments around the border for active conditions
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
import { getActiveConditionObjects, type DndCondition } from '../session/dndConditions';
import type { TokenAura } from '@nomenomen/shared';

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
/** Frequency of condition arc rotation (full rotation in ms). */
const CONDITION_ROTATE_PERIOD_MS = 8000;

export class TokenSprite extends Container {
  _token: CanvasToken;
  private _cellPx: number;
  private _gridOffsetX: number;
  private _gridOffsetY: number;

  // ── Graphics layers ──────────────────────────────────────────────────────
  /** Aura rings — rendered BELOW the token circle */
  private _auras: Graphics;
  /** Coloured circle fill + border ring — bottom layer */
  private _bg: Graphics;
  /** Condition arc segments — rendered just outside the token ring */
  private _conditionArcs: Graphics;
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
  /** Current rotation phase for condition arcs (radians). Driven by ticker. */
  private _conditionPhase = 0;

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
    this._auras = new Graphics();
    this._bg = new Graphics();
    this._conditionArcs = new Graphics();
    this._ring = new Graphics();
    this._hpBar = new Graphics();
    this._label = new Text({ text: '', style: this._makeLabelStyle() });
    this._label.anchor.set(0.5, 0);

    this.addChild(this._auras);  // auras go BELOW the token sprite
    this.addChild(this._bg);
    this.addChild(this._conditionArcs);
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

  /**
   * Fast-path HP bar update — only redraws the HP bar graphic.
   * Avoids the full _render() cycle for minimal latency.
   */
  setHp(hp: TokenHpBar | undefined) {
    this._token = { ...this._token, hp };
    const wPx = (this._token.width ?? 1) * this._cellPx;
    this._renderHpBar(hp, wPx);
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

      // ── Condition arc phase advance ────────────────────────────────────
      // Advance the angular offset used when drawing arc start angles.
      // We re-draw the arcs every frame only when there are active conditions
      // (cheap — just a few arc calls). This avoids rotating the Graphics
      // object (which would orbit it around the wrong origin).
      const activeConditions = getActiveConditionObjects(
        (this._token.conditions as string[]) ?? [],
      );
      if (activeConditions.length > 0) {
        const rotPhase = (elapsed % CONDITION_ROTATE_PERIOD_MS) / CONDITION_ROTATE_PERIOD_MS;
        this._conditionPhase = rotPhase * Math.PI * 2;
        // Re-draw arcs with updated phase
        const wPx2 = (this._token.width ?? 1) * this._cellPx;
        const hPx2 = (this._token.height ?? 1) * this._cellPx;
        const r2 = Math.min(wPx2, hPx2) * 0.46;
        this._renderConditionArcs(wPx2 / 2, hPx2 / 2, r2);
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
    // Circle radius: slightly smaller than half the cell
    const r = Math.min(wPx, hPx) * 0.46;
    const cx = wPx / 2;
    const cy = hPx / 2;

    // Resolve token colour (hex number)
    const tokenColorStr = (this._token as { color?: string }).color;
    const color = tokenColorStr
      ? (parseInt(tokenColorStr.replace('#', ''), 16) as number)
      : (TOKEN_COLORS[tokenType] ?? 0x888888);

    // ── Aura rings (rendered BELOW the token sprite) ──────────────────────
    this._renderAuras(cx, cy);

    // ── Background circle ─────────────────────────────────────────────────
    this._bg.clear();

    // Outer soft glow halo
    this._bg.setFillStyle({ color, alpha: 0.06 });
    this._bg.circle(cx, cy, r + 6);
    this._bg.fill();

    // Token color fill at 20% opacity
    this._bg.setFillStyle({ color: 0x000000, alpha: 0.3 });
    this._bg.setStrokeStyle({ width: 3, color, alpha: 1 });
    this._bg.circle(cx, cy, r);
    this._bg.fill();
    this._bg.stroke();

    // ── Condition arc segments ─────────────────────────────────────────────
    this._renderConditionArcs(cx, cy, r);

    // ── Selection ring ────────────────────────────────────────────────────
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

  /**
   * Render arc segments around the outer ring for each active condition.
   * Each condition gets an equal arc slice, colored with its condition color.
   * A small gap separates each arc for clarity.
   */
  private _renderConditionArcs(cx: number, cy: number, r: number) {
    this._conditionArcs.clear();
    // No .rotation applied here — we bake the phase into the arc start angles

    const conditions = getActiveConditionObjects((this._token.conditions as string[]) ?? []);
    if (conditions.length === 0) return;

    const arcRadius = r + 8; // distance from center to arc midpoint
    const arcWidth = 5; // stroke width of each arc
    const gapAngle = conditions.length > 1 ? 0.15 : 0; // radians gap between arcs
    const totalAngle = Math.PI * 2;
    const arcAngle = (totalAngle - gapAngle * conditions.length) / conditions.length;

    conditions.forEach((cond, i) => {
      const startAngle = i * (arcAngle + gapAngle) - Math.PI / 2 + this._conditionPhase;
      const endAngle = startAngle + arcAngle;

      // Outer glow arc (wider, lower alpha)
      this._conditionArcs.setStrokeStyle({
        width: arcWidth + 4,
        color: cond.pixiColor,
        alpha: 0.25,
      });
      this._conditionArcs.arc(cx, cy, arcRadius, startAngle, endAngle);
      this._conditionArcs.stroke();

      // Sharp inner arc
      this._conditionArcs.setStrokeStyle({
        width: arcWidth,
        color: cond.pixiColor,
        alpha: 0.95,
      });
      this._conditionArcs.arc(cx, cy, arcRadius, startAngle, endAngle);
      this._conditionArcs.stroke();
    });

    // For a single high-severity condition: add a small colored dot indicator
    // that blinks to draw attention
    const firstCond = conditions[0];
    if (conditions.length === 1 && firstCond && firstCond.severity === 3) {
      const dotAngle = -Math.PI / 2 + this._conditionPhase; // rotates with arcs
      const dotX = cx + Math.cos(dotAngle) * arcRadius;
      const dotY = cy + Math.sin(dotAngle) * arcRadius;
      this._conditionArcs.setFillStyle({ color: firstCond.pixiColor, alpha: 1 });
      this._conditionArcs.circle(dotX, dotY, 4);
      this._conditionArcs.fill();
    }
  }

  /**
   * Render aura rings below the token circle.
   * Each aura is drawn centered on the token at the given radius.
   * `cellPx` is needed to convert radiusFt → pixels: (radiusFt / 5) * cellPx
   */
  private _renderAuras(cx: number, cy: number) {
    this._auras.clear();
    const auras = (this._token as { auras?: TokenAura[] }).auras;
    if (!auras || auras.length === 0) return;

    for (const aura of auras) {
      // Convert feet to pixels: D&D standard is 5ft = 1 cell
      const radiusPx = (aura.radiusFt / 5) * this._cellPx;
      if (radiusPx < 1) continue;

      // Parse color
      const colorNum = parseInt((aura.color ?? '#3b82f6').replace('#', ''), 16);
      const alpha = Math.max(0.05, Math.min(1, aura.opacity));

      // Filled circle (low opacity)
      this._auras.setFillStyle({ color: colorNum, alpha: alpha * 0.3 });
      this._auras.circle(cx, cy, radiusPx);
      this._auras.fill();

      // Stroke ring
      this._auras.setStrokeStyle({ width: 2, color: colorNum, alpha: Math.min(1, alpha + 0.2) });
      this._auras.circle(cx, cy, radiusPx);
      this._auras.stroke();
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

      // Keep condition arcs, ring and label on top
      this.removeChild(this._conditionArcs);
      this.removeChild(this._ring);
      this.removeChild(this._label);
      this.addChild(this._conditionArcs);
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
