// ---------------------------------------------------------------------------
// Maps service — Milestones 3-4
// ---------------------------------------------------------------------------

import { eq, and } from 'drizzle-orm';

import {
  getDb,
  campaigns,
  campaignPlayers,
  characters,
  maps,
  mapTokens,
  mapFogRegions,
  mapWalls,
  lightSources,
  terrainZones,
} from '../../db/index.js';
import { NotFoundError, ForbiddenError } from '../../utils/errors.js';

import type {
  GameMap,
  MapToken,
  TokenAura,
  FogRegion,
  Wall,
  LightSource,
  TerrainZone,
  GridType,
  TokenType,
  FogShape,
  WallType,
  DoorState,
  LightType,
  TerrainShape,
  TerrainDifficulty,
  MapResponse,
  MapListResponse,
  MapDetailResponse,
  TokenResponse,
  TokenListResponse,
  FogRegionResponse,
  FogRegionListResponse,
  WallResponse,
  WallListResponse,
  LightSourceResponse,
  LightSourceListResponse,
  TerrainZoneResponse,
  TerrainZoneListResponse,
  CreateMapInput,
  UpdateMapInput,
  CreateTokenInput,
  UpdateTokenInput,
  CreateFogRegionInput,
  UpdateFogRegionInput,
  CreateWallInput,
  UpdateWallInput,
  CreateLightSourceInput,
  UpdateLightSourceInput,
  CreateTerrainZoneInput,
  UpdateTerrainZoneInput,
  Point,
} from '@nomenomen/shared';

// ── Helpers ────────────────────────────────────────────────────────────────

