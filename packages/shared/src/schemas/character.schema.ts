// ---------------------------------------------------------------------------
// Character Zod schemas — Milestone 1
// ---------------------------------------------------------------------------

import { z } from 'zod';
import {
  MIN_ABILITY_SCORE,
  MAX_ABILITY_SCORE,
  DEFAULT_ABILITY_SCORE,
} from '../constants/ability-scores.js';

// ── Enum schemas ───────────────────────────────────────────────────────────

export const characterSourceSchema = z.enum(['manual', 'pdf_import']);

// ── Reusable sub-schemas ───────────────────────────────────────────────────

const abilityScoreValue = z.number().int().min(MIN_ABILITY_SCORE).max(MAX_ABILITY_SCORE);

/** Full ability score set (all six required). */
export const abilityScoresSchema = z.object({
  strength: abilityScoreValue.default(DEFAULT_ABILITY_SCORE),
  dexterity: abilityScoreValue.default(DEFAULT_ABILITY_SCORE),
  constitution: abilityScoreValue.default(DEFAULT_ABILITY_SCORE),
  intelligence: abilityScoreValue.default(DEFAULT_ABILITY_SCORE),
  wisdom: abilityScoreValue.default(DEFAULT_ABILITY_SCORE),
  charisma: abilityScoreValue.default(DEFAULT_ABILITY_SCORE),
});

/** Partial ability scores (for update). */
export const partialAbilityScoresSchema = abilityScoresSchema.partial();

/** Save proficiency flags. */
export const saveProficienciesSchema = z.object({
  strengthSaveProficient: z.boolean().default(false),
  dexteritySaveProficient: z.boolean().default(false),
  constitutionSaveProficient: z.boolean().default(false),
  intelligenceSaveProficient: z.boolean().default(false),
  wisdomSaveProficient: z.boolean().default(false),
  charismaSaveProficient: z.boolean().default(false),
});

export const speedMapSchema = z.object({
  walk: z.number().int().min(0),
  fly: z.number().int().min(0).optional(),
  swim: z.number().int().min(0).optional(),
  climb: z.number().int().min(0).optional(),
  burrow: z.number().int().min(0).optional(),
});

// ── Request schemas ────────────────────────────────────────────────────────

export const createCharacterSchema = z.object({
  name: z
    .string()
    .min(1, 'Character name is required')
    .max(255, 'Character name must be at most 255 characters'),
  race: z.string().max(100).optional(),
  subrace: z.string().max(100).optional(),
  background: z.string().max(100).optional(),
  alignment: z.string().max(50).optional(),
  className: z.string().max(100).optional(),
  subclassName: z.string().max(100).optional(),
  abilityScores: abilityScoresSchema.optional(),
});

export const updateCharacterSchema = z.object({
  name: z
    .string()
    .min(1, 'Character name is required')
    .max(255, 'Character name must be at most 255 characters')
    .optional(),
  race: z.string().max(100).optional(),
  subrace: z.string().max(100).optional(),
  background: z.string().max(100).optional(),
  alignment: z.string().max(50).optional(),
  level: z.number().int().min(1).max(20).optional(),
  experiencePoints: z.number().int().min(0).optional(),
  hitPointsMax: z.number().int().min(0).optional(),
  hitPointsCurrent: z.number().int().optional(),
  hitPointsTemp: z.number().int().min(0).optional(),
  armorClass: z.number().int().min(0).optional(),
  speed: speedMapSchema.optional(),
  initiativeBonus: z.number().int().optional(),
  proficiencyBonus: z.number().int().min(0).optional(),
  inspiration: z.boolean().optional(),
  deathSaveSuccesses: z.number().int().min(0).max(3).optional(),
  deathSaveFailures: z.number().int().min(0).max(3).optional(),
  heroicInspiration: z.boolean().optional(),
  resistances: z.array(z.string()).optional(),
  vulnerabilities: z.array(z.string()).optional(),
  immunities: z.array(z.string()).optional(),
  notes: z.string().optional(),
  /** Portrait as a data URL (base64) or external URL. Null clears it. */
  portraitUrl: z.string().nullable().optional(),
  abilityScores: partialAbilityScoresSchema.optional(),
  saveProficiencies: saveProficienciesSchema.partial().optional(),
});

// ── Inferred types ─────────────────────────────────────────────────────────

export type CreateCharacterSchema = z.infer<typeof createCharacterSchema>;
export type UpdateCharacterSchema = z.infer<typeof updateCharacterSchema>;
export type AbilityScoresSchema = z.infer<typeof abilityScoresSchema>;

// ── Response schemas ───────────────────────────────────────────────────────

export const characterEntitySchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  name: z.string(),
  race: z.string().nullable(),
  subrace: z.string().nullable(),
  background: z.string().nullable(),
  alignment: z.string().nullable(),
  level: z.number().int(),
  experiencePoints: z.number().int(),
  hitPointsMax: z.number().int(),
  hitPointsCurrent: z.number().int(),
  hitPointsTemp: z.number().int(),
  armorClass: z.number().int(),
  speed: speedMapSchema,
  initiativeBonus: z.number().int(),
  proficiencyBonus: z.number().int(),
  inspiration: z.boolean(),
  portraitUrl: z.string().nullable(),
  notes: z.string().nullable(),
  source: characterSourceSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const characterAbilityScoresEntitySchema = z
  .object({
    characterId: z.string().uuid(),
  })
  .merge(abilityScoresSchema)
  .merge(saveProficienciesSchema);

export const characterClassEntitySchema = z.object({
  id: z.string().uuid(),
  characterId: z.string().uuid(),
  className: z.string(),
  subclassName: z.string().nullable(),
  level: z.number().int(),
  isPrimary: z.boolean(),
});

export const characterDetailResponseSchema = z.object({
  character: characterEntitySchema,
  abilityScores: characterAbilityScoresEntitySchema,
  classes: z.array(characterClassEntitySchema),
});

export const characterResponseSchema = z.object({
  character: characterEntitySchema,
});

export const characterListResponseSchema = z.object({
  characters: z.array(characterEntitySchema),
});
