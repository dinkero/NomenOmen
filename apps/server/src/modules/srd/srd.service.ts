// ---------------------------------------------------------------------------
// SRD service — Milestone 2
// Read-only reference data: spells, items, classes, races, backgrounds,
// feats, and conditions.
// ---------------------------------------------------------------------------

import { eq, ilike, and } from 'drizzle-orm';

import {
  getDb,
  srdSpells,
  srdItems,
  srdClasses,
  srdClassFeatures,
  srdSubclasses,
  srdRaces,
  srdBackgrounds,
  srdFeats,
  srdConditions,
  srdMonsters,
} from '../../db/index.js';
import { NotFoundError } from '../../utils/errors.js';

import type {
  SrdSpell,
  SrdItem,
  SrdClass,
  SrdSpellListResponse,
  SrdSpellResponse,
  SrdItemListResponse,
  SrdItemResponse,
  SrdClassListResponse,
  SrdClassResponse,
  SrdSpellQuerySchema,
  SrdItemQuerySchema,
  SrdMonster,
  SrdMonsterListResponse,
  SrdMonsterResponse,
  MonsterAction,
} from '@nomenomen/shared';

// ── DTO mappers ────────────────────────────────────────────────────────────

function toSrdSpellDto(row: typeof srdSpells.$inferSelect): SrdSpell {
  return {
    id: row.id,
    name: row.name,
    level: row.level,
    school: row.school ?? null,
    castingTime: row.castingTime ?? null,
    castingTimeType: row.castingTimeType,
    range: row.range ?? null,
    rangeFeet: row.rangeFeet ?? null,
    components: row.components ?? null,
    material: row.material ?? null,
    materialCost: row.materialCost ?? null,
    materialConsumed: row.materialConsumed,
    duration: row.duration ?? null,
    durationRounds: row.durationRounds ?? null,
    concentration: row.concentration,
    ritual: row.ritual,
    description: row.description ?? null,
    higherLevels: row.higherLevels ?? null,
    damage: row.damage ?? null,
    damageScaling: row.damageScaling ?? null,
    damageType: row.damageType ?? null,
    healing: row.healing ?? null,
    healingScaling: row.healingScaling ?? null,
    saveAbility: row.saveAbility ?? null,
    saveEffect: row.saveEffect ?? null,
    attackType: row.attackType ?? null,
    aoeShape: row.aoeShape ?? null,
    aoeSize: row.aoeSize ?? null,
    conditionsApplied: (row.conditionsApplied as string[]) ?? [],
    classes: (row.classes as string[]) ?? [],
    vfxCategory: row.vfxCategory ?? null,
    vfxData: row.vfxData ?? null,
    isSrd: row.isSrd,
    source: row.source ?? null,
  };
}

function toSrdItemDto(row: typeof srdItems.$inferSelect): SrdItem {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    rarity: row.rarity,
    description: row.description ?? null,
    weight: row.weight ?? null,
    cost: row.cost ?? null,
    requiresAttunement: row.requiresAttunement,
    attunementRequirement: row.attunementRequirement ?? null,
    properties: (row.properties as Record<string, unknown>) ?? {},
    damage: row.damage ?? null,
    damageType: row.damageType ?? null,
    isSrd: row.isSrd,
    isMagic: row.isMagic,
  };
}

function toSrdClassDto(row: typeof srdClasses.$inferSelect): SrdClass {
  return {
    id: row.id,
    name: row.name,
    hitDie: row.hitDie,
    primaryAbility: row.primaryAbility ?? null,
    savingThrowProficiencies: (row.savingThrowProficiencies as string[]) ?? [],
    armorProficiencies: (row.armorProficiencies as string[]) ?? [],
    weaponProficiencies: (row.weaponProficiencies as string[]) ?? [],
    toolProficiencies: (row.toolProficiencies as string[]) ?? [],
    skillChoices: (row.skillChoices as { choose: number; from: string[] } | null) ?? null,
    spellcastingAbility: row.spellcastingAbility ?? null,
    isSpellcaster: row.isSpellcaster,
    spellProgression: row.spellProgression,
    description: row.description ?? null,
  };
}

