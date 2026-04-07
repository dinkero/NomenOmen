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
  GetWorldTransformFn,
  GetCanvasElFn,
} from './TokenSprite';
import { snapToGrid, clampGridPos, gridToPixel, pixelToGrid } from './gridUtils';

export interface TokenLayerOptions {
  cellPx: number;
  gridWidth: number;
  gridHeight: number;
  /** Horizontal grid origin offset in pixels (default 0). */
  gridOffsetX?: number;
  /** Vertical grid origin offset in pixels (default 0). */
  gridOffsetY?: number;
  playerTokenId?: string;
  /** Whether the current user is the DM (can drag all tokens). */
  isDm?: boolean;
  onTokenMove?: (tokenId: string, x: number, y: number) => void;
  onTokenSelect?: (tokenId: string | null) => void;
  /**
   * Returns the current world-container transform (pan + zoom).
   * Forwarded to each TokenSprite for correct drag coordinate conversion.
   */
  getWorldTransform: GetWorldTransformFn;
  /** Returns the canvas DOM element for bounding-rect lookup. */
  getCanvasEl: GetCanvasElFn;
}

/**
 * TokenLayer manages the PixiJS Container that holds all token sprites.
 * It reconciles incoming token data (from React props) with the live display objects.
 */
export class TokenLayer extends Container {
  private _sprites = new Map<string, TokenSprite>();
  private _opts: TokenLayerOptions;
  private _selectedId: string | null = null;

  /**
   * ID of the token currently being dragged by the local user, or null.
   * Sync calls skip sprite.update() for this token to avoid snapping the
   * sprite back to its pre-drag grid position mid-drag.
   */
  private _draggingId: string | null = null;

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

