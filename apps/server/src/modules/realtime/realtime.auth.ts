// ---------------------------------------------------------------------------
// Socket authorisation helpers — Milestone 4
// ---------------------------------------------------------------------------
// These functions check campaign/map membership and DM status via the DB,
// mirroring the guards used in the HTTP maps service.  They throw on
// permission failure so the caller can catch and emit an error event.

import { eq, and } from 'drizzle-orm';
import {
  getDb,
  campaigns,
  campaignPlayers,
  maps,
} from '../../db/index.js';

export class SocketAuthError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message);
    this.name = 'SocketAuthError';
  }
}

/**
 * Return the campaign row if the user is a member (DM or player).
 * Throws {@link SocketAuthError} on failure.
 */
export async function assertCampaignMember(
  userId: string,
  campaignId: string,
): Promise<{ dmUserId: string }> {
  const db = getDb();

  const campaign = await db.query.campaigns.findFirst({
    where: eq(campaigns.id, campaignId),
  });

  if (!campaign) {
    throw new SocketAuthError('CAMPAIGN_NOT_FOUND', 'Campaign not found');
  }

  // DM always has access
  if (campaign.dmUserId === userId) {
    return { dmUserId: campaign.dmUserId };
  }

  const player = await db.query.campaignPlayers.findFirst({
    where: and(
      eq(campaignPlayers.campaignId, campaignId),
      eq(campaignPlayers.userId, userId),
    ),
  });

  if (!player) {
    throw new SocketAuthError(
      'NOT_CAMPAIGN_MEMBER',
      'You are not a member of this campaign',
    );
  }

  return { dmUserId: campaign.dmUserId };
}

/**
 * Return campaign/DM info for a map. User must be a campaign member.
 * Throws {@link SocketAuthError} on failure.
 */
export async function assertMapMember(
  userId: string,
  mapId: string,
): Promise<{ campaignId: string; isDm: boolean }> {
  const db = getDb();

  const map = await db.query.maps.findFirst({
    where: eq(maps.id, mapId),
  });

  if (!map) {
    throw new SocketAuthError('MAP_NOT_FOUND', 'Map not found');
  }

  const { dmUserId } = await assertCampaignMember(userId, map.campaignId);

  return {
    campaignId: map.campaignId,
    isDm: dmUserId === userId,
  };
}

/**
 * Assert user is the DM for the campaign owning the map.
 * Throws {@link SocketAuthError} if not DM.
 */
export async function assertMapDm(
  userId: string,
  mapId: string,
): Promise<{ campaignId: string }> {
  const { campaignId, isDm } = await assertMapMember(userId, mapId);

  if (!isDm) {
    throw new SocketAuthError(
      'NOT_DM',
      'Only the Dungeon Master can perform this action',
    );
  }

  return { campaignId };
}

/**
 * Assert user is the DM of the given campaign.
 */
export async function assertCampaignDm(
  userId: string,
  campaignId: string,
): Promise<void> {
  const { dmUserId } = await assertCampaignMember(userId, campaignId);
  if (dmUserId !== userId) {
    throw new SocketAuthError(
      'NOT_DM',
      'Only the Dungeon Master can perform this action',
    );
  }
}
