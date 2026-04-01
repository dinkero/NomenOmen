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
  email?: string;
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