// ── Generic SRD entity type ────────────────────────────────────────────────

export interface SrdRace {
  id: string;
  name: string;
  size: string;
  speed: number;
  abilityBonuses: Record<string, number>;
  traits: unknown[];
  languages: string[];
  darkvision: number;
  subraces: unknown[];
  description: string | null;
}

export interface SrdBackground {
  id: string;
  name: string;
  skillProficiencies: string[];
  toolProficiencies: string[];
  languages: string[];
  equipment: unknown[];
  featureName: string | null;
  featureDescription: string | null;
  personalityTraits: string[];
  ideals: string[];
  bonds: string[];
  flaws: string[];
}

export interface SrdFeat {
  id: string;
  name: string;
  description: string | null;
  prerequisite: string | null;
  abilityIncrease: unknown | null;
  benefits: Record<string, unknown>;
}

export interface SrdCondition {
  id: string;
  name: string;
  description: string | null;
  effects: Record<string, unknown>;
}

function toSrdRaceDto(row: typeof srdRaces.$inferSelect): SrdRace {
  return {
    id: row.id,
    name: row.name,
    size: row.size,
    speed: row.speed,
    abilityBonuses: (row.abilityBonuses as Record<string, number>) ?? {},
    traits: (row.traits as unknown[]) ?? [],
    languages: (row.languages as string[]) ?? [],
    darkvision: row.darkvision,
    subraces: (row.subraces as unknown[]) ?? [],
    description: row.description ?? null,
  };
}

function toSrdBackgroundDto(row: typeof srdBackgrounds.$inferSelect): SrdBackground {
  return {
    id: row.id,
    name: row.name,
    skillProficiencies: (row.skillProficiencies as string[]) ?? [],
    toolProficiencies: (row.toolProficiencies as string[]) ?? [],
    languages: (row.languages as string[]) ?? [],
    equipment: (row.equipment as unknown[]) ?? [],
    featureName: row.featureName ?? null,
    featureDescription: row.featureDescription ?? null,
    personalityTraits: (row.personalityTraits as string[]) ?? [],
    ideals: (row.ideals as string[]) ?? [],
    bonds: (row.bonds as string[]) ?? [],
    flaws: (row.flaws as string[]) ?? [],
  };
}

function toSrdFeatDto(row: typeof srdFeats.$inferSelect): SrdFeat {
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? null,
    prerequisite: row.prerequisite ?? null,
    abilityIncrease: row.abilityIncrease ?? null,
    benefits: (row.benefits as Record<string, unknown>) ?? {},
  };
}

function toSrdConditionDto(row: typeof srdConditions.$inferSelect): SrdCondition {
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? null,
    effects: (row.effects as Record<string, unknown>) ?? {},
  };
}

// ── Spells ─────────────────────────────────────────────────────────────────

