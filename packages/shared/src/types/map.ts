// ---------------------------------------------------------------------------
// Map / VTT domain types — Milestones 3-4
// ---------------------------------------------------------------------------

// ── Enums / literal unions ─────────────────────────────────────────────────

/** Grid style rendered on the map canvas. */
export type GridType = 'square' | 'hex_horizontal' | 'hex_vertical' | 'none';

/** Fog-of-war region shape. */
export type FogShape = 'polygon' | 'rectangle' | 'circle';

/** Wall segment type — affects line-of-sight and movement. */
export type WallType = 'wall' | 'door' | 'window' | 'invisible';

/** Current state of a door wall segment. */
export type DoorState = 'closed' | 'open' | 'locked';

/** Light source type. */
export type LightType = 'bright' | 'dim' | 'dark';

/** Terrain difficulty for movement cost computation. */
export type TerrainDifficulty = 'normal' | 'difficult' | 'impassable';

/** Shape of a terrain zone. */
export type TerrainShape = 'polygon' | 'rectangle' | 'circle';

/** What kind of entity a map token represents. */
export type TokenType = 'character' | 'npc' | 'object';

// ── Geometry helpers ───────────────────────────────────────────────────────

/** A 2-D point in grid-unit space. */
export interface Point {
  x: number;
  y: number;
}

// ── Token Aura ─────────────────────────────────────────────────────────────

/** A visual ring drawn around a token to indicate spell effects, ranges, etc. */
export interface TokenAura {
  id: string;
  /** Radius in feet (D&D 5e). Renders as (radiusFt / 5) * gridCellPx pixels. */
  radiusFt: number;
  /** CSS hex colour string (e.g. '#ff4444'). */
  color: string;
  /** Fill + stroke opacity (0–1). */
  opacity: number;
  /** Optional display label. */
  label?: string;
}

// ── Domain entities ────────────────────────────────────────────────────────

export interface GameMap {
  id: string;
  campaignId: string;
  name: string;
  /** Background image URL (uploaded asset). */
  imageUrl: string | null;
  /** Width in grid cells. */
  gridWidth: number;
  /** Height in grid cells. */
  gridHeight: number;
  /** Pixel size of one grid cell (default 70). */
  gridCellPx: number;
  /** D&D 5e feet per grid cell (5 = standard). Options: 5, 10, 15, 25, 50. */
  gridCellFeet: number;
  gridType: GridType;
  /** Whether fog-of-war is enabled for this map. */
  fogEnabled: boolean;
  /** Sort order within campaign. */
  sortOrder: number;
  /** Horizontal pixel offset of the grid origin (for aligning grid to map art). */
  gridOffsetX: number;
  /** Vertical pixel offset of the grid origin (for aligning grid to map art). */
  gridOffsetY: number;
  /** Grid line opacity (0–1). Default 0.45. Persisted and broadcast to all clients. */
  gridOpacity: number;
  createdAt: string; // ISO-8601
  updatedAt: string; // ISO-8601
}

export interface MapToken {
  id: string;
  mapId: string;
  /** Optional link to a Character entity for PCs/NPCs. */
  characterId: string | null;
  tokenType: TokenType;
  /** Display label when no character link exists. */
  label: string;
  /** Token image override (falls back to character portrait). */
  imageUrl: string | null;
  /** Hex colour string for the token circle (e.g. '#8bc34a'). */
  color: string | null;
  /** Grid position (top-left corner of the token). */
  x: number;
  y: number;
  /** Width in grid cells (1 = Medium, 2 = Large, etc.). */
  width: number;
  /** Height in grid cells. */
  height: number;
  /** Degrees of clockwise rotation. */
  rotation: number;
  /** Whether players can see this token. */
  visible: boolean;
  /** Render order (higher = on top). */
  zIndex: number;
  /** Extra conditions / auras the DM can attach as JSON. */
  conditions: string[];
  /**
   * Vision radius in feet. Drives fog-of-war sight polygon.
   * Default 30 ft (standard D&D 5e). Darkvision races: 60 or 120 ft.
   */
  visionRange: number;
  /** Visual aura rings shown around this token (effect areas, spell radii, etc.). */
  auras?: TokenAura[];
  /** Content library monster ID — links this token to its bestiary entry. */
  bestiaryId: string | null;
  createdAt: string; // ISO-8601
  updatedAt: string; // ISO-8601
}

export interface FogRegion {
  id: string;
  mapId: string;
  shape: FogShape;
  /** Polygon vertices OR bounding coords depending on shape. */
  points: Point[];
  /** Whether this region is currently revealed to players. */
  revealed: boolean;
  createdAt: string; // ISO-8601
  updatedAt: string; // ISO-8601
}

export interface Wall {
  id: string;
  mapId: string;
  wallType: WallType;
  doorState: DoorState | null;
  /** Start point of the wall segment. */
  start: Point;
  /** End point of the wall segment. */
  end: Point;
  /** Whether this wall blocks vision (line-of-sight). */
  blocksVision: boolean;
  /** Whether this wall blocks movement. */
  blocksMovement: boolean;
  createdAt: string; // ISO-8601
  updatedAt: string; // ISO-8601
}