  /** Update grid options (e.g. when cell size or offset changes). */
  updateGrid(
    patch: Partial<
      Pick<TokenLayerOptions, 'cellPx' | 'gridOffsetX' | 'gridOffsetY' | 'gridWidth' | 'gridHeight'>
    >,
  ) {
    if (patch.cellPx !== undefined) this._opts.cellPx = patch.cellPx;
    if (patch.gridOffsetX !== undefined) this._opts.gridOffsetX = patch.gridOffsetX;
    if (patch.gridOffsetY !== undefined) this._opts.gridOffsetY = patch.gridOffsetY;
    if (patch.gridWidth !== undefined) this._opts.gridWidth = patch.gridWidth;
    if (patch.gridHeight !== undefined) this._opts.gridHeight = patch.gridHeight;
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

        // ── Skip position update for the token currently being dragged ──
        // Without this guard, incoming token:move events from other clients
        // (or the optimistic-update re-render) call sprite.update() which
        // resets this.x/this.y to the pre-drag grid position, causing the
        // token to visually snap back to its origin while still dragging.
        if (token.id === this._draggingId) {
          // Still update visual properties (label, hp bar, selection ring,
          // colour) but deliberately skip repositioning.
          sprite.updateAppearance(
            withSelected,
            this._opts.cellPx,
            this._opts.gridOffsetX ?? 0,
            this._opts.gridOffsetY ?? 0,
          );
        } else {
          sprite.update(
            withSelected,
            this._opts.cellPx,
            this._opts.gridOffsetX ?? 0,
            this._opts.gridOffsetY ?? 0,
          );
        }

        sprite.setDraggable(canDrag);
      } else {
        const sprite = new TokenSprite({
          token: withSelected,
          cellPx: this._opts.cellPx,
          gridOffsetX: this._opts.gridOffsetX ?? 0,
          gridOffsetY: this._opts.gridOffsetY ?? 0,
          draggable: canDrag,
          onDragStart: this._handleDragStart,
          onDragMove: this._handleDragMove,
          onDragEnd: this._handleDragEnd,
          onClick: this._handleClick,
          getWorldTransform: this._opts.getWorldTransform,
          getCanvasEl: this._opts.getCanvasEl,
        });
        this._sprites.set(token.id, sprite);
        this.addChild(sprite);
      }
    }
  }

  /** Returns the id of the currently selected token, or null. */
  getSelectedId(): string | null {
    return this._selectedId;
  }

  /**
   * Move the currently selected token by a delta in grid cells.
   * Returns the new grid position if the move was performed, or null if there
   * was no selected token or the move was blocked by permissions.
   */
  moveSelected(dx: number, dy: number): { id: string; x: number; y: number } | null {
    const id = this._selectedId;
    if (!id) return null;

    const sprite = this._sprites.get(id);
    if (!sprite) return null;

    // Permission guard: only DM or the token's owner can move
    const canMove = this._opts.isDm || id === this._opts.playerTokenId;
    if (!canMove) return null;

    const token = sprite._token;
    const { cellPx, gridWidth, gridHeight } = this._opts;
    const offsetX = this._opts.gridOffsetX ?? 0;
    const offsetY = this._opts.gridOffsetY ?? 0;
    const wCells = token.width ?? 1;
    const hCells = token.height ?? 1;

    const newGx = Math.max(0, Math.min(token.x + dx, gridWidth - wCells));
    const newGy = Math.max(0, Math.min(token.y + dy, gridHeight - hCells));

    // Nothing to do if position hasn't changed (already at boundary)
    if (newGx === token.x && newGy === token.y) return null;

    const { px, py } = gridToPixel(newGx, newGy, cellPx, offsetX, offsetY);
    sprite.moveTo(px, py);

    this._opts.onTokenMove?.(id, newGx, newGy);
    return { id, x: newGx, y: newGy };
  }

  /** Programmatically select a token by id. */
  select(id: string | null) {
    this._selectedId = id;
    for (const [spriteId, sprite] of this._sprites) {
      const token = sprite._token;
      sprite.update(
        { ...token, selected: spriteId === id },
        this._opts.cellPx,
        this._opts.gridOffsetX ?? 0,
        this._opts.gridOffsetY ?? 0,
      );
    }
  }

  // ── Drag callbacks ────────────────────────────────────────────────────────

  private _handleDragStart: DragStartCb = (id, _sx, _sy) => {
    // Record which token is being dragged so sync() can skip repositioning it
    this._draggingId = id;
  };

  private _handleDragMove: DragMoveCb = (id, worldX, worldY) => {
    const sprite = this._sprites.get(id);
    if (!sprite) return;

    // Live snap preview: snap to grid while dragging so the user sees which
    // cell the token will land on. This also ensures "no visible offset"
    // between the token position and the grid during the drag gesture.
    const { cellPx, gridWidth, gridHeight } = this._opts;
    const offsetX = this._opts.gridOffsetX ?? 0;
    const offsetY = this._opts.gridOffsetY ?? 0;
    const token = sprite._token;
    const wCells = token.width ?? 1;
    const hCells = token.height ?? 1;

    const snapped = snapToGrid(worldX, worldY, cellPx, offsetX, offsetY);
    const raw = pixelToGrid(snapped.px, snapped.py, cellPx, offsetX, offsetY);
    const clamped = clampGridPos(raw.gx, raw.gy, wCells, hCells, gridWidth, gridHeight);
    const previewPx = gridToPixel(clamped.gx, clamped.gy, cellPx, offsetX, offsetY);

    sprite.moveTo(previewPx.px, previewPx.py);
  };

  private _handleDragEnd: DragEndCb = (id, worldX, worldY) => {
    // Always clear the dragging guard regardless of what follows.
    this._draggingId = null;

    const sprite = this._sprites.get(id);
    if (!sprite) return;

    const { cellPx, gridWidth, gridHeight } = this._opts;
    const offsetX = this._opts.gridOffsetX ?? 0;
    const offsetY = this._opts.gridOffsetY ?? 0;
    const token = sprite._token;
    const wCells = token.width ?? 1;
    const hCells = token.height ?? 1;

    // Snap to grid (offset-aware)
    const snapped = snapToGrid(worldX, worldY, cellPx, offsetX, offsetY);
    const raw = pixelToGrid(snapped.px, snapped.py, cellPx, offsetX, offsetY);
    const clamped = clampGridPos(raw.gx, raw.gy, wCells, hCells, gridWidth, gridHeight);
    const finalPx = gridToPixel(clamped.gx, clamped.gy, cellPx, offsetX, offsetY);

    // Snap sprite to final grid-aligned position immediately (no flicker)
    sprite.moveTo(finalPx.px, finalPx.py);

    this._opts.onTokenMove?.(id, clamped.gx, clamped.gy);
  };

  private _handleClick: TokenClickCb = (id) => {
    this._selectedId = this._selectedId === id ? null : id;
    this.select(this._selectedId);
    this._opts.onTokenSelect?.(this._selectedId);
  };
}
