// ---------------------------------------------------------------------------
// Map / VTT Zod schemas — Milestones 3-4
// ---------------------------------------------------------------------------

import { z } from 'zod';

// ── Enum schemas ───────────────────────────────────────────────────────────

export const gridTypeSchema = z.enum(['square', 'hex_horizontal', 'hex_vertical', 'none']);
export const fogShapeSchema = z.enum(['polygon', 'rectangle', 'circle']);
export const wallTypeSchema = z.enum(['wall', 'door', 'window', 'invisible']);
export const doorStateSchema = z.enum(['closed', 'open', 'locked']);
export const lightTypeSchema = z.enum(['bright', 'dim', 'dark']);
export const terrainDifficultySchema = z.enum(['normal', 'difficult', 'impassable']);
export const terrainShapeSchema = z.enum(['polygon', 'rectangle', 'circle']);
export const tokenTypeSchema = z.enum(['character', 'npc', 'object']);

// ── Geometry helpers ───────────────────────────────────────────────────────

export const pointSchema = z.object({
  x: z.number(),
  y: z.number(),
});

// ── Helpers ───────────────────────────────────────────────────────────────

/** Accepts http(s) URLs, base64 data-URLs, relative /uploads/ paths, and /api/ image proxy paths. */
const imageUrlSchema = z
  .string()
  .refine(
    (v) =>
      v.startsWith('data:image/') ||
      /^https?:\/\//.test(v) ||
      v.startsWith('/uploads/') ||
      v.startsWith('/api/'),
    'Must be a valid URL, a data: image, an /uploads/ path, or an /api/ image proxy path',
  );

// ── Request schemas ────────────────────────────────────────────────────────

export const createMapSchema = z.object({
  name: z
    .string()
    .min(1, 'Map name is required')
    .max(255, 'Map name must be at most 255 characters'),
  imageUrl: imageUrlSchema.optional(),
  gridWidth: z.number().int().min(1).max(500).default(30),
  gridHeight: z.number().int().min(1).max(500).default(30),
  gridCellPx: z.number().int().min(10).max(300).default(70),
  gridType: gridTypeSchema.default('square'),
  fogEnabled: z.boolean().default(false),
  gridOffsetX: z.number().int().min(0).max(300).default(0),
  gridOffsetY: z.number().int().min(0).max(300).default(0),
});

export const updateMapSchema = z.object({
  name: z
    .string()
    .min(1, 'Map name is required')
    .max(255, 'Map name must be at most 255 characters')
    .optional(),
  imageUrl: imageUrlSchema.nullable().optional(),
  gridWidth: z.number().int().min(1).max(500).optional(),
  gridHeight: z.number().int().min(1).max(500).optional(),
  gridCellPx: z.number().int().min(10).max(300).optional(),
  gridType: gridTypeSchema.optional(),
  fogEnabled: z.boolean().optional(),
  sortOrder: z.number().int().min(0).optional(),
  gridOffsetX: z.number().int().min(0).max(300).optional(),
  gridOffsetY: z.number().int().min(0).max(300).optional(),
  gridOpacity: z.number().min(0).max(1).optional(),
});

export const createTokenSchema = z.object({
  characterId: z.string().uuid().optional(),
  tokenType: tokenTypeSchema.default('npc'),
  label: z
    .string()
    .min(1, 'Token label is required')
    .max(255, 'Token label must be at most 255 characters'),
  imageUrl: imageUrlSchema.optional(),
  color: z.string().max(20).optional(),
  x: z.number().int().min(0),
  y: z.number().int().min(0),
  width: z.number().int().min(1).max(10).default(1),
  height: z.number().int().min(1).max(10).default(1),
  rotation: z.number().min(0).max(360).default(0),
  visible: z.boolean().default(true),
  bestiaryId: z.string().uuid().optional(),
});

export const tokenAuraSchema = z.object({
  id: z.string(),
  radiusFt: z.number().int().min(1).max(300),
  color: z.string(),
  opacity: z.number().min(0).max(1),
  label: z.string().optional(),
});