export async function listSpells(query: SrdSpellQuerySchema): Promise<SrdSpellListResponse> {
  const db = getDb();

  // Build WHERE conditions dynamically
  const whereConditions = [];
  if (query.search) whereConditions.push(ilike(srdSpells.name, `%${query.search}%`));
  if (query.level !== undefined) whereConditions.push(eq(srdSpells.level, query.level));
  if (query.school) whereConditions.push(ilike(srdSpells.school, `%${query.school}%`));
  if (query.concentration !== undefined)
    whereConditions.push(eq(srdSpells.concentration, query.concentration));
  if (query.ritual !== undefined) whereConditions.push(eq(srdSpells.ritual, query.ritual));

  const offset = (query.page - 1) * query.limit;

  const baseQuery =
    whereConditions.length > 0
      ? db
          .select()
          .from(srdSpells)
          .where(and(...whereConditions))
      : db.select().from(srdSpells);

  const rows = await baseQuery.limit(query.limit).offset(offset);

  // Count total (simplified — can be optimised with COUNT query if needed)
  const allRows =
    whereConditions.length > 0
      ? await db
          .select({ id: srdSpells.id })
          .from(srdSpells)
          .where(and(...whereConditions))
      : await db.select({ id: srdSpells.id }).from(srdSpells);

  // If class filter provided, filter in memory (JSON contains query varies by DB)
  let filtered = rows;
  if (query.class) {
    const className = query.class.toLowerCase();
    filtered = rows.filter((r) => {
      const classes = (r.classes as string[]) ?? [];
      return classes.some((c) => c.toLowerCase().includes(className));
    });
  }

  return {
    spells: filtered.map(toSrdSpellDto),
    total: allRows.length,
  };
}

export async function getSpell(spellId: string): Promise<SrdSpellResponse> {
  const db = getDb();
  const row = await db.query.srdSpells.findFirst({
    where: eq(srdSpells.id, spellId),
  });
  if (!row) throw new NotFoundError('Spell not found');
  return { spell: toSrdSpellDto(row) };
}

// ── Items ──────────────────────────────────────────────────────────────────

export async function listItems(query: SrdItemQuerySchema): Promise<SrdItemListResponse> {
  const db = getDb();

  const whereConditions = [];
  if (query.search) whereConditions.push(ilike(srdItems.name, `%${query.search}%`));
  if (query.type) whereConditions.push(ilike(srdItems.type, `%${query.type}%`));
  if (query.rarity) whereConditions.push(ilike(srdItems.rarity, `%${query.rarity}%`));

  const offset = (query.page - 1) * query.limit;

  const rows =
    whereConditions.length > 0
      ? await db
          .select()
          .from(srdItems)
          .where(and(...whereConditions))
          .limit(query.limit)
          .offset(offset)
      : await db.select().from(srdItems).limit(query.limit).offset(offset);

  const allRows =
    whereConditions.length > 0
      ? await db
          .select({ id: srdItems.id })
          .from(srdItems)
          .where(and(...whereConditions))
      : await db.select({ id: srdItems.id }).from(srdItems);

  return {
    items: rows.map(toSrdItemDto),
    total: allRows.length,
  };
}

export async function getItem(itemId: string): Promise<SrdItemResponse> {
  const db = getDb();
  const row = await db.query.srdItems.findFirst({
    where: eq(srdItems.id, itemId),
  });
  if (!row) throw new NotFoundError('Item not found');
  return { item: toSrdItemDto(row) };
}

// ── Classes ────────────────────────────────────────────────────────────────

export async function listClasses(): Promise<SrdClassListResponse> {
  const db = getDb();
  const rows = await db.select().from(srdClasses);
  return { classes: rows.map(toSrdClassDto) };
}

export async function getClass(classId: string): Promise<SrdClassResponse> {
  const db = getDb();
  const row = await db.query.srdClasses.findFirst({
    where: eq(srdClasses.id, classId),
  });
  if (!row) throw new NotFoundError('Class not found');
  return { srdClass: toSrdClassDto(row) };
}

// ── Subclasses ─────────────────────────────────────────────────────────────

export interface SrdSubclass {
  id: string;
  classId: string;
  name: string;
  description: string | null;
  subclassLevel: number;
}

function toSrdSubclassDto(row: typeof srdSubclasses.$inferSelect): SrdSubclass {
  return {
    id: row.id,
    classId: row.classId,
    name: row.name,
    description: row.description ?? null,
    subclassLevel: row.subclassLevel,
  };
}

/**
 * List all subclasses for a given SRD class ID.
 */
