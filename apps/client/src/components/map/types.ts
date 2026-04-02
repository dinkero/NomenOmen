// ---------------------------------------------------------------------------
// Map canvas local types — Milestones 3-4
// ---------------------------------------------------------------------------

import type { MapToken, GameMap } from '@baldur/shared';

/** Viewport transform state (pan + zoom). */
export interface Viewport {
  x: number;
  y: number;
  scale: number;
}

/** Visual HP bar state attached to a token. */
export interface TokenHpBar {
  current: number;
  max: number;
}

/** Extended token data consumed by the canvas renderer. */
export interface CanvasToken extends MapToken {
  /** Optional HP info for the HP bar overlay. */
  hp?: TokenHpBar;
  /** Whether this token is currently selected. */
  selected?: boolean;
}

/** Props for the main MapCanvas component. */
export interface MapCanvasProps {
  /** Full map definition including grid config. */
  map: GameMap;
  /** Tokens to render. */
  tokens: CanvasToken[];
  /** ID of the token that "belongs" to the current player (for move permission). */
  playerTokenId?: string;
  /** Whether the current user is the DM (can drag all tokens). */
  isDm?: boolean;
  /** Called when the player drags their token to a new grid position. */
  onTokenMove?: (tokenId: string, x: number, y: number) => void;
  /** Called when a token is clicked / selected. */
  onTokenSelect?: (tokenId: string | null) => void;
  /** Override canvas width (defaults to container width). */
  width?: number;
  /** Override canvas height (defaults to container height). */
  height?: number;
  /** Show the debug overlay (fps, tile coords). */
  debug?: boolean;
}

/** Callback shape used by the useMapViewport hook. */
export interface ViewportControls {
  viewport: Viewport;
  resetViewport: () => void;
  panBy: (dx: number, dy: number) => void;
  zoomTo: (scale: number, cx: number, cy: number) => void;
}
