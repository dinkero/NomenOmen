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
  FogShape,
  WallType,
  DoorState,
  Point,
  TokenHpEntry,
} from '@nomenomen/shared';

import type { DmTool } from '../session/types';

// ── DM drawing tool state ──────────────────────────────────────────────────

/** Options for the fog drawing tool currently active in the DM toolbar. */
export interface FogToolOptions {
  shape: FogShape;
  /** Whether newly drawn regions start as revealed (true) or hidden (false). */
  revealOnDraw: boolean;
  /** When true, dragging on the canvas erases fog regions that overlap the drag area. */
  eraseMode?: boolean;
}

/** Options for the wall drawing tool currently active in the DM toolbar. */
export interface WallToolOptions {
  wallType: WallType;
  doorState: DoorState;
  blocksVision: boolean;
  blocksMovement: boolean;
}

/** Options for the light placement tool currently active in the DM toolbar. */
export interface LightToolOptions {
  brightRadius: number;
  dimRadius: number;
  color: string;
  intensity: number;
}

/** Callbacks fired by MapCanvas when DM drawing tools commit shapes/placements. */
export interface DrawingCallbacks {
  /** Called when DM finishes drawing a fog region. points are in world pixels. */
  onFogCreate?: (shape: FogShape, points: Point[], revealed: boolean) => void;
  /** Called when DM creates a wall segment. start/end are in world pixels. */
  onWallCreate?: (
    start: Point,
    end: Point,
    options: Omit<WallToolOptions, 'doorState'> & { doorState: DoorState | null },
  ) => void;
  /** Called when DM places a light source. position is in world pixels. */
  onLightCreate?: (position: Point, options: LightToolOptions) => void;
  /** Called when DM right-clicks an existing fog region — toggles revealed state. */
  onFogToggleReveal?: (fogRegionId: string, revealed: boolean) => void;
  /** Called when DM right-clicks an existing wall — toggles door state. */
  onWallToggleDoor?: (wallId: string, newDoorState: DoorState) => void;
  /** Called when DM right-clicks an existing light — deletes it. */
  onLightDelete?: (lightSourceId: string) => void;
  /** Eraser tool — delete a wall segment by id. */
  onWallDelete?: (wallId: string) => void;
  /** Eraser tool — delete a fog region by id. */
  onFogDelete?: (fogRegionId: string) => void;
  /** Eraser tool — emitted when a ping is placed on the map (world pixel coords). */
  onPingPlace?: (position: Point) => void;
  /**
   * Called when the user clicks on a wall/door/window in select mode.
   * wallId is null when clicking an empty area (deselect).
   */
  onWallSelect?: (wallId: string | null) => void;
}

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
  /** Temporary HP (player-set). */
  temp?: number;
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
  /**
   * Called when the pointer enters or leaves a token.
   * Passes null when the pointer leaves all tokens.
   * Used to show the condition tooltip overlay.
   */
  onTokenHover?: (payload: TokenHoverPayload | null) => void;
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
      /** Monster HP average — present when dragged from bestiary. */
      hpAverage?: number;
      /** Monster HP formula — present when dragged from bestiary. */
      hpFormula?: string | null;
      /** Monster AC — present when dragged from bestiary. */
      ac?: number;
      /** Monster CR — present when dragged from bestiary. */
      cr?: string;
      /** Content library ID — present when dragged from bestiary. */
      monsterId?: string;
    },
    gridX: number,
    gridY: number,
  ) => void;

  // ── Map subsystem state (Phase 6 — rendered) ───────────────────────────

  /**
   * Fog of war regions for this map.
   * Hydrated from `map:state` on join; kept live by `fog:create/update/delete` events.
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

  /**
   * Live HP overrides for tokens (keyed by token ID).
   * Passed separately from `tokens` so HP changes can be applied via a fast-path
   * that only redraws the HP bar graphic instead of triggering a full token sync.
   */
  tokenHpMap?: Record<string, TokenHpEntry>;

  // ── DM drawing tool integration ─────────────────────────────────────────

  /**
   * The currently active DM tool.  Drives pointer event handling:
   * 'select'  → normal token drag behaviour
   * 'fog'     → click/drag to draw fog regions
   * 'wall'    → click chain to place wall segments
   * 'light'   → click to place light sources
   * 'grid'    → grid panel open (no canvas interaction change)
   * others    → ignored (no special canvas behaviour yet)
   */
  activeTool?: DmTool;

  /** Current fog tool settings (shape, reveal mode). */
  fogToolOptions?: FogToolOptions;

  /** Current wall tool settings (type, blocks vision/movement). */
  wallToolOptions?: WallToolOptions;

  /** Current light tool settings (radii, color, intensity). */
  lightToolOptions?: LightToolOptions;

  /** Callbacks for when DM drawing operations complete. */
  drawingCallbacks?: DrawingCallbacks;

  /**
   * Incoming pings from the server to display on the canvas.
   * Each entry is rendered as a 5-second animated ping.
   * MapPage appends to this array whenever a map:ping_broadcast arrives;
   * MapCanvas consumes each new entry once.
   */
  incomingPings?: Array<{ pingId: string; x: number; y: number; color: string | null }>;
}

/** Callback shape used by the useMapViewport hook. */
export interface ViewportControls {
  viewport: Viewport;
  resetViewport: () => void;
  panBy: (dx: number, dy: number) => void;
  zoomTo: (scale: number, cx: number, cy: number) => void;
}

// ── Token hover for condition tooltip (added for condition system) ─────────

/** Payload emitted when the pointer moves over a token on the canvas. */
export interface TokenHoverPayload {
  tokenId: string;
  /** Screen-space X position of the pointer (for tooltip anchoring). */
  screenX: number;
  /** Screen-space Y position of the pointer (for tooltip anchoring). */
  screenY: number;
}