export const updateTokenSchema = z.object({
  label: z.string().min(1).max(255).optional(),
  imageUrl: imageUrlSchema.nullable().optional(),
  color: z.string().max(20).nullable().optional(),
  x: z.number().int().min(0).optional(),
  y: z.number().int().min(0).optional(),
  width: z.number().int().min(1).max(10).optional(),
  height: z.number().int().min(1).max(10).optional(),
  rotation: z.number().min(0).max(360).optional(),
  visible: z.boolean().optional(),
  zIndex: z.number().int().min(0).optional(),
  conditions: z.array(z.string().max(100)).max(20).optional(),
  visionRange: z.number().int().min(0).max(300).optional(),
  auras: z.array(tokenAuraSchema).max(5).optional(),
});

export const createFogRegionSchema = z.object({
  shape: fogShapeSchema,
  points: z.array(pointSchema).min(1, 'At least one point is required'),
  revealed: z.boolean().default(false),
});

export const updateFogRegionSchema = z.object({
  points: z.array(pointSchema).min(1).optional(),
  revealed: z.boolean().optional(),
});

export const createWallSchema = z.object({
  wallType: wallTypeSchema.default('wall'),
  doorState: doorStateSchema.nullable().default(null),
  start: pointSchema,
  end: pointSchema,
  blocksVision: z.boolean().default(true),
  blocksMovement: z.boolean().default(true),
});

export const updateWallSchema = z.object({
  wallType: wallTypeSchema.optional(),
  doorState: doorStateSchema.nullable().optional(),
  start: pointSchema.optional(),
  end: pointSchema.optional(),
  blocksVision: z.boolean().optional(),
  blocksMovement: z.boolean().optional(),
});

export const createLightSourceSchema = z.object({
  tokenId: z.string().uuid().optional(),
  lightType: lightTypeSchema.default('bright'),
  position: pointSchema,
  brightRadius: z.number().min(0).max(120).default(20),
  dimRadius: z.number().min(0).max(120).default(40),
  color: z.string().max(20).default('#ffffff'),
  intensity: z.number().min(0).max(1).default(1),
});

export const updateLightSourceSchema = z.object({
  tokenId: z.string().uuid().nullable().optional(),
  lightType: lightTypeSchema.optional(),
  position: pointSchema.optional(),
  brightRadius: z.number().min(0).max(120).optional(),
  dimRadius: z.number().min(0).max(120).optional(),
  color: z.string().max(20).optional(),
  intensity: z.number().min(0).max(1).optional(),
});

export const createTerrainZoneSchema = z.object({
  shape: terrainShapeSchema,
  points: z.array(pointSchema).min(1, 'At least one point is required'),
  difficulty: terrainDifficultySchema.default('normal'),
  label: z.string().max(100).optional(),
  color: z.string().max(20).default('#00ff00'),
  opacity: z.number().min(0).max(1).default(0.3),
});

export const updateTerrainZoneSchema = z.object({
  points: z.array(pointSchema).min(1).optional(),
  difficulty: terrainDifficultySchema.optional(),
  label: z.string().max(100).nullable().optional(),
  color: z.string().max(20).optional(),
  opacity: z.number().min(0).max(1).optional(),
});

// ── Inferred types ─────────────────────────────────────────────────────────

export type CreateMapSchema = z.infer<typeof createMapSchema>;
export type UpdateMapSchema = z.infer<typeof updateMapSchema>;
export type CreateTokenSchema = z.infer<typeof createTokenSchema>;
export type UpdateTokenSchema = z.infer<typeof updateTokenSchema>;
export type CreateFogRegionSchema = z.infer<typeof createFogRegionSchema>;
export type UpdateFogRegionSchema = z.infer<typeof updateFogRegionSchema>;
export type CreateWallSchema = z.infer<typeof createWallSchema>;
export type UpdateWallSchema = z.infer<typeof updateWallSchema>;
export type CreateLightSourceSchema = z.infer<typeof createLightSourceSchema>;
export type UpdateLightSourceSchema = z.infer<typeof updateLightSourceSchema>;
export type CreateTerrainZoneSchema = z.infer<typeof createTerrainZoneSchema>;
export type UpdateTerrainZoneSchema = z.infer<typeof updateTerrainZoneSchema>;

