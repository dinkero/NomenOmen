// ---------------------------------------------------------------------------
// Realtime / Chat / Dice Zod schemas — Milestones 3-4
// ---------------------------------------------------------------------------

import { z } from 'zod';
import {
  pointSchema,
  mapTokenEntitySchema,
  fogRegionEntitySchema,
  wallEntitySchema,
  lightSourceEntitySchema,
  terrainZoneEntitySchema,
} from './map.schema.js';

// ── Enum schemas ───────────────────────────────────────────────────────────

export const chatMessageTypeSchema = z.enum(['text', 'dice_roll', 'emote', 'system', 'whisper']);

// ── Dice schemas ───────────────────────────────────────────────────────────

export const dieGroupSchema = z.object({
  count: z.number().int().min(1),
  sides: z.number().int().min(1),
  results: z.array(z.number().int().min(1)),
  keptIndex: z.number().int().min(0).optional(),
});

export const diceRollResultSchema = z.object({
  expression: z.string(),
  dice: z.array(dieGroupSchema),
  modifier: z.number().int(),
  total: z.number().int(),
});

export const diceRollInputSchema = z.object({
  expression: z
    .string()
    .min(1, 'Dice expression is required')
    .max(100, 'Dice expression is too long'),
});

// ── Chat entity schema ─────────────────────────────────────────────────────

export const chatMessageEntitySchema = z.object({
  id: z.string().uuid(),
  campaignId: z.string().uuid(),
  mapId: z.string().uuid().nullable(),
  userId: z.string().uuid(),
  username: z.string(),
  type: chatMessageTypeSchema,
  content: z.string(),
  whisperTo: z.array(z.string().uuid()),
  diceRoll: diceRollResultSchema.nullable(),
  createdAt: z.string(),
  /** Client-supplied correlation ID echoed back for optimistic dedup. */
  pendingId: z.string().optional(),
});

// ── Presence schema ────────────────────────────────────────────────────────

export const presenceEntrySchema = z.object({
  userId: z.string().uuid(),
  username: z.string(),
  currentMapId: z.string().uuid().nullable(),
  lastSeen: z.string(),
});

// ── Client → Server event payload schemas ──────────────────────────────────

export const joinCampaignPayloadSchema = z.object({
  campaignId: z.string().uuid(),
});

export const leaveCampaignPayloadSchema = z.object({
  campaignId: z.string().uuid(),
});

export const joinMapPayloadSchema = z.object({
  mapId: z.string().uuid(),
});

export const leaveMapPayloadSchema = z.object({
  mapId: z.string().uuid(),
});

export const tokenMovePayloadSchema = z.object({
  mapId: z.string().uuid(),
  tokenId: z.string().uuid(),
  x: z.number().int().min(0),
  y: z.number().int().min(0),
});

export const chatMessagePayloadSchema = z.object({
  campaignId: z.string().uuid(),
  mapId: z.string().uuid().nullable(),
  type: chatMessageTypeSchema,
  content: z.string().min(1, 'Message content is required').max(2000, 'Message is too long'),
  whisperTo: z.array(z.string().uuid()).max(10).optional(),
  /** Client-generated correlation ID for optimistic dedup. Max 64 chars to limit abuse. */
  pendingId: z.string().max(64).optional(),
});

export const diceRollPayloadSchema = z.object({
  campaignId: z.string().uuid(),
  mapId: z.string().uuid().nullable(),
  expression: z
    .string()
    .min(1, 'Dice expression is required')
    .max(100, 'Dice expression is too long'),
});

/**
 * dice:result — Roller → server after animation completes.
 * messageId correlates to the pending roll stored on the server.
 *
 * `roll` is the physics-derived result from the roller's 3D animation.
 * When present the server uses these values (instead of its own pre-rolled
 * result) so that the dice:roll_chat broadcast shows the same numbers the
 * roller actually saw in the animation.  Optional for backwards-compat.
 */
export const diceResultPayloadSchema = z.object({
  messageId: z.string().uuid(),
  campaignId: z.string().uuid(),
  /** Optional physics-derived roll; overrides server result when present. */
  roll: diceRollResultSchema.optional(),
});

export const cursorMovePayloadSchema = z.object({
  mapId: z.string().uuid(),
  position: pointSchema,
});