export async function listSubclasses(classId: string): Promise<{ subclasses: SrdSubclass[] }> {
  const db = getDb();
  const rows = await db
    .select()
    .from(srdSubclasses)
    .where(eq(srdSubclasses.classId, classId))
    .orderBy(srdSubclasses.name);
  return { subclasses: rows.map(toSrdSubclassDto) };
}

// ── Races ──────────────────────────────────────────────────────────────────

export async function listRaces(query?: { search?: string }): Promise<{ races: SrdRace[] }> {
  const db = getDb();

  const rows = query?.search
    ? await db
        .select()
        .from(srdRaces)
        .where(ilike(srdRaces.name, `%${query.search}%`))
    : await db.select().from(srdRaces);

  return { races: rows.map(toSrdRaceDto) };
}

export async function getRace(raceId: string): Promise<{ race: SrdRace }> {
  const db = getDb();
  const row = await db.query.srdRaces.findFirst({
    where: eq(srdRaces.id, raceId),
  });
  if (!row) throw new NotFoundError('Race not found');
  return { race: toSrdRaceDto(row) };
}

// ── Backgrounds ────────────────────────────────────────────────────────────

export async function listBackgrounds(query?: {
  search?: string;
}): Promise<{ backgrounds: SrdBackground[] }> {
  const db = getDb();

  const rows = query?.search
    ? await db
        .select()
        .from(srdBackgrounds)
        .where(ilike(srdBackgrounds.name, `%${query.search}%`))
    : await db.select().from(srdBackgrounds);

  return { backgrounds: rows.map(toSrdBackgroundDto) };
}

export async function getBackground(backgroundId: string): Promise<{ background: SrdBackground }> {
  const db = getDb();
  const row = await db.query.srdBackgrounds.findFirst({
    where: eq(srdBackgrounds.id, backgroundId),
  });
  if (!row) throw new NotFoundError('Background not found');
  return { background: toSrdBackgroundDto(row) };
}

// ── Feats ──────────────────────────────────────────────────────────────────

export async function listFeats(query?: { search?: string }): Promise<{ feats: SrdFeat[] }> {
  const db = getDb();

  const rows = query?.search
    ? await db
        .select()
        .from(srdFeats)
        .where(ilike(srdFeats.name, `%${query.search}%`))
    : await db.select().from(srdFeats);

  return { feats: rows.map(toSrdFeatDto) };
}

export async function getFeat(featId: string): Promise<{ feat: SrdFeat }> {
  const db = getDb();
  const row = await db.query.srdFeats.findFirst({
    where: eq(srdFeats.id, featId),
  });
  if (!row) throw new NotFoundError('Feat not found');
  return { feat: toSrdFeatDto(row) };
}

// ── Conditions ─────────────────────────────────────────────────────────────

export async function listConditions(query?: {
  search?: string;
}): Promise<{ conditions: SrdCondition[] }> {
  const db = getDb();

  const rows = query?.search
    ? await db
        .select()
        .from(srdConditions)
        .where(ilike(srdConditions.name, `%${query.search}%`))
    : await db.select().from(srdConditions);

  return { conditions: rows.map(toSrdConditionDto) };
}

export async function getCondition(conditionId: string): Promise<{ condition: SrdCondition }> {
  const db = getDb();
  const row = await db.query.srdConditions.findFirst({
    where: eq(srdConditions.id, conditionId),
  });
  if (!row) throw new NotFoundError('Condition not found');
  return { condition: toSrdConditionDto(row) };
}

// ── Class Features ──────────────────────────────────────────────────────────

export interface SrdClassFeature {
  id: string;
  classId: string;
  subclassName: string | null;
  name: string;
  level: number;
  description: string | null;
  hasUses: boolean;
  usesFormula: string | null;
  recharge: string;
}

function toSrdClassFeatureDto(row: typeof srdClassFeatures.$inferSelect): SrdClassFeature {
  return {
    id: row.id,
    classId: row.classId,
    subclassName: row.subclassName ?? null,
    name: row.name,
    level: row.level,
    description: row.description ?? null,
    hasUses: row.hasUses,
    usesFormula: row.usesFormula ?? null,
    recharge: row.recharge,
  };
}

