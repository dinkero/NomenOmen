// ---------------------------------------------------------------------------
// Campaign Zod schemas — Milestone 1
// ---------------------------------------------------------------------------

import { z } from 'zod';

// ── Enum schemas ───────────────────────────────────────────────────────────

export const campaignStatusSchema = z.enum(['active', 'paused', 'completed']);
export const levelingModeSchema = z.enum(['xp', 'milestone']);
export const campaignRoleSchema = z.enum(['dm', 'player']);

// ── Request schemas ────────────────────────────────────────────────────────

export const createCampaignSchema = z.object({
  name: z
    .string()
    .min(1, 'Campaign name is required')
    .max(255, 'Campaign name must be at most 255 characters'),
  description: z
    .string()
    .max(5000, 'Description must be at most 5000 characters')
    .optional(),
});

export const updateCampaignSchema = z.object({
  name: z
    .string()
    .min(1, 'Campaign name is required')
    .max(255, 'Campaign name must be at most 255 characters')
    .optional(),
  description: z
    .string()
    .max(5000, 'Description must be at most 5000 characters')
    .optional(),
  status: campaignStatusSchema.optional(),
});

/** Request body for transferring DM ownership. */
export const transferDmSchema = z.object({
  newDmUserId: z.string().uuid('newDmUserId must be a valid UUID'),
});

/** Request body for setting the campaign's active map. */
export const setActiveMapSchema = z.object({
  mapId: z.string().uuid('mapId must be a valid UUID').nullable(),
});

/** Request body for assigning a character to the current player's campaign slot. */
export const assignCharacterSchema = z.object({
  characterId: z.string().uuid('characterId must be a valid UUID').nullable(),
});

export const joinCampaignSchema = z.object({
  inviteCode: z
    .string()
    .min(1, 'Invite code is required')
    .max(20, 'Invite code must be at most 20 characters'),
});

// ── Inferred types ─────────────────────────────────────────────────────────

export type CreateCampaignSchema = z.infer<typeof createCampaignSchema>;
export type UpdateCampaignSchema = z.infer<typeof updateCampaignSchema>;
export type JoinCampaignSchema = z.infer<typeof joinCampaignSchema>;
export type TransferDmSchema = z.infer<typeof transferDmSchema>;
export type SetActiveMapSchema = z.infer<typeof setActiveMapSchema>;
export type AssignCharacterSchema = z.infer<typeof assignCharacterSchema>;

// ── Response schemas ───────────────────────────────────────────────────────

export const campaignEntitySchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  description: z.string().nullable(),
  dmUserId: z.string().uuid(),
  inviteCode: z.string(),
  status: campaignStatusSchema,
  settings: z.record(z.unknown()),
  levelingMode: levelingModeSchema,
  /** Currently active map for the campaign session (null = none). */
  activeMapId: z.string().uuid().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const campaignPlayerEntitySchema = z.object({
  campaignId: z.string().uuid(),
  userId: z.string().uuid(),
  characterId: z.string().uuid().nullable(),
  role: campaignRoleSchema,
  joinedAt: z.string(),
  username: z.string().optional(),
  characterName: z.string().nullable().optional(),
});

export const campaignResponseSchema = z.object({
  campaign: campaignEntitySchema,
});

export const campaignDetailResponseSchema = z.object({
  campaign: campaignEntitySchema,
  players: z.array(campaignPlayerEntitySchema),
});

export const campaignListResponseSchema = z.object({
  campaigns: z.array(campaignEntitySchema),
});

export const campaignPlayersResponseSchema = z.object({
  players: z.array(campaignPlayerEntitySchema),
});

export const campaignPlayerResponseSchema = z.object({
  campaignPlayer: campaignPlayerEntitySchema,
});
