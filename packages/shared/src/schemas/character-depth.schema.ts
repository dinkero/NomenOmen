// ---------------------------------------------------------------------------
// Character depth Zod schemas — Milestone 2
// Covers skills, spells, spell slots, resources, currencies, features,
// items, attacks, and proficiencies.
// ---------------------------------------------------------------------------

import { z } from 'zod';
import { SKILL_NAMES } from '../constants/skills.js';
import { RECHARGE_TYPES } from '../constants/rest.js';
import { CURRENCY_TYPES } from '../constants/currencies.js';
import { SPELL_SOURCES } from '../constants/spells.js';

// ── Reusable primitives ────────────────────────────────────────────────────

const rechargeTypeSchema = z.enum(RECHARGE_TYPES);
const actionTypeSchema = z.enum(['action', 'bonus_action', 'reaction', 'passive'] as const);
const spellSourceSchema = z.enum(SPELL_SOURCES);

// ── Skills ─────────────────────────────────────────────────────────────────

export const skillNameSchema = z.enum(SKILL_NAMES);

export const characterSkillEntitySchema = z.object({
  characterId: z.string().uuid(),
  skillName: skillNameSchema,
  proficient: z.boolean(),
  expertise: z.boolean(),
});

export const upsertSkillsSchema = z.object({
  skills: z
    .array(
      z.object({
        skillName: skillNameSchema,
        proficient: z.boolean().default(false),
        expertise: z.boolean().default(false),
      }),
    )
    .min(1, 'At least one skill must be provided'),
});

// ── Spells ─────────────────────────────────────────────────────────────────

export const characterSpellEntitySchema = z.object({
  id: z.string().uuid(),
  characterId: z.string().uuid(),
  spellId: z.string().uuid(),
  known: z.boolean(),
  inSpellbook: z.boolean(),
  prepared: z.boolean(),
  alwaysPrepared: z.boolean(),
  source: spellSourceSchema.nullable(),
  sourceClassId: z.string().uuid().nullable(),
});

export const addSpellSchema = z.object({
  spellId: z.string().uuid(),
  known: z.boolean().default(false),
  inSpellbook: z.boolean().default(false),
  prepared: z.boolean().default(false),
  alwaysPrepared: z.boolean().default(false),
  source: spellSourceSchema.optional(),
  sourceClassId: z.string().uuid().optional(),
});

export const updateSpellSchema = z.object({
  known: z.boolean().optional(),
  inSpellbook: z.boolean().optional(),
  prepared: z.boolean().optional(),
  alwaysPrepared: z.boolean().optional(),
});

// ── Spell slots ────────────────────────────────────────────────────────────

export const characterSpellSlotEntitySchema = z.object({
  characterId: z.string().uuid(),
  slotLevel: z.number().int().min(1).max(9),
  total: z.number().int().min(0),
  used: z.number().int().min(0),
});

export const updateSpellSlotSchema = z.object({
  slotLevel: z.number().int().min(1).max(9),
  used: z.number().int().min(0),
});

export const spellSlotStatusSchema = characterSpellSlotEntitySchema.extend({
  remaining: z.number().int().min(0),
});

// ── Resources ──────────────────────────────────────────────────────────────

export const characterResourceEntitySchema = z.object({
  id: z.string().uuid(),
  characterId: z.string().uuid(),
  name: z.string().min(1).max(100),
  current: z.number().int().min(0),
  max: z.number().int().min(0),
  recharge: rechargeTypeSchema,
  source: z.string().max(100).nullable(),
});

export const createResourceSchema = z.object({
  name: z.string().min(1).max(100),
  current: z.number().int().min(0).default(0),
  max: z.number().int().min(1),
  recharge: rechargeTypeSchema,
  source: z.string().max(100).optional(),
});

export const updateResourceSchema = z.object({
  current: z.number().int().min(0).optional(),
  max: z.number().int().min(1).optional(),
  recharge: rechargeTypeSchema.optional(),
});

// ── Currencies ─────────────────────────────────────────────────────────────

export const characterCurrenciesEntitySchema = z.object({
  characterId: z.string().uuid(),
  copper: z.number().int().min(0),
  silver: z.number().int().min(0),
  electrum: z.number().int().min(0),
  gold: z.number().int().min(0),
  platinum: z.number().int().min(0),
});

export const updateCurrenciesSchema = z
  .object(
    Object.fromEntries(
      CURRENCY_TYPES.map((c) => [c, z.number().int().min(0).optional()]),
    ) as Record<(typeof CURRENCY_TYPES)[number], z.ZodOptional<z.ZodNumber>>,
  )
  .refine((obj) => Object.values(obj).some((v) => v !== undefined), {
    message: 'At least one currency field must be provided',
  });

// ── Features ───────────────────────────────────────────────────────────────