export const mapPingPayloadSchema = z.object({
  mapId: z.string().uuid(),
  position: pointSchema,
  color: z.string().nullable().optional(),
});

// ── Server → Client broadcast schemas ──────────────────────────────────────

export const mapStatePayloadSchema = z.object({
  mapId: z.string().uuid(),
  tokens: z.array(mapTokenEntitySchema),
  fogRegions: z.array(fogRegionEntitySchema),
  walls: z.array(wallEntitySchema),
  lightSources: z.array(lightSourceEntitySchema),
  terrainZones: z.array(terrainZoneEntitySchema),
});

export const tokenCreatePayloadSchema = z.object({
  mapId: z.string().uuid(),
  token: mapTokenEntitySchema,
});

export const tokenUpdatePayloadSchema = z.object({
  mapId: z.string().uuid(),
  tokenId: z.string().uuid(),
  changes: mapTokenEntitySchema.partial(),
});

export const tokenDeletePayloadSchema = z.object({
  mapId: z.string().uuid(),
  tokenId: z.string().uuid(),
});

export const fogCreatePayloadSchema = z.object({
  mapId: z.string().uuid(),
  fogRegion: fogRegionEntitySchema,
});

export const fogUpdatePayloadSchema = z.object({
  mapId: z.string().uuid(),
  fogRegionId: z.string().uuid(),
  changes: fogRegionEntitySchema.partial(),
});

export const fogDeletePayloadSchema = z.object({
  mapId: z.string().uuid(),
  fogRegionId: z.string().uuid(),
});

export const wallCreatePayloadSchema = z.object({
  mapId: z.string().uuid(),
  wall: wallEntitySchema,
});

export const wallUpdatePayloadSchema = z.object({
  mapId: z.string().uuid(),
  wallId: z.string().uuid(),
  changes: wallEntitySchema.partial(),
});

export const wallDeletePayloadSchema = z.object({
  mapId: z.string().uuid(),
  wallId: z.string().uuid(),
});

export const lightCreatePayloadSchema = z.object({
  mapId: z.string().uuid(),
  lightSource: lightSourceEntitySchema,
});

export const lightUpdatePayloadSchema = z.object({
  mapId: z.string().uuid(),
  lightSourceId: z.string().uuid(),
  changes: lightSourceEntitySchema.partial(),
});

export const lightDeletePayloadSchema = z.object({
  mapId: z.string().uuid(),
  lightSourceId: z.string().uuid(),
});

export const terrainCreatePayloadSchema = z.object({
  mapId: z.string().uuid(),
  terrainZone: terrainZoneEntitySchema,
});

export const terrainUpdatePayloadSchema = z.object({
  mapId: z.string().uuid(),
  terrainZoneId: z.string().uuid(),
  changes: terrainZoneEntitySchema.partial(),
});

export const terrainDeletePayloadSchema = z.object({
  mapId: z.string().uuid(),
  terrainZoneId: z.string().uuid(),
});

export const chatMessageBroadcastSchema = z.object({
  message: chatMessageEntitySchema,
});

export const diceRollBroadcastSchema = z.object({
  message: chatMessageEntitySchema,
  roll: diceRollResultSchema,
});

export const cursorMoveBroadcastSchema = z.object({
  userId: z.string().uuid(),
  username: z.string(),
  mapId: z.string().uuid(),
  position: pointSchema,
});

export const presenceUpdatePayloadSchema = z.object({
  campaignId: z.string().uuid(),
  users: z.array(presenceEntrySchema),
});

export const wsErrorPayloadSchema = z.object({
  code: z.string(),
  message: z.string(),
});

// ── Campaign session broadcast schemas ────────────────────────────────────

export const mapChangePayloadSchema = z.object({
  campaignId: z.string().uuid(),
  mapId: z.string().uuid().nullable(),
});

// ── Initiative schemas ────────────────────────────────────────────────────

export const initiativeEntryPayloadSchema = z.object({
  tokenId: z.string().uuid(),
  label: z.string(),
  initiative: z.number().int(),
  isActive: z.boolean(),
  isPlayer: z.boolean(),
});

export const initiativeSetPayloadSchema = z.object({
  mapId: z.string().uuid(),
  entries: z.array(initiativeEntryPayloadSchema),
});

// ── Combat schemas ────────────────────────────────────────────────────────

