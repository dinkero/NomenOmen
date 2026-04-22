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
import type { Wall } from '@nomenomen/shared';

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
  /** Live wall list for movement-blocking collision checks. */
  walls?: Wall[];
}

/**
 * TokenLayer manages the PixiJS Container that holds all token sprites.
 * It reconciles incoming token data (from React props) with the live display objects.
 */
export class TokenLayer extends Container {
  private _sprites = new Map<string, TokenSprite>();
  private _opts: TokenLayerOptions;
  private _selectedId: string | null = null;
  /** Live wall list for collision detection. */
  private _walls: Wall[] = [];

  /**
   * ID of the token currently being dragged by the local user, or null.
   * Sync calls skip sprite.update() for this token to avoid snapping the
   * sprite back to its pre-drag grid position mid-drag.
   */
  private _draggingId: string | null = null;

  constructor(opts: TokenLayerOptions) {
    super();
    this._opts = opts;
    this._walls = opts.walls ?? [];
    this.sortableChildren = true;
  }

  /** Update the live wall list used for movement-blocking collision checks. */
  updateWalls(walls: Wall[]) {
    this._walls = walls;
  }

  // ── Wall collision helpers ────────────────────────────────────────────────

  /**
   * Returns true if moving from grid cell (fromGx, fromGy) to (toGx, toGy)
   * is blocked by a wall segment with blocksMovement=true.
   *
   * Algorithm: convert both cell centres to world pixels, then check if any
   * blocking wall segment intersects the movement path line segment.
   */
  private _isMovementBlocked(fromGx: number, fromGy: number, toGx: number, toGy: number): boolean {
    if (this._walls.length === 0) return false;
    const { cellPx } = this._opts;
    const offsetX = this._opts.gridOffsetX ?? 0;
    const offsetY = this._opts.gridOffsetY ?? 0;

    // Centre of source and destination cells in world pixels
    const halfCell = cellPx / 2;
    const ax = offsetX + fromGx * cellPx + halfCell;
    const ay = offsetY + fromGy * cellPx + halfCell;
    const bx = offsetX + toGx * cellPx + halfCell;
    const by = offsetY + toGy * cellPx + halfCell;

    for (const wall of this._walls) {
      if (!wall.blocksMovement) continue;
      if (wall.wallType === 'door' && wall.doorState === 'open') continue;
      if (_segmentsIntersect(ax, ay, bx, by, wall.start.x, wall.start.y, wall.end.x, wall.end.y)) {
        return true;
      }
    }
    return false;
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

  /**
   * Fast-path HP bar update — updates only the HP bar graphic for each token
   * in the provided map, without triggering a full sync()/render cycle.
   * Call this when tokenHpMap changes to avoid expensive full redraws.
   */
  updateHpBars(hpMap: Record<string, { current: number; max: number; temp?: number }>) {
    for (const [tokenId, hp] of Object.entries(hpMap)) {
      const sprite = this._sprites.get(tokenId);
      if (sprite) {
        sprite.setHp({ current: hp.current, max: hp.max, temp: hp.temp ?? 0 });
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

    // Wall collision check — players cannot move through blocking walls
    if (this._isMovementBlocked(token.x, token.y, newGx, newGy)) {
      return null;
    }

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

    // If this drag destination is blocked by a wall, show token at its origin position
    if (this._isMovementBlocked(token.x, token.y, clamped.gx, clamped.gy)) {
      const origPx = gridToPixel(token.x, token.y, cellPx, offsetX, offsetY);
      sprite.moveTo(origPx.px, origPx.py);
      return;
    }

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

    // Wall collision check — snap back to original position if destination is blocked
    const destGx = clamped.gx;
    const destGy = clamped.gy;
    if (this._isMovementBlocked(token.x, token.y, destGx, destGy)) {
      // Revert to original position
      const origPx = gridToPixel(token.x, token.y, cellPx, offsetX, offsetY);
      sprite.moveTo(origPx.px, origPx.py);
      return; // Do not emit move
    }

    const finalPx = gridToPixel(destGx, destGy, cellPx, offsetX, offsetY);

    // Snap sprite to final grid-aligned position immediately (no flicker)
    sprite.moveTo(finalPx.px, finalPx.py);

    this._opts.onTokenMove?.(id, destGx, destGy);
  };

  private _handleClick: TokenClickCb = (id) => {
    this._selectedId = this._selectedId === id ? null : id;
    this.select(this._selectedId);
    this._opts.onTokenSelect?.(this._selectedId);
  };
}

// ── Geometry helpers ────────────────────────────────────────────────────────

/**
 * Returns true if line segment AB intersects line segment CD.
 * Uses the standard cross-product / parametric intersection test.
 */
function _segmentsIntersect(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number,
): boolean {
  const d1x = bx - ax;
  const d1y = by - ay;
  const d2x = dx - cx;
  const d2y = dy - cy;

  const cross = d1x * d2y - d1y * d2x;
  if (Math.abs(cross) < 1e-10) return false; // parallel

  const t = ((cx - ax) * d2y - (cy - ay) * d2x) / cross;
  const u = ((cx - ax) * d1y - (cy - ay) * d1x) / cross;

  // Strict interior intersection (exclude endpoints to allow movement along walls)
  return t > 0.01 && t < 0.99 && u > 0.01 && u < 0.99;
}
