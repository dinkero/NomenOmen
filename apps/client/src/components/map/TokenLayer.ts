// ---------------------------------------------------------------------------
// TokenLayer — manages the full set of TokenSprite objects on a map
// ---------------------------------------------------------------------------

import { Container } from 'pixi.js';
import { TokenSprite } from './TokenSprite';
import type { CanvasToken } from './types';
import type {
  DragStartCb,
  DragMoveCb,
  DragEndCb,
  TokenClickCb,
} from './TokenSprite';
import { snapToGrid, clampGridPos, gridToPixel } from './gridUtils';

export interface TokenLayerOptions {
  cellPx: number;
  gridWidth: number;
  gridHeight: number;
  playerTokenId?: string;
  /** Whether the current user is the DM (can drag all tokens). */
  isDm?: boolean;
  onTokenMove?: (tokenId: string, x: number, y: number) => void;
  onTokenSelect?: (tokenId: string | null) => void;
}

/**
 * TokenLayer manages the PixiJS Container that holds all token sprites.
 * It reconciles incoming token data (from React props) with the live display objects.
 */
export class TokenLayer extends Container {
  private _sprites = new Map<string, TokenSprite>();
  private _opts: TokenLayerOptions;
  private _selectedId: string | null = null;

  constructor(opts: TokenLayerOptions) {
    super();
    this._opts = opts;
    this.sortableChildren = true;
  }

  /** Update mutable options (e.g. when isDm or playerTokenId changes). */
  updateOptions(patch: Partial<Pick<TokenLayerOptions, 'playerTokenId' | 'isDm'>>) {
    if (patch.playerTokenId !== undefined) this._opts.playerTokenId = patch.playerTokenId;
    if (patch.isDm !== undefined) this._opts.isDm = patch.isDm;
  }

  /** Sync the layer with a new array of CanvasToken data. */
  sync(tokens: CanvasToken[]) {
    const incoming = new Set(tokens.map((t) => t.id));

    // Remove stale sprites
    for (const [id, sprite] of this._sprites) {
      if (!incoming.has(id)) {
        this.removeChild(sprite);
        sprite.destroy();
        this._sprites.delete(id);
      }
    }

    // Add or update
    for (const token of tokens) {
      const canDrag = this._opts.isDm || token.id === this._opts.playerTokenId;
      const withSelected: CanvasToken = {
        ...token,
        selected: token.id === this._selectedId,
      };

      if (this._sprites.has(token.id)) {
        const sprite = this._sprites.get(token.id)!;
        sprite.update(withSelected);
        sprite.setDraggable(canDrag);
      } else {
        const sprite = new TokenSprite({
          token: withSelected,
          cellPx: this._opts.cellPx,
          draggable: canDrag,
          onDragStart: this._handleDragStart,
          onDragMove: this._handleDragMove,
          onDragEnd: this._handleDragEnd,
          onClick: this._handleClick,
        });
        this._sprites.set(token.id, sprite);
        this.addChild(sprite);
      }
    }
  }

  /** Programmatically select a token by id. */
  select(id: string | null) {
    this._selectedId = id;
    for (const [spriteId, sprite] of this._sprites) {
      const token = sprite['_token'] as CanvasToken;
      sprite.update({ ...token, selected: spriteId === id });
    }
  }

  // ── Drag callbacks ────────────────────────────────────────────────────────

  private _handleDragStart: DragStartCb = (_id, _sx, _sy) => {
    // Could show a ghost here
  };

  private _handleDragMove: DragMoveCb = (id, worldX, worldY) => {
    const sprite = this._sprites.get(id);
    if (!sprite) return;
    // Live-preview position (not yet snapped)
    sprite.moveTo(worldX, worldY);
  };

  private _handleDragEnd: DragEndCb = (id, worldX, worldY) => {
    const sprite = this._sprites.get(id);
    if (!sprite) return;

    const { cellPx, gridWidth, gridHeight } = this._opts;
    const token = sprite['_token'] as CanvasToken;
    const wCells = token.width ?? 1;
    const hCells = token.height ?? 1;

    // Snap to grid
    const snapped = snapToGrid(worldX, worldY, cellPx);
    const raw = { gx: Math.round(snapped.px / cellPx), gy: Math.round(snapped.py / cellPx) };
    const clamped = clampGridPos(raw.gx, raw.gy, wCells, hCells, gridWidth, gridHeight);
    const finalPx = gridToPixel(clamped.gx, clamped.gy, cellPx);

    // Snap sprite back to grid-aligned position immediately
    sprite.moveTo(finalPx.px, finalPx.py);

    this._opts.onTokenMove?.(id, clamped.gx, clamped.gy);
  };

  private _handleClick: TokenClickCb = (id) => {
    this._selectedId = this._selectedId === id ? null : id;
    this.select(this._selectedId);
    this._opts.onTokenSelect?.(this._selectedId);
  };
}
