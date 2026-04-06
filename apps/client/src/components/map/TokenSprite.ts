// ---------------------------------------------------------------------------
// TokenSprite — PixiJS display object for a single map token
// Renders: coloured circle / image, label text, HP bar, selection ring
// ---------------------------------------------------------------------------

import {
  Container,
  Graphics,
  Text,
  TextStyle,
  Sprite,
  Assets,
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

/** Token colour palette based on type */
const TOKEN_COLORS: Record<string, number> = {
  character: 0x5b8dd9,
  npc: 0xe07b3a,
  object: 0x888888,
};

/**
 * Returns the current world-container transform so TokenSprite can map
 * raw screen coordinates to world (map) coordinates during drag.
 *
 * worldContainer is the PixiJS Container that has pan/zoom applied — i.e.
 * the parent of all map layers (grid, tokens, background).  TokenLayer is a
 * direct child of worldContainer, so worldContainer ≡ this.parent.parent
 * at runtime.  We accept it as a callback to avoid storing a stale reference
 * across map reinitialisation.
 */
export type GetWorldTransformFn = () => { x: number; y: number; scaleX: number };

/** Returns the canvas DOM element so we can call getBoundingClientRect(). */
export type GetCanvasElFn = () => HTMLCanvasElement | null;

export interface TokenSpriteOptions {
  token: CanvasToken;
  cellPx: number;
  /** Horizontal grid origin offset in pixels (default 0). */
  gridOffsetX?: number;
  /** Vertical grid origin offset in pixels (default 0). */
  gridOffsetY?: number;
  draggable?: boolean;
  onDragStart?: DragStartCb;
  onDragMove?: DragMoveCb;
  onDragEnd?: DragEndCb;
  onClick?: TokenClickCb;
  /**
   * Callback that returns the current world-container transform (pan + zoom).
   * Required for correct drag coordinate conversion.
   */
  getWorldTransform: GetWorldTransformFn;
  /** Callback that returns the canvas DOM element for bounding-rect lookup. */
  getCanvasEl: GetCanvasElFn;
}

export class TokenSprite extends Container {
  _token: CanvasToken;
  private _cellPx: number;
  private _gridOffsetX: number;
  private _gridOffsetY: number;
  private _bg: Graphics;
  private _ring: Graphics;
  private _label: Text;
  private _hpBar: Graphics;
  private _imageSprite: Sprite | null = null;
  private _isDraggable = false;

  // drag state
  private _dragging = false;
  private _dragOffsetX = 0;
  private _dragOffsetY = 0;
  private _pointerDownWorldX = 0;
  private _pointerDownWorldY = 0;
  /** Pointer ID captured at pointerdown — used to filter spurious events. */
  private _activePointerId: number | null = null;

  private _onDragStart?: DragStartCb;
  private _onDragMove?: DragMoveCb;
  private _onDragEnd?: DragEndCb;
  private _onClick?: TokenClickCb;

  private _getWorldTransform: GetWorldTransformFn;
  private _getCanvasEl: GetCanvasElFn;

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

    // Background circle / shape
    this._bg = new Graphics();
    this.addChild(this._bg);

    // Selection ring
    this._ring = new Graphics();
    this.addChild(this._ring);

    // Label
    const labelStyle = new TextStyle({
      fontFamily: 'sans-serif',
      fontSize: Math.max(10, this._cellPx * 0.18),
      fill: 0xffffff,
      fontWeight: 'bold',
      dropShadow: {
        color: 0x000000,
        blur: 2,
        distance: 1,
        alpha: 0.8,
      },
    });
    this._label = new Text({ text: '', style: labelStyle });
    this._label.anchor.set(0.5, 1);
    this.addChild(this._label);

    // HP bar (drawn on-demand)
    this._hpBar = new Graphics();
    this.addChild(this._hpBar);

    this._render();

    if (opts.draggable) {
      this._setupDrag();
      this._isDraggable = true;
    }

    // Position in world (offset-aware: grid cell → world pixel)
    this.x = opts.token.x * this._cellPx + this._gridOffsetX;
    this.y = opts.token.y * this._cellPx + this._gridOffsetY;
    this.zIndex = opts.token.zIndex;
  }

  // ── Public API ────────────────────────────────────────────────────────────

  /**
   * Update token data, re-render visuals, AND reposition the sprite.
   * Call this whenever the token data changes and no drag is in progress.
   */
  update(token: CanvasToken, cellPx?: number, gridOffsetX?: number, gridOffsetY?: number) {
    this._token = token;
    if (cellPx !== undefined) this._cellPx = cellPx;
    if (gridOffsetX !== undefined) this._gridOffsetX = gridOffsetX;
    if (gridOffsetY !== undefined) this._gridOffsetY = gridOffsetY;
    this._render();
    this.x = token.x * this._cellPx + this._gridOffsetX;
    this.y = token.y * this._cellPx + this._gridOffsetY;
    this.zIndex = token.zIndex;
  }

  /**
   * Update token data and re-render visuals WITHOUT repositioning the sprite.
   *
   * Called by TokenLayer.sync() when the token is currently being dragged.
   * Updating the position during a drag would snap the sprite back to its
   * last-persisted grid position, interrupting the drag gesture visually.
   * Only visual properties (label, hp bar, selection ring) are refreshed.
   */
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
    // Re-render graphics (ring, label, hp bar) but do NOT change this.x / this.y
    this._render();
    // zIndex can safely be updated
    this.zIndex = token.zIndex;
  }

  /** Move the sprite to a raw world-pixel position (used during drag preview). */
  moveTo(worldX: number, worldY: number) {
    this.x = worldX;
    this.y = worldY;
  }

  /** Dynamically enable or disable dragging for this sprite. */
  setDraggable(draggable: boolean) {
    if (draggable && !this._isDraggable) {
      this._setupDrag();
      this._isDraggable = true;
    } else if (!draggable && this._isDraggable) {
      this._teardownDrag();
      this._isDraggable = false;
    }
  }

  // ── Rendering ─────────────────────────────────────────────────────────────

  private _render() {
    const { tokenType, width: wCells, height: hCells, label, hp, selected, imageUrl } = this._token;
    const w = (wCells ?? 1) * this._cellPx;
    const h = (hCells ?? 1) * this._cellPx;
    const r = Math.min(w, h) * 0.48;
    const cx = w / 2;
    const cy = h / 2;
    // Use per-token color if stored, otherwise fall back to type palette
    const tokenColor = (this._token as { color?: string }).color;
    const color = tokenColor
      ? (parseInt(tokenColor.replace('#', ''), 16) as number)
      : (TOKEN_COLORS[tokenType] ?? 0x888888);

    // ── Background ──────────────────────────────────────────────────────────
    // Always draw the solid fill so every client sees the background colour
    // regardless of whether the image has finished loading.
    this._bg.clear();
    this._bg.setFillStyle({ color, alpha: 0.9 });
    this._bg.setStrokeStyle({ width: 2, color, alpha: 1 });
    this._bg.circle(cx, cy, r);
    this._bg.fill();
    this._bg.stroke();

    // ── Selection ring ───────────────────────────────────────────────────────
    this._ring.clear();
    if (selected) {
      this._ring.setStrokeStyle({ width: 3, color: 0xffff00, alpha: 1 });
      this._ring.circle(cx, cy, r + 3);
      this._ring.stroke();
    }

    // ── Label ────────────────────────────────────────────────────────────────
    this._label.text = label.length > 14 ? label.substring(0, 13) + '…' : label;
    this._label.x = cx;
    this._label.y = h + 2;

    // ── HP bar ───────────────────────────────────────────────────────────────
    this._renderHpBar(hp, w, h);

    // ── Image sprite ─────────────────────────────────────────────────────────
    if (imageUrl) {
      this._loadImage(imageUrl, cx, cy, r);
    } else if (!imageUrl && this._imageSprite) {
      this.removeChild(this._imageSprite);
      this._imageSprite.destroy();
      this._imageSprite = null;
    }
  }

  private _renderHpBar(hp: TokenHpBar | undefined, w: number, _h: number) {
    this._hpBar.clear();
    if (!hp || hp.max <= 0) return;

    const barH = 6;
    const barY = -barH - 3;
    const pct = Math.max(0, Math.min(1, hp.current / hp.max));
    const barColor = pct > 0.5 ? 0x44cc44 : pct > 0.25 ? 0xffaa00 : 0xdd2222;

    // Background track
    this._hpBar.setFillStyle({ color: 0x111111, alpha: 0.7 });
    this._hpBar.rect(0, barY, w, barH);
    this._hpBar.fill();

    // Fill
    this._hpBar.setFillStyle({ color: barColor, alpha: 1 });
    this._hpBar.rect(0, barY, w * pct, barH);
    this._hpBar.fill();
  }

  /** URL of the image currently loaded into _imageSprite (to avoid redundant reloads). */
  private _loadedImageUrl: string | null = null;
  /** The Graphics mask used to clip the image to a circle. */
  private _imageMask: Graphics | null = null;

  private async _loadImage(url: string, cx: number, cy: number, r: number) {
    // If the same image is already loaded, just resize/reposition in place.
    if (this._imageSprite && this._loadedImageUrl === url) {
      this._resizeImageSprite(cx, cy, r);
      return;
    }
    try {
      const texture = await Assets.load(url);

      // Destroy previous image sprite and mask if present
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

      const sprite = new Sprite(texture);
      sprite.width = r * 2;
      sprite.height = r * 2;
      sprite.anchor.set(0.5);
      sprite.x = cx;
      sprite.y = cy;

      // Clip to circle using mask
      const mask = new Graphics();
      mask.setFillStyle({ color: 0xffffff });
      mask.circle(cx, cy, r);
      mask.fill();
      this.addChild(mask);
      sprite.mask = mask;

      this._imageMask = mask;
      this._imageSprite = sprite;
      this._loadedImageUrl = url;
      this.addChild(sprite);

      // Re-add ring & label on top
      this.removeChild(this._ring);
      this.removeChild(this._label);
      this.addChild(this._ring);
      this.addChild(this._label);
    } catch {
      // silently fall back to coloured circle
    }
  }

  /** Resize and reposition an already-loaded image sprite and its mask. */
  private _resizeImageSprite(cx: number, cy: number, r: number) {
    if (!this._imageSprite || !this._imageMask) return;
    this._imageSprite.width = r * 2;
    this._imageSprite.height = r * 2;
    this._imageSprite.x = cx;
    this._imageSprite.y = cy;
    this._imageMask.clear();
    this._imageMask.setFillStyle({ color: 0xffffff });
    this._imageMask.circle(cx, cy, r);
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

  /**
   * Convert a raw client-space pointer position to world (map) coordinates.
   *
   * The world container holds pan (x, y) and zoom (scaleX) applied to the
   * whole map.  The token layer is a direct child with identity transform.
   * Conversion:  worldPos = (screenPos - canvasRect.origin - worldOffset) / scale
   */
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

    // Only respond to the primary button (left mouse / single touch)
    if (e.button !== 0) return;

    // Reject if another pointer is already active (multi-touch guard)
    if (this._activePointerId !== null) return;

    this._dragging = false;
    this._activePointerId = e.pointerId;

    const world = this._screenToWorld(e.clientX, e.clientY);
    this._pointerDownWorldX = world.x;
    this._pointerDownWorldY = world.y;
    // Offset = pointer-world minus sprite-world so the token doesn't jump
    this._dragOffsetX = world.x - this.x;
    this._dragOffsetY = world.y - this.y;

    window.addEventListener('pointermove', this._handlePointerMove);
    window.addEventListener('pointerup', this._handlePointerUp);
    window.addEventListener('pointercancel', this._handlePointerCancel);
  };

  private _handlePointerMove = (e: PointerEvent) => {
    // Ignore events from a different pointer (e.g. second touch finger)
    if (this._activePointerId !== null && e.pointerId !== this._activePointerId) return;

    const world = this._screenToWorld(e.clientX, e.clientY);

    if (!this._dragging) {
      const dx = world.x - this._pointerDownWorldX;
      const dy = world.y - this._pointerDownWorldY;
      // Use a small world-space threshold to distinguish click from drag.
      // 4 world pixels ensures we don't start dragging on accidental micro-moves.
      if (Math.hypot(dx, dy) > 4) {
        this._dragging = true;
        this.cursor = 'grabbing';
        this._onDragStart?.(this._token.id, this.x, this.y);
      }
    }

    if (this._dragging) {
      const newX = world.x - this._dragOffsetX;
      const newY = world.y - this._dragOffsetY;
      this._onDragMove?.(this._token.id, newX, newY);
    }
  };

  private _handlePointerUp = (e: PointerEvent) => {
    // Ignore events from a different pointer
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

  /**
   * Handle pointer cancel (e.g. touch interrupted by OS gesture, window blur).
   * Cancel the drag without emitting a move — the token snaps back to its
   * last confirmed position on the next sync().
   */
  private _handlePointerCancel = (e: PointerEvent) => {
    if (this._activePointerId !== null && e.pointerId !== this._activePointerId) return;
    this._removeWindowListeners();
    this._activePointerId = null;
    if (this._dragging) {
      this._dragging = false;
      this.cursor = 'grab';
      // Emit a drag end at the current sprite position — this will snap the
      // token to whatever grid cell is nearest to where the pointer was last seen.
      this._onDragEnd?.(this._token.id, this.x, this.y);
    }
  };
}
