// ---------------------------------------------------------------------------
// Campaigns service — Milestone 1
// ---------------------------------------------------------------------------

import { eq, and, or, sql } from 'drizzle-orm';
import { nanoid } from 'nanoid';

import {
  getDb,
  campaigns,
  campaignPlayers,
  users,
  characters,
  maps,
  mapTokens,
  mapFogRegions,
  mapWalls,
  lightSources,
  terrainZones,
} from '../../db/index.js';
import {
  NotFoundError,
  ForbiddenError,
  BadRequestError,
  ConflictError,
} from '../../utils/errors.js';

import type {
  Campaign,
  CampaignPlayer,
  CampaignResponse,
  CampaignDetailResponse,
  CampaignListResponse,
  CampaignPlayersResponse,
  CampaignPlayerResponse,
  CreateCampaignInput,
  UpdateCampaignInput,
  CampaignStatus,
  LevelingMode,
  CampaignRole,
  TransferDmInput,
  SetActiveMapInput,
  AssignCharacterInput,
} from '@nomenomen/shared';

// ── Helpers ────────────────────────────────────────────────────────────────

function toCampaignDto(row: typeof campaigns.$inferSelect): Campaign {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    dmUserId: row.dmUserId,
    inviteCode: row.inviteCode,
    status: row.status as CampaignStatus,
    settings: (row.settings ?? {}) as Record<string, unknown>,
    levelingMode: row.levelingMode as LevelingMode,
    activeMapId: row.activeMapId ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toCampaignPlayerDto(row: typeof campaignPlayers.$inferSelect): CampaignPlayer {
  return {
    campaignId: row.campaignId,
    userId: row.userId,
    characterId: row.characterId,
    role: row.role as CampaignRole,
    joinedAt: row.joinedAt.toISOString(),
  };
}

// ── Service functions ──────────────────────────────────────────────────────

/**
 * List all campaigns where the user is DM or player.
 */
export async function listCampaigns(userId: string): Promise<CampaignListResponse> {
  const db = getDb();

  // Subquery: campaign IDs where user is a member
  const memberCampaignIds = db
    .select({ campaignId: campaignPlayers.campaignId })
    .from(campaignPlayers)
    .where(eq(campaignPlayers.userId, userId));

  const rows = await db
    .select()
    .from(campaigns)
    .where(or(eq(campaigns.dmUserId, userId), sql`${campaigns.id} IN ${memberCampaignIds}`))
    .orderBy(campaigns.createdAt);

  return { campaigns: rows.map(toCampaignDto) };
}

/**
 * Create a new campaign. The creator becomes the DM.
 */
export async function createCampaign(
  userId: string,
  input: CreateCampaignInput,
): Promise<CampaignResponse> {
  const db = getDb();

  const inviteCode = nanoid(10);

  const [campaign] = await db
    .insert(campaigns)
    .values({
      name: input.name,
      description: input.description ?? null,
      dmUserId: userId,
      inviteCode,
    })
    .returning();

  if (!campaign) throw new Error('Failed to create campaign');

  // Add DM as a campaign player with role 'dm'
  await db.insert(campaignPlayers).values({
    campaignId: campaign.id,
    userId,
    role: 'dm',
  });

  return { campaign: toCampaignDto(campaign) };
}

/**
 * Get a campaign by ID. User must be a member.
 */
export async function getCampaign(
  userId: string,
  campaignId: string,
): Promise<CampaignDetailResponse> {
  const db = getDb();

  const campaign = await db.query.campaigns.findFirst({
    where: eq(campaigns.id, campaignId),
  });

  if (!campaign) {
    throw new NotFoundError('Campaign not found');
  }

  // Check membership
  await assertCampaignMember(userId, campaignId);

  // Get players joined with users for username and characters for character name + portrait
  const playerRows = await db
    .select({
      campaignId: campaignPlayers.campaignId,
      userId: campaignPlayers.userId,
      characterId: campaignPlayers.characterId,
      role: campaignPlayers.role,
      joinedAt: campaignPlayers.joinedAt,
      username: users.username,
      characterName: characters.name,
      portraitUrl: characters.portraitUrl,
    })
    .from(campaignPlayers)
    .innerJoin(users, eq(campaignPlayers.userId, users.id))
    .leftJoin(characters, eq(campaignPlayers.characterId, characters.id))
    .where(eq(campaignPlayers.campaignId, campaignId));

  const mappedPlayers: CampaignPlayer[] = playerRows.map((p) => ({
    campaignId: p.campaignId,
    userId: p.userId,
    characterId: p.characterId,
    role: p.role as CampaignRole,
    joinedAt: p.joinedAt.toISOString(),
    username: p.username,
    characterName: p.characterName ?? null,
    portraitUrl: p.portraitUrl ?? null,
  }));

  // Ensure the DM always appears in the player list even if not in campaign_players
  // (can happen with seeded campaigns that bypass the createCampaign flow)
  const dmAlreadyListed = mappedPlayers.some((p) => p.userId === campaign.dmUserId);
  if (!dmAlreadyListed) {
    const dmUser = await db.query.users.findFirst({
      where: eq(users.id, campaign.dmUserId),
      columns: { username: true },
    });
    if (dmUser) {
      mappedPlayers.unshift({
        campaignId,
        userId: campaign.dmUserId,
        characterId: null,
        role: 'dm',
        joinedAt: campaign.createdAt.toISOString(),
        username: dmUser.username,
        characterName: null,
        portraitUrl: null,
      });
    }
  }

  return {
    campaign: toCampaignDto(campaign),
    players: mappedPlayers,
  };
}

/**
 * Update a campaign. Only the DM can update.
 */
export async function updateCampaign(
  userId: string,
  campaignId: string,
  input: UpdateCampaignInput,
): Promise<CampaignResponse> {
  const db = getDb();

  const campaign = await db.query.campaigns.findFirst({
    where: eq(campaigns.id, campaignId),
  });

  if (!campaign) {
    throw new NotFoundError('Campaign not found');
  }

  if (campaign.dmUserId !== userId) {
    throw new ForbiddenError('Only the DM can update this campaign');
  }

  const [updated] = await db
    .update(campaigns)
    .set({
      ...(input.name !== undefined && { name: input.name }),
      ...(input.description !== undefined && { description: input.description }),
      ...(input.status !== undefined && { status: input.status }),
      updatedAt: new Date(),
    })
    .where(eq(campaigns.id, campaignId))
    .returning();

  if (!updated) throw new Error('Failed to update campaign');

  return { campaign: toCampaignDto(updated) };
}

/**
 * Delete a campaign. Only the DM can delete.
 * Manually deletes all child records to handle cases where DB CASCADE
 * constraints weren't applied (e.g. after a manual migration fix).
 */
export async function deleteCampaign(userId: string, campaignId: string): Promise<void> {
  const db = getDb();

  const campaign = await db.query.campaigns.findFirst({
    where: eq(campaigns.id, campaignId),
  });

  if (!campaign) {
    throw new NotFoundError('Campaign not found');
  }

  if (campaign.dmUserId !== userId) {
    throw new ForbiddenError('Only the DM can delete this campaign');
  }

  // Delete in dependency order inside a transaction to avoid partial deletes
  // (in case DB cascade constraints weren't fully applied by migration)
  await db.transaction(async (tx) => {
    // First get all map IDs for this campaign
    const campaignMaps = await tx
      .select({ id: maps.id })
      .from(maps)
      .where(eq(maps.campaignId, campaignId));

    for (const map of campaignMaps) {
      await tx.delete(mapTokens).where(eq(mapTokens.mapId, map.id));
      await tx.delete(mapFogRegions).where(eq(mapFogRegions.mapId, map.id));
      await tx.delete(mapWalls).where(eq(mapWalls.mapId, map.id));
      await tx.delete(lightSources).where(eq(lightSources.mapId, map.id));
      await tx.delete(terrainZones).where(eq(terrainZones.mapId, map.id));
    }

    await tx.delete(maps).where(eq(maps.campaignId, campaignId));
    await tx.delete(campaignPlayers).where(eq(campaignPlayers.campaignId, campaignId));
    await tx.delete(campaigns).where(eq(campaigns.id, campaignId));
  });
}

/**
 * Join a campaign using only an invite code (no campaignId required).
 */
export async function joinCampaignByCode(
  userId: string,
  inviteCode: string,
): Promise<CampaignPlayerResponse> {
  const db = getDb();

  const campaign = await db.query.campaigns.findFirst({
    where: eq(campaigns.inviteCode, inviteCode),
  });

  if (!campaign) {
    throw new NotFoundError('Invalid invite code — campaign not found');
  }

  return joinCampaign(userId, campaign.id, inviteCode);
}

/**
 * Join a campaign using an invite code.
 */
export async function joinCampaign(
  userId: string,
  campaignId: string,
  inviteCode: string,
): Promise<CampaignPlayerResponse> {
  const db = getDb();

  const campaign = await db.query.campaigns.findFirst({
    where: eq(campaigns.id, campaignId),
  });

  if (!campaign) {
    throw new NotFoundError('Campaign not found');
  }

  if (campaign.inviteCode !== inviteCode) {
    throw new BadRequestError('Invalid invite code');
  }

  // Check if already a member
  const existing = await db.query.campaignPlayers.findFirst({
    where: and(eq(campaignPlayers.campaignId, campaignId), eq(campaignPlayers.userId, userId)),
  });

  if (existing) {
    throw new ConflictError('Already a member of this campaign');
  }

  const [player] = await db
    .insert(campaignPlayers)
    .values({
      campaignId,
      userId,
      role: 'player',
    })
    .returning();

  if (!player) throw new Error('Failed to join campaign');

  return { campaignPlayer: toCampaignPlayerDto(player) };
}

/**
 * Get all players in a campaign. User must be a member.
 */
export async function getCampaignPlayers(
  userId: string,
  campaignId: string,
): Promise<CampaignPlayersResponse> {
  const db = getDb();

  // Check campaign exists and user is a member
  await assertCampaignMember(userId, campaignId);

  // Join with users for username and characters for character name + portrait
  const playerRows = await db
    .select({
      campaignId: campaignPlayers.campaignId,
      userId: campaignPlayers.userId,
      characterId: campaignPlayers.characterId,
      role: campaignPlayers.role,
      joinedAt: campaignPlayers.joinedAt,
      username: users.username,
      characterName: characters.name,
      portraitUrl: characters.portraitUrl,
    })
    .from(campaignPlayers)
    .innerJoin(users, eq(campaignPlayers.userId, users.id))
    .leftJoin(characters, eq(campaignPlayers.characterId, characters.id))
    .where(eq(campaignPlayers.campaignId, campaignId));

  const playersDto = playerRows.map((p) => ({
    campaignId: p.campaignId,
    userId: p.userId,
    characterId: p.characterId,
    role: p.role as CampaignRole,
    joinedAt: p.joinedAt.toISOString(),
    username: p.username,
    characterName: p.characterName ?? null,
    portraitUrl: p.portraitUrl ?? null,
  }));

  return { players: playersDto };
}

/**
 * Remove a player from a campaign. DM only. Cannot remove self.
 */
export async function removePlayer(
  userId: string,
  campaignId: string,
  targetUserId: string,
): Promise<void> {
  const db = getDb();

  const campaign = await db.query.campaigns.findFirst({
    where: eq(campaigns.id, campaignId),
  });

  if (!campaign) {
    throw new NotFoundError('Campaign not found');
  }

  if (campaign.dmUserId !== userId) {
    throw new ForbiddenError('Only the DM can remove players');
  }

  if (targetUserId === userId) {
    throw new BadRequestError('Cannot remove yourself from the campaign');
  }

  const player = await db.query.campaignPlayers.findFirst({
    where: and(
      eq(campaignPlayers.campaignId, campaignId),
      eq(campaignPlayers.userId, targetUserId),
    ),
  });

  if (!player) {
    throw new NotFoundError('Player not found in this campaign');
  }

  await db
    .delete(campaignPlayers)
    .where(
      and(eq(campaignPlayers.campaignId, campaignId), eq(campaignPlayers.userId, targetUserId)),
    );
}

/**
 * Transfer DM role to another campaign member.
 * Only the current DM can invoke this.
 * - Updates campaigns.dmUserId
 * - Flips the campaignPlayers.role for both old and new DM
 */
export async function transferDm(
  userId: string,
  campaignId: string,
  input: TransferDmInput,
): Promise<CampaignResponse> {
  const db = getDb();

  const campaign = await db.query.campaigns.findFirst({
    where: eq(campaigns.id, campaignId),
  });

  if (!campaign) {
    throw new NotFoundError('Campaign not found');
  }

  if (campaign.dmUserId !== userId) {
    throw new ForbiddenError('Only the current DM can transfer ownership');
  }

  if (input.newDmUserId === userId) {
    throw new BadRequestError('You are already the DM');
  }

  // Verify the target user is a campaign member
  const targetPlayer = await db.query.campaignPlayers.findFirst({
    where: and(
      eq(campaignPlayers.campaignId, campaignId),
      eq(campaignPlayers.userId, input.newDmUserId),
    ),
  });

  if (!targetPlayer) {
    throw new NotFoundError('Target user is not a member of this campaign');
  }

  // Perform the transfer atomically: update campaign DM + swap roles
  const updated = await db.transaction(async (tx) => {
    // 1. Update the campaigns table
    const [row] = await tx
      .update(campaigns)
      .set({ dmUserId: input.newDmUserId, updatedAt: new Date() })
      .where(eq(campaigns.id, campaignId))
      .returning();

    if (!row) throw new Error('Failed to transfer DM ownership');

    // 2. Demote old DM → player
    await tx
      .update(campaignPlayers)
      .set({ role: 'player' })
      .where(and(eq(campaignPlayers.campaignId, campaignId), eq(campaignPlayers.userId, userId)));

    // 3. Promote new DM
    await tx
      .update(campaignPlayers)
      .set({ role: 'dm' })
      .where(
        and(
          eq(campaignPlayers.campaignId, campaignId),
          eq(campaignPlayers.userId, input.newDmUserId),
        ),
      );

    return row;
  });

  return { campaign: toCampaignDto(updated) };
}

/**
 * Set (or clear) the active map for a campaign session.
 * Only the DM can perform this action.
 * - Validates that the map belongs to the campaign (if mapId provided)
 * - Updates campaigns.activeMapId
 */
export async function setActiveMap(
  userId: string,
  campaignId: string,
  input: SetActiveMapInput,
): Promise<CampaignResponse> {
  const db = getDb();

  const campaign = await db.query.campaigns.findFirst({
    where: eq(campaigns.id, campaignId),
  });

  if (!campaign) {
    throw new NotFoundError('Campaign not found');
  }

  if (campaign.dmUserId !== userId) {
    throw new ForbiddenError('Only the DM can change the active map');
  }

  if (input.mapId !== null) {
    // Verify the map exists and belongs to this campaign
    const map = await db.query.maps.findFirst({
      where: eq(maps.id, input.mapId),
    });

    if (!map) {
      throw new NotFoundError('Map not found');
    }

    if (map.campaignId !== campaignId) {
      throw new ForbiddenError('Map does not belong to this campaign');
    }
  }

  const [updated] = await db
    .update(campaigns)
    .set({ activeMapId: input.mapId, updatedAt: new Date() })
    .where(eq(campaigns.id, campaignId))
    .returning();

  if (!updated) throw new Error('Failed to update active map');

  return { campaign: toCampaignDto(updated) };
}

/**
 * Assign (or clear) the character for the current user's campaign player slot.
 * Any campaign member can call this for themselves.
 */
export async function assignCharacter(
  userId: string,
  campaignId: string,
  input: AssignCharacterInput,
): Promise<CampaignPlayerResponse> {
  const db = getDb();

  // Verify the user is a member of this campaign
  const playerRecord = await db.query.campaignPlayers.findFirst({
    where: and(eq(campaignPlayers.campaignId, campaignId), eq(campaignPlayers.userId, userId)),
  });

  if (!playerRecord) {
    throw new ForbiddenError('You are not a member of this campaign');
  }

  if (input.characterId !== null) {
    // Verify the character exists and belongs to this user
    const character = await db.query.characters.findFirst({
      where: eq(characters.id, input.characterId),
    });

    if (!character) {
      throw new NotFoundError('Character not found');
    }

    if (character.userId !== userId) {
      throw new ForbiddenError('You do not own this character');
    }
  }

  const [updated] = await db
    .update(campaignPlayers)
    .set({ characterId: input.characterId })
    .where(and(eq(campaignPlayers.campaignId, campaignId), eq(campaignPlayers.userId, userId)))
    .returning();

  if (!updated) throw new Error('Failed to update character assignment');

  return {
    campaignPlayer: {
      campaignId: updated.campaignId,
      userId: updated.userId,
      characterId: updated.characterId,
      role: updated.role as CampaignRole,
      joinedAt: updated.joinedAt.toISOString(),
    },
  };
}

// ── Internal helpers ───────────────────────────────────────────────────────

async function assertCampaignMember(userId: string, campaignId: string): Promise<void> {
  const db = getDb();

  // DM is always a member — check dmUserId first to avoid an extra query
  const campaign = await db.query.campaigns.findFirst({
    where: eq(campaigns.id, campaignId),
    columns: { dmUserId: true },
  });
  if (campaign?.dmUserId === userId) return;

  const member = await db.query.campaignPlayers.findFirst({
    where: and(eq(campaignPlayers.campaignId, campaignId), eq(campaignPlayers.userId, userId)),
  });

  if (!member) {
    throw new ForbiddenError('You are not a member of this campaign');
  }
}