// Source is a free-form string (e.g. "class", "race", "Fighter 5", "Tavern Brawler feat")
const featureSourceSchema = z.string().max(100);

export const characterFeatureEntitySchema = z.object({
  id: z.string().uuid(),
  characterId: z.string().uuid(),
  name: z.string().min(1).max(255),
  description: z.string().nullable(),
  source: featureSourceSchema.nullable(),
  usesMax: z.number().int().min(0).nullable(),
  usesRemaining: z.number().int().min(0).nullable(),
  recharge: rechargeTypeSchema,
});

export const createFeatureSchema = z.object({
  name: z.string().min(1).max(255),
  description: z.string().optional(),
  source: featureSourceSchema.optional(),
  usesMax: z.number().int().min(1).optional(),
  recharge: rechargeTypeSchema.default('none'),
  actionType: actionTypeSchema.optional(),
});

export const updateFeatureSchema = z.object({
  usesRemaining: z.number().int().min(0).optional(),
  usesMax: z.number().int().min(1).optional(),
  description: z.string().optional(),
  recharge: rechargeTypeSchema.optional(),
  source: featureSourceSchema.optional(),
  actionType: actionTypeSchema.nullable().optional(),
});

// ── Items ──────────────────────────────────────────────────────────────────

export const characterItemEntitySchema = z.object({
  id: z.string().uuid(),
  characterId: z.string().uuid(),
  itemId: z.string().uuid().nullable(),
  customName: z.string().max(255).nullable(),
  quantity: z.number().int().min(0),
  equipped: z.boolean(),
  attuned: z.boolean(),
  notes: z.string().nullable(),
});

export const addItemSchema = z.object({
  itemId: z.string().uuid().optional(),
  customName: z.string().max(255).optional(),
  quantity: z.number().int().min(1).default(1),
  equipped: z.boolean().default(false),
  attuned: z.boolean().default(false),
  notes: z.string().optional(),
});

export const updateItemSchema = z.object({
  customName: z.string().max(255).optional(),
  quantity: z.number().int().min(0).optional(),
  equipped: z.boolean().optional(),
  attuned: z.boolean().optional(),
  notes: z.string().optional(),
});

// ── Attacks ────────────────────────────────────────────────────────────────

const attackTypeSchema = z.enum(['melee_weapon', 'ranged_weapon', 'melee_spell', 'ranged_spell']);

const attackAbilitySchema = z.enum(['str', 'dex', 'con', 'int', 'wis', 'cha']);

export const characterAttackEntitySchema = z.object({
  id: z.string().uuid(),
  characterId: z.string().uuid(),
  name: z.string().min(1).max(255),
  itemId: z.string().uuid().nullable(),
  attackType: attackTypeSchema,
  ability: attackAbilitySchema,
  proficient: z.boolean(),
  magicBonus: z.number().int(),
  damageDice: z.string().max(50).nullable(),
  damageType: z.string().max(50).nullable(),
  damageAbility: attackAbilitySchema.or(z.literal('none')),
  reachRange: z.string().max(100).nullable(),
  properties: z.record(z.unknown()),
  notes: z.string().nullable(),
});

export const createAttackSchema = z.object({
  name: z.string().min(1).max(255),
  itemId: z.string().uuid().optional(),
  attackType: attackTypeSchema.default('melee_weapon'),
  ability: attackAbilitySchema.default('str'),
  proficient: z.boolean().default(true),
  magicBonus: z.number().int().default(0),
  damageDice: z.string().max(50).optional(),
  damageType: z.string().max(50).optional(),
  damageAbility: attackAbilitySchema.or(z.literal('none')).default('str'),
  reachRange: z.string().max(100).optional(),
  properties: z.record(z.unknown()).default({}),
  notes: z.string().optional(),
});

export const updateAttackSchema = createAttackSchema.omit({ itemId: true }).partial();

// ── Proficiencies ──────────────────────────────────────────────────────────

const proficiencyTypeSchema = z.enum(['weapon', 'armor', 'tool', 'language', 'other']);

export const characterProficiencyEntitySchema = z.object({
  id: z.string().uuid(),
  characterId: z.string().uuid(),
  type: proficiencyTypeSchema,
  name: z.string().min(1).max(100),
  source: z.string().max(100).nullable(),
});

export const addProficiencySchema = z.object({
  type: proficiencyTypeSchema,
  name: z.string().min(1).max(100),
  source: z.string().max(100).optional(),
});

// ── SRD entity schemas ─────────────────────────────────────────────────────