/**
 * Return all class features for a given SRD class, optionally filtered to
 * features first unlocked at a specific level (for the level-up wizard).
 */
export async function listClassFeatures(
  classId: string,
  opts?: { level?: number },
): Promise<{ features: SrdClassFeature[] }> {
  const db = getDb();

  const whereConditions: ReturnType<typeof eq>[] = [eq(srdClassFeatures.classId, classId)];
  if (opts?.level !== undefined) {
    whereConditions.push(eq(srdClassFeatures.level, opts.level));
  }

  const rows = await db
    .select()
    .from(srdClassFeatures)
    .where(and(...whereConditions))
    .orderBy(srdClassFeatures.level, srdClassFeatures.name);

  return { features: rows.map(toSrdClassFeatureDto) };
}

// ── Monsters ────────────────────────────────────────────────────────────────

function toSrdMonsterDto(row: typeof srdMonsters.$inferSelect): SrdMonster {
  return {
    id: row.id,
    name: row.name,
    source: row.source,
    cr: row.cr,
    type: row.type,
    size: row.size,
    alignment: row.alignment ?? null,
    ac: row.ac,
    acNotes: row.acNotes ?? null,
    hpAverage: row.hpAverage,
    hpFormula: row.hpFormula ?? null,
    speed: (row.speed as Record<string, number>) ?? { walk: 30 },
    str: row.str,
    dex: row.dex,
    con: row.con,
    int: row.int,
    wis: row.wis,
    cha: row.cha,
    savingThrows: (row.savingThrows as Record<string, number>) ?? {},
    skills: (row.skills as Record<string, number>) ?? {},
    damageResistances: (row.damageResistances as string[]) ?? [],
    damageImmunities: (row.damageImmunities as string[]) ?? [],
    conditionImmunities: (row.conditionImmunities as string[]) ?? [],
    senses: row.senses ?? null,
    languages: row.languages ?? null,
    traits: (row.traits as MonsterAction[]) ?? [],
    actions: (row.actions as MonsterAction[]) ?? [],
    bonusActions: (row.bonusActions as MonsterAction[]) ?? [],
    reactions: (row.reactions as MonsterAction[]) ?? [],
    legendaryActions: (row.legendaryActions as MonsterAction[]) ?? [],
    isSrd: row.isSrd,
    portraitUrl: row.portraitUrl ?? null,
  };
}

export interface SrdMonsterQuerySchema {
  search?: string;
  cr?: string;
  type?: string;
  page?: number;
  limit?: number;
}

export async function listMonsters(
  query: SrdMonsterQuerySchema,
): Promise<SrdMonsterListResponse> {
  const db = getDb();
  const { search, cr, type, page = 1, limit = 20 } = query;

  // Build conditions
  const conditions = [];
  if (search) conditions.push(ilike(srdMonsters.name, `%${search}%`));
  if (cr) conditions.push(eq(srdMonsters.cr, cr));
  if (type) conditions.push(ilike(srdMonsters.type, `%${type}%`));

  const rows = await db
    .select()
    .from(srdMonsters)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(srdMonsters.name)
    .limit(limit)
    .offset((page - 1) * limit);

  // Count total
  const allRows = await db
    .select({ id: srdMonsters.id })
    .from(srdMonsters)
    .where(conditions.length > 0 ? and(...conditions) : undefined);

  return {
    monsters: rows.map(toSrdMonsterDto),
    total: allRows.length,
  };
}

export async function getMonster(id: string): Promise<SrdMonsterResponse> {
  const db = getDb();
  const row = await db.query.srdMonsters.findFirst({
    where: eq(srdMonsters.id, id),
  });
  if (!row) throw new NotFoundError('Monster not found');
  return { monster: toSrdMonsterDto(row) };
}