export const combatStartPayloadSchema = z.object({
  mapId: z.string().uuid(),
});

export const combatEndPayloadSchema = z.object({
  mapId: z.string().uuid(),
});

// ── Token HP schemas ──────────────────────────────────────────────────────

export const tokenHpEntrySchema = z.object({
  current: z.number().int().min(0),
  max: z.number().int().min(0),
});

export const tokenHpUpdatePayloadSchema = z.object({
  mapId: z.string().uuid(),
  updates: z.record(z.string().uuid(), tokenHpEntrySchema),
});

export const campaignPlayersUpdatePayloadSchema = z.object({
  campaignId: z.string().uuid(),
  players: z.array(
    z.object({
      campaignId: z.string().uuid(),
      userId: z.string().uuid(),
      characterId: z.string().uuid().nullable(),
      role: z.enum(['dm', 'player']),
      joinedAt: z.string(),
      username: z.string().optional(),
    }),
  ),
});

// ── Game session schemas ──────────────────────────────────────────────────

export const sessionStartPayloadSchema = z.object({
  campaignId: z.string().uuid(),
});

export const sessionEndPayloadSchema = z.object({
  campaignId: z.string().uuid(),
});

// ── Rest schemas ───────────────────────────────────────────────────────────

export const longRestPayloadSchema = z.object({
  campaignId: z.string().uuid(),
});

export const shortRestPayloadSchema = z.object({
  campaignId: z.string().uuid(),
});

// ── Content Library payload schemas ────────────────────────────────────────

export const contentImportStartedPayloadSchema = z.object({
  campaignId: z.string().uuid(),
  sources: z.array(z.string()),
});

export const contentImportProgressPayloadSchema = z.object({
  campaignId: z.string().uuid(),
  source: z.string(),
  contentType: z.string(),
  processed: z.number().int().nonnegative(),
  total: z.number().int().nonnegative(),
});

export const contentImportCompletedPayloadSchema = z.object({
  campaignId: z.string().uuid(),
  source: z.string(),
  counts: z.record(z.number().int().nonnegative()),
});

export const contentSourceRemovedPayloadSchema = z.object({
  campaignId: z.string().uuid(),
  source: z.string(),
});

export const contentOverrideUpdatedPayloadSchema = z.object({
  campaignId: z.string().uuid(),
  contentId: z.string().uuid(),
  contentType: z.string(),
  name: z.string(),
});

// ── Combat engine schemas ──────────────────────────────────────────────────

export const combatAttackRollPayloadSchema = z.object({
  mapId: z.string().uuid(),
  attackerId: z.string(),
  targetId: z.string(),
  attackBonus: z.number().int(),
  damageExpression: z.string().min(1),
  damageType: z.string().min(1),
  advantageState: z.enum(['normal', 'advantage', 'disadvantage']),
  isCritical: z.boolean().optional(),
  weaponName: z.string().optional(),
});

export const combatDeathSaveRollPayloadSchema = z.object({
  mapId: z.string().uuid(),
  characterId: z.string(),
});

export const combatConcentrationSetPayloadSchema = z.object({
  mapId: z.string().uuid(),
  casterId: z.string(),
  spellName: z.string().min(1),
  spellId: z.string().optional(),
});

// ── Inferred types ─────────────────────────────────────────────────────────

export type ChatMessagePayloadSchema = z.infer<typeof chatMessagePayloadSchema>;
export type DiceRollPayloadSchema = z.infer<typeof diceRollPayloadSchema>;
export type DiceResultPayloadSchema = z.infer<typeof diceResultPayloadSchema>;
export type DiceRollInputSchema = z.infer<typeof diceRollInputSchema>;
export type JoinCampaignPayloadSchema = z.infer<typeof joinCampaignPayloadSchema>;
export type JoinMapPayloadSchema = z.infer<typeof joinMapPayloadSchema>;
export type TokenMovePayloadSchema = z.infer<typeof tokenMovePayloadSchema>;
export type CursorMovePayloadSchema = z.infer<typeof cursorMovePayloadSchema>;
export type MapChangePayloadSchema = z.infer<typeof mapChangePayloadSchema>;
export type CampaignPlayersUpdatePayloadSchema = z.infer<typeof campaignPlayersUpdatePayloadSchema>;