export const srdSpellEntitySchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  level: z.number().int().min(0).max(9),
  school: z.string().nullable(),
  castingTime: z.string().nullable(),
  castingTimeType: z.string(),
  range: z.string().nullable(),
  rangeFeet: z.number().int().nullable(),
  components: z.string().nullable(),
  material: z.string().nullable(),
  materialCost: z.number().int().nullable(),
  materialConsumed: z.boolean(),
  duration: z.string().nullable(),
  durationRounds: z.number().int().nullable(),
  concentration: z.boolean(),
  ritual: z.boolean(),
  description: z.string().nullable(),
  higherLevels: z.string().nullable(),
  damage: z.string().nullable(),
  damageScaling: z.unknown().nullable(),
  damageType: z.string().nullable(),
  healing: z.string().nullable(),
  healingScaling: z.unknown().nullable(),
  saveAbility: z.string().nullable(),
  saveEffect: z.string().nullable(),
  attackType: z.string().nullable(),
  aoeShape: z.string().nullable(),
  aoeSize: z.number().int().nullable(),
  conditionsApplied: z.array(z.string()),
  classes: z.array(z.string()),
  vfxCategory: z.string().nullable(),
  vfxData: z.unknown().nullable(),
  isSrd: z.boolean(),
  source: z.string().nullable(),
});

export const srdItemEntitySchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  type: z.string(),
  rarity: z.string(),
  description: z.string().nullable(),
  weight: z.number().nullable(),
  cost: z.string().nullable(),
  requiresAttunement: z.boolean(),
  attunementRequirement: z.string().nullable(),
  properties: z.record(z.unknown()),
  damage: z.string().nullable(),
  damageType: z.string().nullable(),
  isSrd: z.boolean(),
  isMagic: z.boolean(),
});

export const srdClassEntitySchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  hitDie: z.number().int(),
  primaryAbility: z.string().nullable(),
  savingThrowProficiencies: z.array(z.string()),
  armorProficiencies: z.array(z.string()),
  weaponProficiencies: z.array(z.string()),
  toolProficiencies: z.array(z.string()),
  skillChoices: z.object({ choose: z.number().int(), from: z.array(z.string()) }).nullable(),
  spellcastingAbility: z.string().nullable(),
  isSpellcaster: z.boolean(),
  spellProgression: z.string(),
  description: z.string().nullable(),
});

// ── Response schemas ───────────────────────────────────────────────────────

export const srdSpellListResponseSchema = z.object({
  spells: z.array(srdSpellEntitySchema),
  total: z.number().int().min(0),
});

export const srdSpellResponseSchema = z.object({
  spell: srdSpellEntitySchema,
});

export const srdItemListResponseSchema = z.object({
  items: z.array(srdItemEntitySchema),
  total: z.number().int().min(0),
});

export const srdItemResponseSchema = z.object({
  item: srdItemEntitySchema,
});

export const srdClassListResponseSchema = z.object({
  classes: z.array(srdClassEntitySchema),
});

export const srdClassResponseSchema = z.object({
  srdClass: srdClassEntitySchema,
});

/** Query params for SRD spell search. */
export const srdSpellQuerySchema = z.object({
  level: z.coerce.number().int().min(0).max(9).optional(),
  school: z.string().optional(),
  class: z.string().optional(),
  concentration: z.coerce.boolean().optional(),
  ritual: z.coerce.boolean().optional(),
  search: z.string().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  // Raised to 1000 so the HUD can fetch the full spell list in one request
  limit: z.coerce.number().int().min(1).max(1000).default(50),
});

/** Query params for SRD item search. */
export const srdItemQuerySchema = z.object({
  type: z.string().optional(),
  rarity: z.string().optional(),
  search: z.string().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(1000).default(50),
});

// ── Inferred types ─────────────────────────────────────────────────────────

export type SkillNameSchema = z.infer<typeof skillNameSchema>;
export type UpsertSkillsSchema = z.infer<typeof upsertSkillsSchema>;
export type AddSpellSchema = z.infer<typeof addSpellSchema>;
export type UpdateSpellSchema = z.infer<typeof updateSpellSchema>;
export type UpdateSpellSlotSchema = z.infer<typeof updateSpellSlotSchema>;
export type CreateResourceSchema = z.infer<typeof createResourceSchema>;
export type UpdateResourceSchema = z.infer<typeof updateResourceSchema>;
export type UpdateCurrenciesSchema = z.infer<typeof updateCurrenciesSchema>;
export type CreateFeatureSchema = z.infer<typeof createFeatureSchema>;
export type UpdateFeatureSchema = z.infer<typeof updateFeatureSchema>;
export type AddItemSchema = z.infer<typeof addItemSchema>;
export type UpdateItemSchema = z.infer<typeof updateItemSchema>;
export type CreateAttackSchema = z.infer<typeof createAttackSchema>;
export type UpdateAttackSchema = z.infer<typeof updateAttackSchema>;
export type AddProficiencySchema = z.infer<typeof addProficiencySchema>;
export type SrdSpellQuerySchema = z.infer<typeof srdSpellQuerySchema>;
export type SrdItemQuerySchema = z.infer<typeof srdItemQuerySchema>;