function toMapDto(row: typeof maps.$inferSelect): GameMap {
  return {
    id: row.id,
    campaignId: row.campaignId,
    name: row.name,
    imageUrl: row.imageUrl,
    gridWidth: row.gridWidth,
    gridHeight: row.gridHeight,
    gridCellPx: row.gridCellPx,
    gridCellFeet: row.gridCellFeet ?? 5,
    gridType: row.gridType as GridType,
    fogEnabled: row.fogEnabled,
    sortOrder: row.sortOrder,
    gridOffsetX: row.gridOffsetX,
    gridOffsetY: row.gridOffsetY,
    gridOpacity: row.gridOpacity ?? 0.45,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toTokenDto(row: typeof mapTokens.$inferSelect): MapToken {
  return {
    id: row.id,
    mapId: row.mapId,
    characterId: row.characterId,
    tokenType: row.tokenType as TokenType,
    label: row.label,
    imageUrl: row.imageUrl,
    color: row.color ?? null,
    x: row.x,
    y: row.y,
    width: row.width,
    height: row.height,
    rotation: row.rotation,
    visible: row.visible,
    zIndex: row.zIndex,
    conditions: (row.conditions ?? []) as string[],
    visionRange: row.visionRange ?? 30,
    auras: (row.auras ?? []) as TokenAura[],
    bestiaryId: row.bestiaryId ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toFogRegionDto(row: typeof mapFogRegions.$inferSelect): FogRegion {
  return {
    id: row.id,
    mapId: row.mapId,
    shape: row.shape as FogShape,
    points: (row.points ?? []) as Point[],
    revealed: row.revealed,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toWallDto(row: typeof mapWalls.$inferSelect): Wall {
  return {
    id: row.id,
    mapId: row.mapId,
    wallType: row.wallType as WallType,
    doorState: row.doorState as DoorState | null,
    start: { x: row.startX, y: row.startY },
    end: { x: row.endX, y: row.endY },
    blocksVision: row.blocksVision,
    blocksMovement: row.blocksMovement,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toLightSourceDto(row: typeof lightSources.$inferSelect): LightSource {
  return {
    id: row.id,
    mapId: row.mapId,
    tokenId: row.tokenId,
    lightType: row.lightType as LightType,
    position: { x: row.positionX, y: row.positionY },
    brightRadius: row.brightRadius,
    dimRadius: row.dimRadius,
    color: row.color,
    intensity: row.intensity,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toTerrainZoneDto(row: typeof terrainZones.$inferSelect): TerrainZone {
  return {
    id: row.id,
    mapId: row.mapId,
    shape: row.shape as TerrainShape,
    points: (row.points ?? []) as Point[],
    difficulty: row.difficulty as TerrainDifficulty,
    label: row.label,
    color: row.color,
    opacity: row.opacity,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

// ── Authorization helpers ──────────────────────────────────────────────────

/**
 * Assert user is a member of the campaign (DM or player).
 */
async function assertCampaignMember(userId: string, campaignId: string): Promise<void> {
  const db = getDb();
  const member = await db.query.campaignPlayers.findFirst({
    where: and(eq(campaignPlayers.campaignId, campaignId), eq(campaignPlayers.userId, userId)),
  });

  if (!member) {
    throw new ForbiddenError('You are not a member of this campaign');
  }
}

/**
 * Assert user is the DM of the campaign.
 */
async function assertCampaignDm(userId: string, campaignId: string): Promise<void> {
  const db = getDb();
  const campaign = await db.query.campaigns.findFirst({
    where: eq(campaigns.id, campaignId),
  });

  if (!campaign) {
    throw new NotFoundError('Campaign not found');
  }

  if (campaign.dmUserId !== userId) {
    throw new ForbiddenError('Only the DM can perform this action');
  }
}

/**
 * Get the campaign ID for a given map and validate membership.
 * Returns the campaignId for use in further authorization checks.
 */
async function assertMapAccess(
  userId: string,
  mapId: string,
): Promise<{ campaignId: string; isDm: boolean }> {
  const db = getDb();
  const map = await db.query.maps.findFirst({
    where: eq(maps.id, mapId),
  });

  if (!map) {
    throw new NotFoundError('Map not found');
  }

  // Check membership
  await assertCampaignMember(userId, map.campaignId);

  // Check if user is DM
  const campaign = await db.query.campaigns.findFirst({
    where: eq(campaigns.id, map.campaignId),
  });

  return {
    campaignId: map.campaignId,
    isDm: campaign?.dmUserId === userId,
  };
}

/**
 * Assert user is the DM for the map's campaign.
 */
async function assertMapDmAccess(userId: string, mapId: string): Promise<string> {
  const db = getDb();
  const map = await db.query.maps.findFirst({
    where: eq(maps.id, mapId),
  });

  if (!map) {
    throw new NotFoundError('Map not found');
  }

  await assertCampaignDm(userId, map.campaignId);
  return map.campaignId;
}

// ══════════════════════════════════════════════════════════════════════════
// MAP CRUD
// ══════════════════════════════════════════════════════════════════════════

/**
 * List all maps in a campaign. User must be a campaign member.
 */
export async function listMaps(userId: string, campaignId: string): Promise<MapListResponse> {
  const db = getDb();

  // Verify campaign exists and user has access
  const campaign = await db.query.campaigns.findFirst({
    where: eq(campaigns.id, campaignId),
  });

  if (!campaign) {
    throw new NotFoundError('Campaign not found');
  }

  await assertCampaignMember(userId, campaignId);

  const rows = await db
    .select()
    .from(maps)
    .where(eq(maps.campaignId, campaignId))
    .orderBy(maps.sortOrder);

  return { maps: rows.map(toMapDto) };
}

/**
 * Create a new map in a campaign. Only DM can create maps.
 */
export async function createMap(
  userId: string,
  campaignId: string,
  input: CreateMapInput,
): Promise<MapResponse> {
  const db = getDb();

  await assertCampaignDm(userId, campaignId);

  // Get next sort order
  const existing = await db.select().from(maps).where(eq(maps.campaignId, campaignId));
  const nextSortOrder = existing.length;

  const [map] = await db
    .insert(maps)
    .values({
      campaignId,
      name: input.name,
      imageUrl: input.imageUrl ?? null,
      gridWidth: input.gridWidth ?? 30,
      gridHeight: input.gridHeight ?? 30,
      gridCellPx: input.gridCellPx ?? 70,
      gridType: input.gridType ?? 'square',
      fogEnabled: input.fogEnabled ?? false,
      sortOrder: nextSortOrder,
      gridOffsetX: input.gridOffsetX ?? 0,
      gridOffsetY: input.gridOffsetY ?? 0,
    })
    .returning();

  if (!map) throw new Error('Failed to create map');

  return { map: toMapDto(map) };
}

/**
 * Get a map with all its entities. User must be a campaign member.
 */
export async function getMap(userId: string, mapId: string): Promise<MapDetailResponse> {
  const db = getDb();

  const { isDm } = await assertMapAccess(userId, mapId);

  const map = await db.query.maps.findFirst({
    where: eq(maps.id, mapId),
  });

  if (!map) {
    throw new NotFoundError('Map not found');
  }

  const tokens = await db.select().from(mapTokens).where(eq(mapTokens.mapId, mapId));

  const fogRegions = await db.select().from(mapFogRegions).where(eq(mapFogRegions.mapId, mapId));

  const walls = await db.select().from(mapWalls).where(eq(mapWalls.mapId, mapId));

  const lights = await db.select().from(lightSources).where(eq(lightSources.mapId, mapId));

  const terrain = await db.select().from(terrainZones).where(eq(terrainZones.mapId, mapId));

  // If not DM, filter out hidden tokens
  const visibleTokens = isDm ? tokens : tokens.filter((t) => t.visible);

  return {
    map: toMapDto(map),
    tokens: visibleTokens.map(toTokenDto),
    fogRegions: fogRegions.map(toFogRegionDto),
    walls: walls.map(toWallDto),
    lightSources: lights.map(toLightSourceDto),
    terrainZones: terrain.map(toTerrainZoneDto),
  };
}

/**
 * Update a map. Only DM can update.
 */
export async function updateMap(
  userId: string,
  mapId: string,
  input: UpdateMapInput,
): Promise<MapResponse> {
  const db = getDb();

  await assertMapDmAccess(userId, mapId);

  const [updated] = await db
    .update(maps)
    .set({
      ...(input.name !== undefined && { name: input.name }),
      ...(input.imageUrl !== undefined && { imageUrl: input.imageUrl }),
      ...(input.gridWidth !== undefined && { gridWidth: input.gridWidth }),
      ...(input.gridHeight !== undefined && { gridHeight: input.gridHeight }),
      ...(input.gridCellPx !== undefined && { gridCellPx: input.gridCellPx }),
      ...(input.gridCellFeet !== undefined && { gridCellFeet: input.gridCellFeet }),
      ...(input.gridType !== undefined && { gridType: input.gridType }),
      ...(input.fogEnabled !== undefined && { fogEnabled: input.fogEnabled }),
      ...(input.sortOrder !== undefined && { sortOrder: input.sortOrder }),
      ...(input.gridOffsetX !== undefined && { gridOffsetX: input.gridOffsetX }),
      ...(input.gridOffsetY !== undefined && { gridOffsetY: input.gridOffsetY }),
      ...(input.gridOpacity !== undefined && { gridOpacity: input.gridOpacity }),
      updatedAt: new Date(),
    })
    .where(eq(maps.id, mapId))
    .returning();

  if (!updated) throw new Error('Failed to update map');

  return { map: toMapDto(updated) };
}

/**
 * Delete a map. Only DM can delete. Cascades to all child entities.
 */
export async function deleteMap(userId: string, mapId: string): Promise<void> {
  const db = getDb();

  await assertMapDmAccess(userId, mapId);

  await db.delete(maps).where(eq(maps.id, mapId));
}

// ══════════════════════════════════════════════════════════════════════════
// TOKEN CRUD
// ══════════════════════════════════════════════════════════════════════════

/**
 * List all tokens on a map. User must be a campaign member.
 * Non-DMs only see visible tokens.
 */
export async function listTokens(userId: string, mapId: string): Promise<TokenListResponse> {
  const db = getDb();

  const { isDm } = await assertMapAccess(userId, mapId);

  const rows = await db
    .select()
    .from(mapTokens)
    .where(eq(mapTokens.mapId, mapId))
    .orderBy(mapTokens.zIndex);

  const visibleTokens = isDm ? rows : rows.filter((t) => t.visible);

  return { tokens: visibleTokens.map(toTokenDto) };
}

/**
 * Create a token on a map. Only DM can create tokens.
 */
export async function createToken(
  userId: string,
  mapId: string,
  input: CreateTokenInput,
): Promise<TokenResponse> {
  const db = getDb();

  await assertMapDmAccess(userId, mapId);

  const [token] = await db
    .insert(mapTokens)
    .values({
      mapId,
      characterId: input.characterId ?? null,
      tokenType: input.tokenType ?? 'npc',
      label: input.label,
      imageUrl: input.imageUrl ?? null,
      color: input.color ?? null,
      x: input.x,
      y: input.y,
      width: input.width ?? 1,
      height: input.height ?? 1,
      rotation: input.rotation ?? 0,
      visible: input.visible ?? true,
      bestiaryId: input.bestiaryId ?? null,
    })
    .returning();

  if (!token) throw new Error('Failed to create token');

  return { token: toTokenDto(token) };
}

/**
 * Get a single token. User must be a campaign member.
 */
export async function getToken(
  userId: string,
  mapId: string,
  tokenId: string,
): Promise<TokenResponse> {
  const db = getDb();

  const { isDm } = await assertMapAccess(userId, mapId);

  const token = await db.query.mapTokens.findFirst({
    where: and(eq(mapTokens.id, tokenId), eq(mapTokens.mapId, mapId)),
  });

  if (!token) {
    throw new NotFoundError('Token not found');
  }

  // Non-DMs cannot see hidden tokens
  if (!isDm && !token.visible) {
    throw new NotFoundError('Token not found');
  }

  return { token: toTokenDto(token) };
}

/**
 * Update a token.
 * DM can update any field on any token.
 * Players can update only `visionRange` on their own character's token.
 */
export async function updateToken(
  userId: string,
  mapId: string,
  tokenId: string,
  input: UpdateTokenInput,
): Promise<TokenResponse> {
  const db = getDb();

  const { isDm } = await assertMapAccess(userId, mapId);

  // Verify token exists and belongs to this map
  const existing = await db.query.mapTokens.findFirst({
    where: and(eq(mapTokens.id, tokenId), eq(mapTokens.mapId, mapId)),
  });

  if (!existing) {
    throw new NotFoundError('Token not found');
  }

  if (!isDm) {
    // Players may only update visionRange, and only on their own character's token.
    // Find the character linked to this user.
    const playerChar = await db.query.characters.findFirst({
      where: eq(characters.userId, userId),
    });
    const ownsToken = playerChar && existing.characterId === playerChar.id;
    if (!ownsToken) {
      throw new ForbiddenError('Only the DM can update this token');
    }
    // Restrict which fields a player can change.
    const allowedPlayerKeys: (keyof UpdateTokenInput)[] = ['visionRange'];
    const requestedKeys = Object.keys(input) as (keyof UpdateTokenInput)[];
    const forbidden = requestedKeys.filter((k) => !allowedPlayerKeys.includes(k));
    if (forbidden.length > 0) {
      throw new ForbiddenError(`Players may only update: ${allowedPlayerKeys.join(', ')}`);
    }
  }

  const [updated] = await db
    .update(mapTokens)
    .set({
      ...(input.label !== undefined && { label: input.label }),
      ...(input.imageUrl !== undefined && { imageUrl: input.imageUrl }),
      ...(input.color !== undefined && { color: input.color }),
      ...(input.x !== undefined && { x: input.x }),
      ...(input.y !== undefined && { y: input.y }),
      ...(input.width !== undefined && { width: input.width }),
      ...(input.height !== undefined && { height: input.height }),
      ...(input.rotation !== undefined && { rotation: input.rotation }),
      ...(input.visible !== undefined && { visible: input.visible }),
      ...(input.zIndex !== undefined && { zIndex: input.zIndex }),
      ...(input.conditions !== undefined && { conditions: input.conditions }),
      ...(input.visionRange !== undefined && { visionRange: input.visionRange }),
      ...(input.auras !== undefined && { auras: input.auras }),
      updatedAt: new Date(),
    })
    .where(eq(mapTokens.id, tokenId))
    .returning();

  if (!updated) throw new Error('Failed to update token');

  return { token: toTokenDto(updated) };
}

/**
 * Delete a token. Only DM can delete tokens.
 */
export async function deleteToken(userId: string, mapId: string, tokenId: string): Promise<void> {
  const db = getDb();

  await assertMapDmAccess(userId, mapId);

  // Verify token exists
  const existing = await db.query.mapTokens.findFirst({
    where: and(eq(mapTokens.id, tokenId), eq(mapTokens.mapId, mapId)),
  });

  if (!existing) {
    throw new NotFoundError('Token not found');
  }

  await db.delete(mapTokens).where(eq(mapTokens.id, tokenId));
}

// ══════════════════════════════════════════════════════════════════════════
// FOG REGION CRUD
// ══════════════════════════════════════════════════════════════════════════

/**
 * List all fog regions on a map. User must be a campaign member.
 */
export async function listFogRegions(
  userId: string,
  mapId: string,
): Promise<FogRegionListResponse> {
  const db = getDb();

  await assertMapAccess(userId, mapId);

  const rows = await db.select().from(mapFogRegions).where(eq(mapFogRegions.mapId, mapId));

  return { fogRegions: rows.map(toFogRegionDto) };
}

/**
 * Create a fog region. Only DM can create.
 */
export async function createFogRegion(
  userId: string,
  mapId: string,
  input: CreateFogRegionInput,
): Promise<FogRegionResponse> {
  const db = getDb();

  await assertMapDmAccess(userId, mapId);

  const [fogRegion] = await db
    .insert(mapFogRegions)
    .values({
      mapId,
      shape: input.shape,
      points: input.points,
      revealed: input.revealed ?? false,
    })
    .returning();

  if (!fogRegion) throw new Error('Failed to create fog region');

  return { fogRegion: toFogRegionDto(fogRegion) };
}

/**
 * Get a single fog region.
 */
export async function getFogRegion(
  userId: string,
  mapId: string,
  fogRegionId: string,
): Promise<FogRegionResponse> {
  const db = getDb();

  await assertMapAccess(userId, mapId);

  const fogRegion = await db.query.mapFogRegions.findFirst({
    where: and(eq(mapFogRegions.id, fogRegionId), eq(mapFogRegions.mapId, mapId)),
  });

  if (!fogRegion) {
    throw new NotFoundError('Fog region not found');
  }

  return { fogRegion: toFogRegionDto(fogRegion) };
}

/**
 * Update a fog region. Only DM can update.
 */
export async function updateFogRegion(
  userId: string,
  mapId: string,
  fogRegionId: string,
  input: UpdateFogRegionInput,
): Promise<FogRegionResponse> {
  const db = getDb();

  await assertMapDmAccess(userId, mapId);

  const existing = await db.query.mapFogRegions.findFirst({
    where: and(eq(mapFogRegions.id, fogRegionId), eq(mapFogRegions.mapId, mapId)),
  });

  if (!existing) {
    throw new NotFoundError('Fog region not found');
  }

  const [updated] = await db
    .update(mapFogRegions)
    .set({
      ...(input.points !== undefined && { points: input.points }),
      ...(input.revealed !== undefined && { revealed: input.revealed }),
      updatedAt: new Date(),
    })
    .where(eq(mapFogRegions.id, fogRegionId))
    .returning();

  if (!updated) throw new Error('Failed to update fog region');

  return { fogRegion: toFogRegionDto(updated) };
}

/**
 * Delete a fog region. Only DM can delete.
 */
export async function deleteFogRegion(
  userId: string,
  mapId: string,
  fogRegionId: string,
): Promise<void> {
  const db = getDb();

  await assertMapDmAccess(userId, mapId);

  const existing = await db.query.mapFogRegions.findFirst({
    where: and(eq(mapFogRegions.id, fogRegionId), eq(mapFogRegions.mapId, mapId)),
  });

  if (!existing) {
    throw new NotFoundError('Fog region not found');
  }

  await db.delete(mapFogRegions).where(eq(mapFogRegions.id, fogRegionId));
}

// ══════════════════════════════════════════════════════════════════════════
// WALL CRUD
// ══════════════════════════════════════════════════════════════════════════

/**
 * List all walls on a map. User must be a campaign member.
 */
export async function listWalls(userId: string, mapId: string): Promise<WallListResponse> {
  const db = getDb();

  await assertMapAccess(userId, mapId);

  const rows = await db.select().from(mapWalls).where(eq(mapWalls.mapId, mapId));

  return { walls: rows.map(toWallDto) };
}

/**
 * Create a wall segment. Only DM can create.
 */
export async function createWall(
  userId: string,
  mapId: string,
  input: CreateWallInput,
): Promise<WallResponse> {
  const db = getDb();

  await assertMapDmAccess(userId, mapId);

  const [wall] = await db
    .insert(mapWalls)
    .values({
      mapId,
      wallType: input.wallType ?? 'wall',
      doorState: input.doorState ?? null,
      startX: input.start.x,
      startY: input.start.y,
      endX: input.end.x,
      endY: input.end.y,
      blocksVision: input.blocksVision ?? true,
      blocksMovement: input.blocksMovement ?? true,
    })
    .returning();

  if (!wall) throw new Error('Failed to create wall');

  return { wall: toWallDto(wall) };
}

/**
 * Get a single wall.
 */
export async function getWall(
  userId: string,
  mapId: string,
  wallId: string,
): Promise<WallResponse> {
  const db = getDb();

  await assertMapAccess(userId, mapId);

  const wall = await db.query.mapWalls.findFirst({
    where: and(eq(mapWalls.id, wallId), eq(mapWalls.mapId, mapId)),
  });

  if (!wall) {
    throw new NotFoundError('Wall not found');
  }

  return { wall: toWallDto(wall) };
}

/**
 * Update a wall. Only DM can update.
 */
export async function updateWall(
  userId: string,
  mapId: string,
  wallId: string,
  input: UpdateWallInput,
): Promise<WallResponse> {
  const db = getDb();

  await assertMapDmAccess(userId, mapId);

  const existing = await db.query.mapWalls.findFirst({
    where: and(eq(mapWalls.id, wallId), eq(mapWalls.mapId, mapId)),
  });

  if (!existing) {
    throw new NotFoundError('Wall not found');
  }

  const [updated] = await db
    .update(mapWalls)
    .set({
      ...(input.wallType !== undefined && { wallType: input.wallType }),
      ...(input.doorState !== undefined && { doorState: input.doorState }),
      ...(input.start !== undefined && {
        startX: input.start.x,
        startY: input.start.y,
      }),
      ...(input.end !== undefined && {
        endX: input.end.x,
        endY: input.end.y,
      }),
      ...(input.blocksVision !== undefined && {
        blocksVision: input.blocksVision,
      }),
      ...(input.blocksMovement !== undefined && {
        blocksMovement: input.blocksMovement,
      }),
      updatedAt: new Date(),
    })
    .where(eq(mapWalls.id, wallId))
    .returning();

  if (!updated) throw new Error('Failed to update wall');

  return { wall: toWallDto(updated) };
}

/**
 * Delete a wall. Only DM can delete.
 */
export async function deleteWall(userId: string, mapId: string, wallId: string): Promise<void> {
  const db = getDb();

  await assertMapDmAccess(userId, mapId);

  const existing = await db.query.mapWalls.findFirst({
    where: and(eq(mapWalls.id, wallId), eq(mapWalls.mapId, mapId)),
  });

  if (!existing) {
    throw new NotFoundError('Wall not found');
  }

  await db.delete(mapWalls).where(eq(mapWalls.id, wallId));
}

// ══════════════════════════════════════════════════════════════════════════
// LIGHT SOURCE CRUD
// ══════════════════════════════════════════════════════════════════════════

/**
 * List all light sources on a map. User must be a campaign member.
 */
export async function listLightSources(
  userId: string,
  mapId: string,
): Promise<LightSourceListResponse> {
  const db = getDb();

  await assertMapAccess(userId, mapId);

  const rows = await db.select().from(lightSources).where(eq(lightSources.mapId, mapId));

  return { lightSources: rows.map(toLightSourceDto) };
}

/**
 * Create a light source. Only DM can create.
 */
export async function createLightSource(
  userId: string,
  mapId: string,
  input: CreateLightSourceInput,
): Promise<LightSourceResponse> {
  const db = getDb();

  await assertMapDmAccess(userId, mapId);

  const [lightSource] = await db
    .insert(lightSources)
    .values({
      mapId,
      tokenId: input.tokenId ?? null,
      lightType: input.lightType ?? 'bright',
      positionX: input.position.x,
      positionY: input.position.y,
      brightRadius: input.brightRadius ?? 20,
      dimRadius: input.dimRadius ?? 40,
      color: input.color ?? '#ffffff',
      intensity: input.intensity ?? 1,
    })
    .returning();

  if (!lightSource) throw new Error('Failed to create light source');

  return { lightSource: toLightSourceDto(lightSource) };
}

/**
 * Get a single light source.
 */
export async function getLightSource(
  userId: string,
  mapId: string,
  lightSourceId: string,
): Promise<LightSourceResponse> {
  const db = getDb();

  await assertMapAccess(userId, mapId);

  const lightSource = await db.query.lightSources.findFirst({
    where: and(eq(lightSources.id, lightSourceId), eq(lightSources.mapId, mapId)),
  });

  if (!lightSource) {
    throw new NotFoundError('Light source not found');
  }

  return { lightSource: toLightSourceDto(lightSource) };
}

/**
 * Update a light source. Only DM can update.
 */
export async function updateLightSource(
  userId: string,
  mapId: string,
  lightSourceId: string,
  input: UpdateLightSourceInput,
): Promise<LightSourceResponse> {
  const db = getDb();

  await assertMapDmAccess(userId, mapId);

  const existing = await db.query.lightSources.findFirst({
    where: and(eq(lightSources.id, lightSourceId), eq(lightSources.mapId, mapId)),
  });

  if (!existing) {
    throw new NotFoundError('Light source not found');
  }

  const [updated] = await db
    .update(lightSources)
    .set({
      ...(input.tokenId !== undefined && { tokenId: input.tokenId }),
      ...(input.lightType !== undefined && { lightType: input.lightType }),
      ...(input.position !== undefined && {
        positionX: input.position.x,
        positionY: input.position.y,
      }),
      ...(input.brightRadius !== undefined && {
        brightRadius: input.brightRadius,
      }),
      ...(input.dimRadius !== undefined && { dimRadius: input.dimRadius }),
      ...(input.color !== undefined && { color: input.color }),
      ...(input.intensity !== undefined && { intensity: input.intensity }),
      updatedAt: new Date(),
    })
    .where(eq(lightSources.id, lightSourceId))
    .returning();

  if (!updated) throw new Error('Failed to update light source');

  return { lightSource: toLightSourceDto(updated) };
}

/**
 * Delete a light source. Only DM can delete.
 */
export async function deleteLightSource(
  userId: string,
  mapId: string,
  lightSourceId: string,
): Promise<void> {
  const db = getDb();

  await assertMapDmAccess(userId, mapId);

  const existing = await db.query.lightSources.findFirst({
    where: and(eq(lightSources.id, lightSourceId), eq(lightSources.mapId, mapId)),
  });

  if (!existing) {
    throw new NotFoundError('Light source not found');
  }

  await db.delete(lightSources).where(eq(lightSources.id, lightSourceId));
}

// ══════════════════════════════════════════════════════════════════════════
// TERRAIN ZONE CRUD
// ══════════════════════════════════════════════════════════════════════════

/**
 * List all terrain zones on a map. User must be a campaign member.
 */
export async function listTerrainZones(
  userId: string,
  mapId: string,
): Promise<TerrainZoneListResponse> {
  const db = getDb();

  await assertMapAccess(userId, mapId);

  const rows = await db.select().from(terrainZones).where(eq(terrainZones.mapId, mapId));

  return { terrainZones: rows.map(toTerrainZoneDto) };
}

/**
 * Create a terrain zone. Only DM can create.
 */
export async function createTerrainZone(
  userId: string,
  mapId: string,
  input: CreateTerrainZoneInput,
): Promise<TerrainZoneResponse> {
  const db = getDb();

  await assertMapDmAccess(userId, mapId);

  const [terrainZone] = await db
    .insert(terrainZones)
    .values({
      mapId,
      shape: input.shape,
      points: input.points,
      difficulty: input.difficulty ?? 'normal',
      label: input.label ?? null,
      color: input.color ?? '#00ff00',
      opacity: input.opacity ?? 0.3,
    })
    .returning();

  if (!terrainZone) throw new Error('Failed to create terrain zone');

  return { terrainZone: toTerrainZoneDto(terrainZone) };
}

/**
 * Get a single terrain zone.
 */
export async function getTerrainZone(
  userId: string,
  mapId: string,
  terrainZoneId: string,
): Promise<TerrainZoneResponse> {
  const db = getDb();

  await assertMapAccess(userId, mapId);

  const terrainZone = await db.query.terrainZones.findFirst({
    where: and(eq(terrainZones.id, terrainZoneId), eq(terrainZones.mapId, mapId)),
  });

  if (!terrainZone) {
    throw new NotFoundError('Terrain zone not found');
  }

  return { terrainZone: toTerrainZoneDto(terrainZone) };
}

/**
 * Update a terrain zone. Only DM can update.
 */
export async function updateTerrainZone(
  userId: string,
  mapId: string,
  terrainZoneId: string,
  input: UpdateTerrainZoneInput,
): Promise<TerrainZoneResponse> {
  const db = getDb();

  await assertMapDmAccess(userId, mapId);

  const existing = await db.query.terrainZones.findFirst({
    where: and(eq(terrainZones.id, terrainZoneId), eq(terrainZones.mapId, mapId)),
  });

  if (!existing) {
    throw new NotFoundError('Terrain zone not found');
  }

  const [updated] = await db
    .update(terrainZones)
    .set({
      ...(input.points !== undefined && { points: input.points }),
      ...(input.difficulty !== undefined && { difficulty: input.difficulty }),
      ...(input.label !== undefined && { label: input.label }),
      ...(input.color !== undefined && { color: input.color }),
      ...(input.opacity !== undefined && { opacity: input.opacity }),
      updatedAt: new Date(),
    })
    .where(eq(terrainZones.id, terrainZoneId))
    .returning();

  if (!updated) throw new Error('Failed to update terrain zone');

  return { terrainZone: toTerrainZoneDto(updated) };
}

/**
 * Delete a terrain zone. Only DM can delete.
 */
export async function deleteTerrainZone(
  userId: string,
  mapId: string,
  terrainZoneId: string,
): Promise<void> {
  const db = getDb();

  await assertMapDmAccess(userId, mapId);

  const existing = await db.query.terrainZones.findFirst({
    where: and(eq(terrainZones.id, terrainZoneId), eq(terrainZones.mapId, mapId)),
  });

  if (!existing) {
    throw new NotFoundError('Terrain zone not found');
  }

  await db.delete(terrainZones).where(eq(terrainZones.id, terrainZoneId));
}