// ── Entity schemas (response validation) ───────────────────────────────────

export const gameMapEntitySchema = z.object({
  id: z.string().uuid(),
  campaignId: z.string().uuid(),
  name: z.string(),
  imageUrl: z.string().nullable(),
  gridWidth: z.number().int(),
  gridHeight: z.number().int(),
  gridCellPx: z.number().int(),
  gridType: gridTypeSchema,
  fogEnabled: z.boolean(),
  sortOrder: z.number().int(),
  gridOffsetX: z.number().int(),
  gridOffsetY: z.number().int(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const mapTokenEntitySchema = z.object({
  id: z.string().uuid(),
  mapId: z.string().uuid(),
  characterId: z.string().uuid().nullable(),
  tokenType: tokenTypeSchema,
  label: z.string(),
  imageUrl: z.string().nullable(),
  color: z.string().nullable(),
  x: z.number(),
  y: z.number(),
  width: z.number().int(),
  height: z.number().int(),
  rotation: z.number(),
  visible: z.boolean(),
  zIndex: z.number().int(),
  conditions: z.array(z.string()),
  visionRange: z.number().int().min(0).default(30),
  auras: z.array(tokenAuraSchema).optional().default([]),
  bestiaryId: z.string().uuid().nullable().default(null),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const fogRegionEntitySchema = z.object({
  id: z.string().uuid(),
  mapId: z.string().uuid(),
  shape: fogShapeSchema,
  points: z.array(pointSchema),
  revealed: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const wallEntitySchema = z.object({
  id: z.string().uuid(),
  mapId: z.string().uuid(),
  wallType: wallTypeSchema,
  doorState: doorStateSchema.nullable(),
  start: pointSchema,
  end: pointSchema,
  blocksVision: z.boolean(),
  blocksMovement: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const lightSourceEntitySchema = z.object({
  id: z.string().uuid(),
  mapId: z.string().uuid(),
  tokenId: z.string().uuid().nullable(),
  lightType: lightTypeSchema,
  position: pointSchema,
  brightRadius: z.number(),
  dimRadius: z.number(),
  color: z.string(),
  intensity: z.number(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const terrainZoneEntitySchema = z.object({
  id: z.string().uuid(),
  mapId: z.string().uuid(),
  shape: terrainShapeSchema,
  points: z.array(pointSchema),
  difficulty: terrainDifficultySchema,
  label: z.string().nullable(),
  color: z.string(),
  opacity: z.number(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

// ── Response schemas ───────────────────────────────────────────────────────

export const mapResponseSchema = z.object({
  map: gameMapEntitySchema,
});

export const mapListResponseSchema = z.object({
  maps: z.array(gameMapEntitySchema),
});

export const mapDetailResponseSchema = z.object({
  map: gameMapEntitySchema,
  tokens: z.array(mapTokenEntitySchema),
  fogRegions: z.array(fogRegionEntitySchema),
  walls: z.array(wallEntitySchema),
  lightSources: z.array(lightSourceEntitySchema),
  terrainZones: z.array(terrainZoneEntitySchema),
});

export const tokenResponseSchema = z.object({
  token: mapTokenEntitySchema,
});

export const tokenListResponseSchema = z.object({
  tokens: z.array(mapTokenEntitySchema),
});

export const fogRegionResponseSchema = z.object({
  fogRegion: fogRegionEntitySchema,
});

export const fogRegionListResponseSchema = z.object({
  fogRegions: z.array(fogRegionEntitySchema),
});

export const wallResponseSchema = z.object({
  wall: wallEntitySchema,
});

export const wallListResponseSchema = z.object({
  walls: z.array(wallEntitySchema),
});

export const lightSourceResponseSchema = z.object({
  lightSource: lightSourceEntitySchema,
});

export const lightSourceListResponseSchema = z.object({
  lightSources: z.array(lightSourceEntitySchema),
});

export const terrainZoneResponseSchema = z.object({
  terrainZone: terrainZoneEntitySchema,
});

export const terrainZoneListResponseSchema = z.object({
  terrainZones: z.array(terrainZoneEntitySchema),
});
