// ---------------------------------------------------------------------------
// Campaigns service — Milestone 1
// ---------------------------------------------------------------------------

import { eq, and, or, sql } from 'drizzle-orm';
import { nanoid } from 'nanoid';

import { getDb, campaigns, campaignPlayers, users } from '../../db/index.js';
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
} from '@baldur/shared';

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
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toCampaignPlayerDto(
  row: typeof campaignPlayers.$inferSelect,
): CampaignPlayer {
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
export async function listCampaigns(
  userId: string,
): Promise<CampaignListResponse> {
  const db = getDb();

  // Subquery: campaign IDs where user is a member
  const memberCampaignIds = db
    .select({ campaignId: campaignPlayers.campaignId })
    .from(campaignPlayers)
    .where(eq(campaignPlayers.userId, userId));

  const rows = await db
    .select()
    .from(campaigns)
    .where(
      or(
        eq(campaigns.dmUserId, userId),
        sql`${campaigns.id} IN ${memberCampaignIds}`,
      ),
    )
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

  // Get players
  const players = await db
    .select()
    .from(campaignPlayers)
    .where(eq(campaignPlayers.campaignId, campaignId));

  return {
    campaign: toCampaignDto(campaign),
    players: players.map(toCampaignPlayerDto),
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
 * Delete a campaign. Only the DM can delete. Cascades to players.
 */
export async function deleteCampaign(
  userId: string,
  campaignId: string,
): Promise<void> {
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

  await db.delete(campaigns).where(eq(campaigns.id, campaignId));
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
    where: and(
      eq(campaignPlayers.campaignId, campaignId),
      eq(campaignPlayers.userId, userId),
    ),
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

  const players = await db
    .select()
    .from(campaignPlayers)
    .where(eq(campaignPlayers.campaignId, campaignId));

  return { players: players.map(toCampaignPlayerDto) };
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
      and(
        eq(campaignPlayers.campaignId, campaignId),
        eq(campaignPlayers.userId, targetUserId),
      ),
    );
}

// ── Internal helpers ───────────────────────────────────────────────────────

async function assertCampaignMember(
  userId: string,
  campaignId: string,
): Promise<void> {
  const db = getDb();

  const member = await db.query.campaignPlayers.findFirst({
    where: and(
      eq(campaignPlayers.campaignId, campaignId),
      eq(campaignPlayers.userId, userId),
    ),
  });

  if (!member) {
    throw new ForbiddenError('You are not a member of this campaign');
  }
}
