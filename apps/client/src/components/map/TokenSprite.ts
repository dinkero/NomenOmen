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
/** Emitted on each pointer-move during drag. */
export type DragMoveCb = (tokenId: string, dx: number, dy: number) => void;
/** Emitted when the user releases the token. */
export type DragEndCb = (tokenId: string, finalX: number, finalY: number) => void;
/** Emitted when the token is clicked (no drag). */
export type TokenClickCb = (tokenId: string) => void;

/** Token colour palette based on type */
const TOKEN_COLORS: Record<string, number> = {
  character: 0x5b8dd9,
  npc: 0xe07b3a,
  object: 0x888888,
};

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
}

export class TokenSprite extends Container {
  private _token: CanvasToken;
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
  private _pointerDownX = 0;
  private _pointerDownY = 0;

  private _onDragStart?: DragStartCb;
  private _onDragMove?: DragMoveCb;
  private _onDragEnd?: DragEndCb;
  private _onClick?: TokenClickCb;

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

  /** Update token data and re-render. Optionally update grid params at the same time. */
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

  /** Animate the token to a new grid position (used during drag preview). */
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
    const { tokenType, width: wCells, height: hCells, label, hp, selected, imageUrl } =
      this._token;
    const w = (wCells ?? 1) * this._cellPx;
    const h = (hCells ?? 1) * this._cellPx;
    const r = Math.min(w, h) * 0.48;
    const cx = w / 2;
    const cy = h / 2;
    const color = TOKEN_COLORS[tokenType] ?? 0x888888;

    // ── Background ──────────────────────────────────────────────────────────
    this._bg.clear();
    if (this._imageSprite) {
      // Image is rendered separately; just draw a faint border
      this._bg.setStrokeStyle({ width: 2, color, alpha: 0.7 });
      this._bg.circle(cx, cy, r);
      this._bg.stroke();
    } else {
      this._bg.setFillStyle({ color, alpha: 0.9 });
      this._bg.setStrokeStyle({ width: 2, color: 0x000000, alpha: 0.4 });
      this._bg.circle(cx, cy, r);
      this._bg.fill();
      this._bg.stroke();
    }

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
    if (imageUrl && !this._imageSprite) {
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

  private async _loadImage(url: string, cx: number, cy: number, r: number) {
    try {
      const texture = await Assets.load(url);
      if (this._imageSprite) {
        this.removeChild(this._imageSprite);
        this._imageSprite.destroy();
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
      this._imageSprite = sprite;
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

  // ── Drag interaction ──────────────────────────────────────────────────────

  private _setupDrag() {
    this.eventMode = 'static';
    this.cursor = 'grab';
    this.on('pointerdown', this._handlePointerDown, this);
  }

  private _teardownDrag() {
    this.off('pointerdown', this._handlePointerDown, this);
    window.removeEventListener('pointermove', this._handlePointerMove);
    window.removeEventListener('pointerup', this._handlePointerUp);
    this.eventMode = 'auto';
    this.cursor = 'default';
    this._dragging = false;
  }

  private _handlePointerDown = (e: FederatedPointerEvent) => {
    e.stopPropagation();
    this._dragging = false;
    if (!this.parent) return;
    const localPos = this.parent.toLocal(e.global);
    this._pointerDownX = localPos.x;
    this._pointerDownY = localPos.y;
    this._dragOffsetX = localPos.x - this.x;
    this._dragOffsetY = localPos.y - this.y;

    window.addEventListener('pointermove', this._handlePointerMove);
    window.addEventListener('pointerup', this._handlePointerUp);
  };

  private _handlePointerMove = (e: PointerEvent) => {
    if (!this.parent) return;
    const canvas = this.parent.parent?.parent?.parent as unknown as { getBoundingClientRect?: () => DOMRect } | undefined;
    // We work in world coordinates here
    const stage = this._getStage();
    if (!stage) return;

    const rawX = e.clientX;
    const rawY = e.clientY;
    const stageEl = stage as unknown as HTMLCanvasElement;
    const rect = stageEl.getBoundingClientRect?.() ?? { left: 0, top: 0 };
    // Convert to stage space (account for viewport scale/position via parent transform)
    const worldParent = this.parent;
    if (!worldParent) return;
    const invScale = 1 / (worldParent.scale.x || 1);
    const worldX = (rawX - (rect as DOMRect).left) * invScale - worldParent.x * invScale;
    const worldY = (rawY - (rect as DOMRect).top) * invScale - worldParent.y * invScale;

    if (!this._dragging) {
      const dx = worldX - this._pointerDownX;
      const dy = worldY - this._pointerDownY;
      if (Math.hypot(dx, dy) > 4) {
        this._dragging = true;
        this.cursor = 'grabbing';
        this._onDragStart?.(this._token.id, this.x, this.y);
      }
    }

    if (this._dragging) {
      const newX = worldX - this._dragOffsetX;
      const newY = worldY - this._dragOffsetY;
      this._onDragMove?.(this._token.id, newX, newY);
    }
  };

  private _handlePointerUp = (e: PointerEvent) => {
    window.removeEventListener('pointermove', this._handlePointerMove);
    window.removeEventListener('pointerup', this._handlePointerUp);

    if (this._dragging) {
      this._dragging = false;
      this.cursor = 'grab';
      const stage = this._getStage();
      const worldParent = this.parent;
      if (stage && worldParent) {
        const stageEl = stage as unknown as HTMLCanvasElement;
        const rect = stageEl.getBoundingClientRect?.() ?? { left: 0, top: 0 };
        const invScale = 1 / (worldParent.scale.x || 1);
        const worldX = (e.clientX - (rect as DOMRect).left) * invScale - worldParent.x * invScale;
        const worldY = (e.clientY - (rect as DOMRect).top) * invScale - worldParent.y * invScale;
        this._onDragEnd?.(this._token.id, worldX - this._dragOffsetX, worldY - this._dragOffsetY);
      }
    } else {
      this._onClick?.(this._token.id);
    }
  };

  private _getStage(): Container | null {
    let node: Container | null = this.parent;
    while (node?.parent) {
      node = node.parent as Container;
    }
    return node;
  }
}
