// ---------------------------------------------------------------------------
// Campaign domain types — Milestone 1
// ---------------------------------------------------------------------------

/** Campaign status enum (stored as TEXT in Postgres). */
export type CampaignStatus = 'active' | 'paused' | 'completed';

/** Leveling mode for the campaign. */
export type LevelingMode = 'xp' | 'milestone';

/** Role a user holds within a campaign. */
export type CampaignRole = 'dm' | 'player';

// ── Domain entities ────────────────────────────────────────────────────────

export interface Campaign {
  id: string;
  name: string;
  description: string | null;
  dmUserId: string;
  inviteCode: string;
  status: CampaignStatus;
  settings: Record<string, unknown>;
  levelingMode: LevelingMode;
  /** The map currently active for the campaign session (null = no map active). */
  activeMapId: string | null;
  createdAt: string; // ISO-8601
  updatedAt: string; // ISO-8601
}

export interface CampaignPlayer {
  campaignId: string;
  userId: string;
  characterId: string | null;
  role: CampaignRole;
  joinedAt: string; // ISO-8601
  /** Joined from the users table when fetching player lists. */
  username?: string;
  /** Joined from the characters table when fetching player lists. */
  characterName?: string | null;
  /** Character portrait URL (joined from characters table). Null when no portrait set. */
  portraitUrl?: string | null;
}

// ── CRUD DTOs ──────────────────────────────────────────────────────────────

export interface CreateCampaignInput {
  name: string;
  description?: string;
}

export interface UpdateCampaignInput {
  name?: string;
  description?: string;
  status?: CampaignStatus;
}

/** Input for transferring DM ownership to another campaign member. */
export interface TransferDmInput {
  newDmUserId: string;
}

/** Input for setting the active map for a campaign session. */
export interface SetActiveMapInput {
  /** Map UUID to set as active, or null to clear the active map. */
  mapId: string | null;
}

/** Input for assigning a character to the current player's campaign slot. */
export interface AssignCharacterInput {
  /** Character UUID to assign, or null to clear the assignment. */
  characterId: string | null;
}

export interface JoinCampaignInput {
  inviteCode: string;
}

// ── API responses ──────────────────────────────────────────────────────────

export interface CampaignResponse {
  campaign: Campaign;
}

export interface CampaignDetailResponse {
  campaign: Campaign;
  players: CampaignPlayer[];
}

export interface CampaignListResponse {
  campaigns: Campaign[];
}

export interface CampaignPlayersResponse {
  players: CampaignPlayer[];
}

export interface CampaignPlayerResponse {
  campaignPlayer: CampaignPlayer;
}
