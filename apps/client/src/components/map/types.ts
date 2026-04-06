// ---------------------------------------------------------------------------
// Map canvas local types — Milestones 3-4
// ---------------------------------------------------------------------------

import type {
  MapToken,
  GameMap,
  FogRegion,
  Wall,
  LightSource,
  TerrainZone,
  TokenType,
} from '@nomenomen/shared';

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
  /** Grid line opacity override (0–1). When omitted, uses GridLayer default (0.45). */
  gridOpacity?: number;

  /**
   * Called when a token preset is dropped from the Token Bar onto the canvas.
   * Receives the token definition and the snapped grid position.
   */
  onTokenDrop?: (
    data: {
      /** Preset ID used by MapPage to compute the icon SVG data URL. */
      presetId?: string;
      /** Pre-resolved image URL (e.g. character portrait). */
      imageUrl?: string;
      /** Hex colour string from the preset/player (e.g. '#8bc34a'). */
      color?: string;
      label: string;
      tokenType: TokenType;
      width: number;
      height: number;
      characterId?: string;
    },
    gridX: number,
    gridY: number,
  ) => void;

  // ── Map subsystem state (Phase 5 — realtime-wired, rendering pending) ──

  /**
   * Fog of war regions for this map.
   * Hydrated from `map:state` on join; kept live by `fog:create/update/delete` events.
   * Rendering implementation pending (Phase 6 canvas work).
   */
  fogRegions?: FogRegion[];

  /**
   * Wall segments for this map.
   * Hydrated from `map:state` on join; kept live by `wall:create/update/delete` events.
   */
  walls?: Wall[];

  /**
   * Light sources for this map.
   * Hydrated from `map:state` on join; kept live by `light:create/update/delete` events.
   */
  lightSources?: LightSource[];

  /**
   * Terrain zones for this map.
   * Hydrated from `map:state` on join; kept live by `terrain:create/update/delete` events.
   */
  terrainZones?: TerrainZone[];
}

/** Callback shape used by the useMapViewport hook. */
export interface ViewportControls {
  viewport: Viewport;
  resetViewport: () => void;
  panBy: (dx: number, dy: number) => void;
  zoomTo: (scale: number, cx: number, cy: number) => void;
}