export interface LightSource {
  id: string;
  mapId: string;
  /** Optional token this light is attached to. */
  tokenId: string | null;
  lightType: LightType;
  /** Position of the light origin. */
  position: Point;
  /** Bright-light radius in grid cells. */
  brightRadius: number;
  /** Dim-light radius in grid cells (extends beyond bright). */
  dimRadius: number;
  /** CSS colour string (e.g. '#ffa500'). */
  color: string;
  /** Opacity 0-1. */
  intensity: number;
  createdAt: string; // ISO-8601
  updatedAt: string; // ISO-8601
}

export interface TerrainZone {
  id: string;
  mapId: string;
  shape: TerrainShape;
  /** Polygon vertices OR bounding coords depending on shape. */
  points: Point[];
  difficulty: TerrainDifficulty;
  /** Optional display label (e.g. 'Lava', 'Water'). */
  label: string | null;
  /** CSS colour string for rendering overlay. */
  color: string;
  /** Opacity 0-1. */
  opacity: number;
  createdAt: string; // ISO-8601
  updatedAt: string; // ISO-8601
}

// ── CRUD DTOs ──────────────────────────────────────────────────────────────

export interface CreateMapInput {
  name: string;
  imageUrl?: string;
  gridWidth?: number;
  gridHeight?: number;
  gridCellPx?: number;
  gridCellFeet?: number;
  gridType?: GridType;
  fogEnabled?: boolean;
  gridOffsetX?: number;
  gridOffsetY?: number;
}

export interface UpdateMapInput {
  name?: string;
  imageUrl?: string | null;
  gridWidth?: number;
  gridHeight?: number;
  gridCellPx?: number;
  /** D&D 5e feet per grid cell (5, 10, 15, 25, 50). Synced to all players. */
  gridCellFeet?: number;
  gridType?: GridType;
  fogEnabled?: boolean;
  sortOrder?: number;
  gridOffsetX?: number;
  gridOffsetY?: number;
  /** Grid line opacity (0–1). Persisted so all clients see the same grid opacity. */
  gridOpacity?: number;
}

export interface CreateTokenInput {
  characterId?: string;
  tokenType?: TokenType;
  label: string;
  imageUrl?: string;
  color?: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  rotation?: number;
  visible?: boolean;
  /** Content library monster ID — links this token to its bestiary entry. */
  bestiaryId?: string;
}

export interface UpdateTokenInput {
  label?: string;
  imageUrl?: string | null;
  color?: string | null;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  rotation?: number;
  visible?: boolean;
  zIndex?: number;
  conditions?: string[];
  /** Vision radius in feet (drives fog-of-war sight radius on canvas). */
  visionRange?: number;
  /** Visual aura rings shown around this token. */
  auras?: TokenAura[];
}

export interface CreateFogRegionInput {
  shape: FogShape;
  points: Point[];
  revealed?: boolean;
}

export interface UpdateFogRegionInput {
  points?: Point[];
  revealed?: boolean;
}

export interface CreateWallInput {
  wallType?: WallType;
  doorState?: DoorState | null;
  start: Point;
  end: Point;
  blocksVision?: boolean;
  blocksMovement?: boolean;
}

export interface UpdateWallInput {
  wallType?: WallType;
  doorState?: DoorState | null;
  start?: Point;
  end?: Point;
  blocksVision?: boolean;
  blocksMovement?: boolean;
}

export interface CreateLightSourceInput {
  tokenId?: string;
  lightType?: LightType;
  position: Point;
  brightRadius?: number;
  dimRadius?: number;
  color?: string;
  intensity?: number;
}

export interface UpdateLightSourceInput {
  tokenId?: string | null;
  lightType?: LightType;
  position?: Point;
  brightRadius?: number;
  dimRadius?: number;
  color?: string;
  intensity?: number;
}

export interface CreateTerrainZoneInput {
  shape: TerrainShape;
  points: Point[];
  difficulty?: TerrainDifficulty;
  label?: string;
  color?: string;
  opacity?: number;
}

export interface UpdateTerrainZoneInput {
  points?: Point[];
  difficulty?: TerrainDifficulty;
  label?: string | null;
  color?: string;
  opacity?: number;
}

// ── API responses ──────────────────────────────────────────────────────────

export interface MapResponse {
  map: GameMap;
}

export interface MapListResponse {
  maps: GameMap[];
}

export interface MapDetailResponse {
  map: GameMap;
  tokens: MapToken[];
  fogRegions: FogRegion[];
  walls: Wall[];
  lightSources: LightSource[];
  terrainZones: TerrainZone[];
}

export interface TokenResponse {
  token: MapToken;
}

export interface TokenListResponse {
  tokens: MapToken[];
}

export interface FogRegionResponse {
  fogRegion: FogRegion;
}

export interface FogRegionListResponse {
  fogRegions: FogRegion[];
}

export interface WallResponse {
  wall: Wall;
}

export interface WallListResponse {
  walls: Wall[];
}

export interface LightSourceResponse {
  lightSource: LightSource;
}

export interface LightSourceListResponse {
  lightSources: LightSource[];
}

export interface TerrainZoneResponse {
  terrainZone: TerrainZone;
}

export interface TerrainZoneListResponse {
  terrainZones: TerrainZone[];
}
