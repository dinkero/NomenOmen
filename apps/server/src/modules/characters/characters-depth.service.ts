// ---------------------------------------------------------------------------
// Characters depth service — Milestone 2
// Covers: spellbook, cast-spell, attacks, hotbar (stub), level-up,
//         short-rest, long-rest, and full character detail.
// ---------------------------------------------------------------------------

import { eq, and } from 'drizzle-orm';

import {
  getDb,
  characters,
  characterAbilityScores,
  characterClasses,
  characterSkills,
  characterSpells,
  characterSpellSlots,
  characterResources,
  characterCurrencies,
  characterFeatures,
  characterItems,
  characterAttacks,
  characterProficiencies,
  srdSpells,
  srdItems,
  srdClasses,
  campaignPlayers,
} from '../../db/index.js';
import { NotFoundError, ForbiddenError, BadRequestError } from '../../utils/errors.js';
import {
  applyLongRest,
  applyShortRest,
  recoverHitDiceAfterLongRest,
  meetsMulticlassPrerequisite,
  getClassProficiencies,
} from '@nomenomen/shared';

import type {
  CharacterSpell,
  CharacterSpellSlot,
  CharacterResource,
  CharacterCurrencies,
  CharacterFeature,
  CharacterItem,
  CharacterAttack,
  CharacterProficiency,
  CharacterSkill,
  CharacterFullDetailResponse,
  AddSpellInput,
  UpdateSpellInput,
  UpdateSpellSlotInput,
  CreateResourceInput,
  UpdateResourceInput,
  UpdateCurrenciesInput,
  CreateFeatureInput,
  UpdateFeatureInput,
  AddItemInput,
  UpdateItemInput,
  CreateAttackInput,
  UpdateAttackInput,
  AddProficiencyInput,
  UpsertSkillsInput,
  SpeedMap,
  CharacterSource,
} from '@nomenomen/shared';

// ── Types used for re-exports from milestone 1 service ────────────────────
import type { CharacterDetailResponse } from '@nomenomen/shared';
import type { Character, CharacterAbilityScores, CharacterClass } from '@nomenomen/shared';

// ── DTO mappers ────────────────────────────────────────────────────────────

function toCharacterDto(row: typeof characters.$inferSelect): Character {
  return {
    id: row.id,
    userId: row.userId,
    name: row.name,
    race: row.race,
    subrace: row.subrace,
    background: row.background,
    alignment: row.alignment,
    level: row.level,
    experiencePoints: row.experiencePoints,
    hitPointsMax: row.hitPointsMax,
    hitPointsCurrent: row.hitPointsCurrent,
    hitPointsTemp: row.hitPointsTemp,
    armorClass: row.armorClass,
    speed: (row.speed ?? { walk: 30 }) as SpeedMap,
    initiativeBonus: row.initiativeBonus,
    proficiencyBonus: row.proficiencyBonus,
    inspiration: row.inspiration,
    deathSaveSuccesses: row.deathSaveSuccesses,
    deathSaveFailures: row.deathSaveFailures,
    heroicInspiration: row.heroicInspiration,
    resistances: (row.resistances as string[]) ?? [],
    vulnerabilities: (row.vulnerabilities as string[]) ?? [],
    immunities: (row.immunities as string[]) ?? [],
    portraitUrl: row.portraitUrl,
    notes: row.notes,
    source: row.source as CharacterSource,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toAbilityScoresDto(
  row: typeof characterAbilityScores.$inferSelect,
): CharacterAbilityScores {
  return {
    characterId: row.characterId,
    strength: row.strength,
    dexterity: row.dexterity,
    constitution: row.constitution,
    intelligence: row.intelligence,
    wisdom: row.wisdom,
    charisma: row.charisma,
    strengthSaveProficient: row.strengthSaveProficient,
    dexteritySaveProficient: row.dexteritySaveProficient,
    constitutionSaveProficient: row.constitutionSaveProficient,
    intelligenceSaveProficient: row.intelligenceSaveProficient,
    wisdomSaveProficient: row.wisdomSaveProficient,
    charismaSaveProficient: row.charismaSaveProficient,
  };
}

function toCharacterClassDto(row: typeof characterClasses.$inferSelect): CharacterClass {
  return {
    id: row.id,
    characterId: row.characterId,
    className: row.className,
    subclassName: row.subclassName,
    level: row.level,
    isPrimary: row.isPrimary,
  };
}

function toSpellDto(row: typeof characterSpells.$inferSelect): CharacterSpell {
  return {
    id: row.id,
    characterId: row.characterId,
    spellId: row.spellId,
    known: row.known,
    inSpellbook: row.inSpellbook,
    prepared: row.prepared,
    alwaysPrepared: row.alwaysPrepared,
    source: row.source ?? null,
    sourceClassId: row.sourceClassId ?? null,
  };
}

function toSpellSlotDto(row: typeof characterSpellSlots.$inferSelect): CharacterSpellSlot {
  return {
    characterId: row.characterId,
    slotLevel: row.slotLevel,
    total: row.total,
    used: row.used,
  };
}

function toResourceDto(row: typeof characterResources.$inferSelect): CharacterResource {
  return {
    id: row.id,
    characterId: row.characterId,
    name: row.name,
    current: row.current,
    max: row.max,
    recharge: row.recharge as CharacterResource['recharge'],
    source: row.source ?? null,
  };
}

function toCurrenciesDto(row: typeof characterCurrencies.$inferSelect): CharacterCurrencies {
  return {
    characterId: row.characterId,
    copper: row.copper,
    silver: row.silver,
    electrum: row.electrum,
    gold: row.gold,
    platinum: row.platinum,
  };
}

function toFeatureDto(row: typeof characterFeatures.$inferSelect): CharacterFeature {
  return {
    id: row.id,
    characterId: row.characterId,
    name: row.name,
    description: row.description ?? null,
    source: row.source ?? null,
    usesMax: row.usesMax ?? null,
    usesRemaining: row.usesRemaining ?? null,
    recharge: row.recharge as CharacterFeature['recharge'],
    actionType: (row.actionType ?? null) as CharacterFeature['actionType'],
  };
}

function toItemDto(
  row: typeof characterItems.$inferSelect,
  srdItemName?: string | null,
): CharacterItem {
  return {
    id: row.id,
    characterId: row.characterId,
    itemId: row.itemId ?? null,
    srdItemName: srdItemName ?? null,
    customName: row.customName ?? null,
    quantity: row.quantity,
    equipped: row.equipped,
    attuned: row.attuned,
    notes: row.notes ?? null,
  };
}

/** Query character items with a LEFT JOIN to srd_items for name resolution. */
async function queryItemsWithSrdName(
  characterId: string,
): Promise<CharacterItem[]> {
  const db = getDb();
  const rows = await db
    .select({
      item: characterItems,
      srdName: srdItems.name,
    })
    .from(characterItems)
    .leftJoin(srdItems, eq(characterItems.itemId, srdItems.id))
    .where(eq(characterItems.characterId, characterId));
  return rows.map((r) => toItemDto(r.item, r.srdName));
}

/** Resolve a single item row with its SRD name. */
async function resolveItemSrdName(
  row: typeof characterItems.$inferSelect,
): Promise<CharacterItem> {
  if (!row.itemId) return toItemDto(row, null);
  const db = getDb();
  const srd = await db.query.srdItems.findFirst({
    where: eq(srdItems.id, row.itemId),
    columns: { name: true },
  });
  return toItemDto(row, srd?.name ?? null);
}

function toAttackDto(row: typeof characterAttacks.$inferSelect): CharacterAttack {
  return {
    id: row.id,
    characterId: row.characterId,
    name: row.name,
    itemId: row.itemId ?? null,
    attackType: row.attackType,
    ability: row.ability,
    proficient: row.proficient,
    magicBonus: row.magicBonus,
    damageDice: row.damageDice ?? null,
    damageType: row.damageType ?? null,
    damageAbility: row.damageAbility,
    reachRange: row.reachRange ?? null,
    properties: (row.properties ?? {}) as Record<string, unknown>,
    notes: row.notes ?? null,
  };
}

function toProficiencyDto(row: typeof characterProficiencies.$inferSelect): CharacterProficiency {
  return {
    id: row.id,
    characterId: row.characterId,
    type: row.type,
    name: row.name,
    source: row.source ?? null,
  };
}

function toSkillDto(row: typeof characterSkills.$inferSelect): CharacterSkill {
  return {
    characterId: row.characterId,
    skillName: row.skillName,
    proficient: row.proficient,
    expertise: row.expertise,
  };
}

// ── Ownership / campaign-access guard ──────────────────────────────────────
//
// Access is granted to:
//  1. The character owner.
//  2. Any member of a campaign where this character is assigned as a player
//     character (DM or fellow party member).  This enables the DM to view and
//     edit player characters via the HUD / token-click flow.

async function assertOwnership(
  characterId: string,
  userId: string,
): Promise<typeof characters.$inferSelect> {
  const db = getDb();
  const character = await db.query.characters.findFirst({
    where: eq(characters.id, characterId),
  });
  if (!character) throw new NotFoundError('Character not found');

  // Owner — always allowed
  if (character.userId === userId) return character;

  // Not the owner — check if the requesting user is in the same campaign
  // where this character is assigned.
  const ownerRecord = await db.query.campaignPlayers.findFirst({
    where: eq(campaignPlayers.characterId, characterId),
  });

  if (!ownerRecord) {
    // Character is not assigned to any campaign — no shared access
    throw new ForbiddenError('You do not own this character');
  }

  // Check if the requesting user is also a member of the same campaign
  const requesterRecord = await db.query.campaignPlayers.findFirst({
    where: and(
      eq(campaignPlayers.campaignId, ownerRecord.campaignId),
      eq(campaignPlayers.userId, userId),
    ),
  });

  if (!requesterRecord) {
    throw new ForbiddenError('You do not own this character');
  }

  return character;
}

// ── Full character detail ──────────────────────────────────────────────────

/**
 * Retrieve the full Milestone 2 character detail (all sub-tables).
 */
export async function getFullCharacter(
  userId: string,
  characterId: string,
): Promise<CharacterFullDetailResponse> {
  const db = getDb();
  const character = await assertOwnership(characterId, userId);

  const [
    scores,
    classes,
    skills,
    spells,
    spellSlots,
    resources,
    rawCurrencies,
    features,
    items,
    attacks,
    proficiencies,
    campaignPlayerRow,
  ] = await Promise.all([
    db.query.characterAbilityScores.findFirst({
      where: eq(characterAbilityScores.characterId, characterId),
    }),
    db.select().from(characterClasses).where(eq(characterClasses.characterId, characterId)),
    db.select().from(characterSkills).where(eq(characterSkills.characterId, characterId)),
    db.select().from(characterSpells).where(eq(characterSpells.characterId, characterId)),
    db.select().from(characterSpellSlots).where(eq(characterSpellSlots.characterId, characterId)),
    db.select().from(characterResources).where(eq(characterResources.characterId, characterId)),
    db.query.characterCurrencies.findFirst({
      where: eq(characterCurrencies.characterId, characterId),
    }),
    db.select().from(characterFeatures).where(eq(characterFeatures.characterId, characterId)),
    queryItemsWithSrdName(characterId),
    db.select().from(characterAttacks).where(eq(characterAttacks.characterId, characterId)),
    db
      .select()
      .from(characterProficiencies)
      .where(eq(characterProficiencies.characterId, characterId)),
    db.select({ campaignId: campaignPlayers.campaignId })
      .from(campaignPlayers)
      .where(eq(campaignPlayers.characterId, characterId))
      .limit(1),
  ]);

  if (!scores) throw new Error('Character ability scores not found');

  // Currency row is optional — return zeros if not yet created
  const currencies: CharacterCurrencies = rawCurrencies
    ? toCurrenciesDto(rawCurrencies)
    : { characterId, copper: 0, silver: 0, electrum: 0, gold: 0, platinum: 0 };

  return {
    character: toCharacterDto(character),
    abilityScores: toAbilityScoresDto(scores),
    classes: classes.map(toCharacterClassDto),
    skills: skills.map(toSkillDto),
    spells: spells.map(toSpellDto),
    spellSlots: spellSlots.map(toSpellSlotDto),
    resources: resources.map(toResourceDto),
    currencies,
    features: features.map(toFeatureDto),
    items,
    attacks: attacks.map(toAttackDto),
    proficiencies: proficiencies.map(toProficiencyDto),
    campaignId: campaignPlayerRow[0]?.campaignId ?? null,
  };
}

// ── Skills ─────────────────────────────────────────────────────────────────

export async function upsertSkills(
  userId: string,
  characterId: string,
  input: UpsertSkillsInput,
): Promise<CharacterSkill[]> {
  await assertOwnership(characterId, userId);
  const db = getDb();

  for (const skill of input.skills) {
    await db
      .insert(characterSkills)
      .values({
        characterId,
        skillName: skill.skillName,
        proficient: skill.proficient,
        expertise: skill.expertise,
      })
      .onConflictDoUpdate({
        target: [characterSkills.characterId, characterSkills.skillName],
        set: {
          proficient: skill.proficient,
          expertise: skill.expertise,
        },
      });
  }

  const rows = await db
    .select()
    .from(characterSkills)
    .where(eq(characterSkills.characterId, characterId));
  return rows.map(toSkillDto);
}

// ── Spellbook ──────────────────────────────────────────────────────────────

export async function getSpellbook(userId: string, characterId: string): Promise<CharacterSpell[]> {
  await assertOwnership(characterId, userId);
  const db = getDb();
  const rows = await db
    .select()
    .from(characterSpells)
    .where(eq(characterSpells.characterId, characterId));
  return rows.map(toSpellDto);
}

export async function addSpell(
  userId: string,
  characterId: string,
  input: AddSpellInput,
): Promise<CharacterSpell> {
  await assertOwnership(characterId, userId);
  const db = getDb();

  // Verify the spell exists in SRD
  const spell = await db.query.srdSpells.findFirst({
    where: eq(srdSpells.id, input.spellId),
  });
  if (!spell) throw new NotFoundError('Spell not found in SRD reference data');

  // Verify class exists if provided
  if (input.sourceClassId) {
    const cls = await db.query.characterClasses.findFirst({
      where: eq(characterClasses.id, input.sourceClassId),
    });
    if (!cls || cls.characterId !== characterId) {
      throw new BadRequestError('Invalid sourceClassId for this character');
    }
  }

  const [row] = await db
    .insert(characterSpells)
    .values({
      characterId,
      spellId: input.spellId,
      known: input.known ?? false,
      inSpellbook: input.inSpellbook ?? false,
      prepared: input.prepared ?? false,
      alwaysPrepared: input.alwaysPrepared ?? false,
      source: input.source ?? null,
      sourceClassId: input.sourceClassId ?? null,
    })
    .returning();

  if (!row) throw new Error('Failed to add spell');
  return toSpellDto(row);
}

export async function updateSpell(
  userId: string,
  characterId: string,
  spellEntryId: string,
  input: UpdateSpellInput,
): Promise<CharacterSpell> {
  await assertOwnership(characterId, userId);
  const db = getDb();

  const existing = await db.query.characterSpells.findFirst({
    where: eq(characterSpells.id, spellEntryId),
  });
  if (!existing || existing.characterId !== characterId) {
    throw new NotFoundError('Spell entry not found');
  }

  const update: Partial<typeof characterSpells.$inferInsert> = {};
  if (input.known !== undefined) update.known = input.known;
  if (input.inSpellbook !== undefined) update.inSpellbook = input.inSpellbook;
  if (input.prepared !== undefined) update.prepared = input.prepared;
  if (input.alwaysPrepared !== undefined) update.alwaysPrepared = input.alwaysPrepared;

  const [updated] = await db
    .update(characterSpells)
    .set(update)
    .where(eq(characterSpells.id, spellEntryId))
    .returning();

  if (!updated) throw new Error('Failed to update spell');
  return toSpellDto(updated);
}

export async function removeSpell(
  userId: string,
  characterId: string,
  spellEntryId: string,
): Promise<void> {
  await assertOwnership(characterId, userId);
  const db = getDb();

  const existing = await db.query.characterSpells.findFirst({
    where: eq(characterSpells.id, spellEntryId),
  });
  if (!existing || existing.characterId !== characterId) {
    throw new NotFoundError('Spell entry not found');
  }

  await db.delete(characterSpells).where(eq(characterSpells.id, spellEntryId));
}

// ── Cast spell ─────────────────────────────────────────────────────────────

export interface CastSpellResult {
  spellSlots: CharacterSpellSlot[];
  message: string;
}

/**
 * Spend a spell slot to cast a spell.
 * Validates slot availability and increments the used count.
 * Cantrips (level 0) require no slot.
 */
export async function castSpell(
  userId: string,
  characterId: string,
  spellId: string,
  slotLevel?: number,
): Promise<CastSpellResult> {
  await assertOwnership(characterId, userId);
  const db = getDb();

  // Look up the spell to get its level
  const spell = await db.query.srdSpells.findFirst({
    where: eq(srdSpells.id, spellId),
  });
  if (!spell) throw new NotFoundError('Spell not found in SRD reference data');

  // Cantrips cost no slot
  if (spell.level === 0) {
    const currentSlots = await db
      .select()
      .from(characterSpellSlots)
      .where(eq(characterSpellSlots.characterId, characterId));
    return {
      spellSlots: currentSlots.map(toSpellSlotDto),
      message: `Cantrip ${spell.name} cast — no slot consumed`,
    };
  }

  const castAtLevel = slotLevel ?? spell.level;

  if (castAtLevel < spell.level) {
    throw new BadRequestError(
      `Cannot cast ${spell.name} (level ${spell.level}) with a level ${castAtLevel} slot`,
    );
  }

  // Find the slot
  const slotRow = await db.query.characterSpellSlots.findFirst({
    where: and(
      eq(characterSpellSlots.characterId, characterId),
      eq(characterSpellSlots.slotLevel, castAtLevel),
    ),
  });

  if (!slotRow) {
    throw new BadRequestError(`No level ${castAtLevel} spell slots configured`);
  }
  if (slotRow.used >= slotRow.total) {
    throw new BadRequestError(`No level ${castAtLevel} spell slots remaining`);
  }

  await db
    .update(characterSpellSlots)
    .set({ used: slotRow.used + 1 })
    .where(
      and(
        eq(characterSpellSlots.characterId, characterId),
        eq(characterSpellSlots.slotLevel, castAtLevel),
      ),
    );

  const updatedSlots = await db
    .select()
    .from(characterSpellSlots)
    .where(eq(characterSpellSlots.characterId, characterId));

  return {
    spellSlots: updatedSlots.map(toSpellSlotDto),
    message: `${spell.name} cast using a level ${castAtLevel} slot`,
  };
}

// ── Spell slots ────────────────────────────────────────────────────────────

export async function getSpellSlots(
  userId: string,
  characterId: string,
): Promise<CharacterSpellSlot[]> {
  await assertOwnership(characterId, userId);
  const db = getDb();
  const rows = await db
    .select()
    .from(characterSpellSlots)
    .where(eq(characterSpellSlots.characterId, characterId));
  return rows.map(toSpellSlotDto);
}

export async function updateSpellSlot(
  userId: string,
  characterId: string,
  input: UpdateSpellSlotInput,
): Promise<CharacterSpellSlot> {
  await assertOwnership(characterId, userId);
  const db = getDb();

  const existing = await db.query.characterSpellSlots.findFirst({
    where: and(
      eq(characterSpellSlots.characterId, characterId),
      eq(characterSpellSlots.slotLevel, input.slotLevel),
    ),
  });
  if (!existing) throw new NotFoundError(`No level ${input.slotLevel} spell slot entry`);
  if (input.used > existing.total) {
    throw new BadRequestError('Used cannot exceed total spell slots');
  }

  await db
    .update(characterSpellSlots)
    .set({ used: input.used })
    .where(
      and(
        eq(characterSpellSlots.characterId, characterId),
        eq(characterSpellSlots.slotLevel, input.slotLevel),
      ),
    );

  return toSpellSlotDto({ ...existing, used: input.used });
}

// ── Attacks ────────────────────────────────────────────────────────────────

export async function getAttacks(userId: string, characterId: string): Promise<CharacterAttack[]> {
  await assertOwnership(characterId, userId);
  const db = getDb();
  const rows = await db
    .select()
    .from(characterAttacks)
    .where(eq(characterAttacks.characterId, characterId));
  return rows.map(toAttackDto);
}

export async function createAttack(
  userId: string,
  characterId: string,
  input: CreateAttackInput,
): Promise<CharacterAttack> {
  await assertOwnership(characterId, userId);
  const db = getDb();

  // Validate itemId if provided
  if (input.itemId) {
    const item = await db.query.characterItems.findFirst({
      where: eq(characterItems.id, input.itemId),
    });
    if (!item || item.characterId !== characterId) {
      throw new BadRequestError('Invalid itemId for this character');
    }
  }

  const [row] = await db
    .insert(characterAttacks)
    .values({
      characterId,
      name: input.name,
      itemId: input.itemId ?? null,
      attackType: input.attackType ?? 'melee_weapon',
      ability: input.ability ?? 'str',
      proficient: input.proficient ?? true,
      magicBonus: input.magicBonus ?? 0,
      damageDice: input.damageDice ?? null,
      damageType: input.damageType ?? null,
      damageAbility: input.damageAbility ?? 'str',
      reachRange: input.reachRange ?? null,
      properties: input.properties ?? {},
      notes: input.notes ?? null,
    })
    .returning();

  if (!row) throw new Error('Failed to create attack');
  return toAttackDto(row);
}

export async function updateAttack(
  userId: string,
  characterId: string,
  attackId: string,
  input: UpdateAttackInput,
): Promise<CharacterAttack> {
  await assertOwnership(characterId, userId);
  const db = getDb();

  const existing = await db.query.characterAttacks.findFirst({
    where: eq(characterAttacks.id, attackId),
  });
  if (!existing || existing.characterId !== characterId) {
    throw new NotFoundError('Attack not found');
  }

  const update: Partial<typeof characterAttacks.$inferInsert> = {};
  if (input.name !== undefined) update.name = input.name;
  if (input.attackType !== undefined) update.attackType = input.attackType;
  if (input.ability !== undefined) update.ability = input.ability;
  if (input.proficient !== undefined) update.proficient = input.proficient;
  if (input.magicBonus !== undefined) update.magicBonus = input.magicBonus;
  if (input.damageDice !== undefined) update.damageDice = input.damageDice;
  if (input.damageType !== undefined) update.damageType = input.damageType;
  if (input.damageAbility !== undefined) update.damageAbility = input.damageAbility;
  if (input.reachRange !== undefined) update.reachRange = input.reachRange;
  if (input.properties !== undefined) update.properties = input.properties;
  if (input.notes !== undefined) update.notes = input.notes;

  const [updated] = await db
    .update(characterAttacks)
    .set(update)
    .where(eq(characterAttacks.id, attackId))
    .returning();

  if (!updated) throw new Error('Failed to update attack');
  return toAttackDto(updated);
}

export async function deleteAttack(
  userId: string,
  characterId: string,
  attackId: string,
): Promise<void> {
  await assertOwnership(characterId, userId);
  const db = getDb();

  const existing = await db.query.characterAttacks.findFirst({
    where: eq(characterAttacks.id, attackId),
  });
  if (!existing || existing.characterId !== characterId) {
    throw new NotFoundError('Attack not found');
  }

  await db.delete(characterAttacks).where(eq(characterAttacks.id, attackId));
}

// ── Hotbar ─────────────────────────────────────────────────────────────────

/**
 * Hotbar is stored as JSONB on the character record (or as a simple
 * server-side JSON structure). For Milestone 2 we use a pragmatic
 * in-memory/JSONB approach — the hotbar is an ordered array of action
 * references stored in the character's `notes` field as a JSON extension,
 * until a dedicated column is added in a later migration.
 *
 * Shape: { hotbar: HotbarSlot[] }
 * HotbarSlot: { slot: number; type: 'spell'|'attack'|'item'|'feature'; refId: string }
 */

export interface HotbarSlot {
  slot: number;
  type: 'spell' | 'attack' | 'item' | 'feature';
  refId: string;
}

export interface HotbarResponse {
  characterId: string;
  slots: HotbarSlot[];
}

function parseHotbar(character: typeof characters.$inferSelect): HotbarSlot[] {
  try {
    if (!character.notes) return [];
    const parsed = JSON.parse(character.notes) as { hotbar?: HotbarSlot[] };
    return Array.isArray(parsed?.hotbar) ? parsed.hotbar : [];
  } catch {
    return [];
  }
}

function serializeHotbar(character: typeof characters.$inferSelect, slots: HotbarSlot[]): string {
  // Preserve any other notes stored as JSON, or create fresh object
  let base: Record<string, unknown> = {};
  try {
    if (character.notes) {
      const parsed = JSON.parse(character.notes) as Record<string, unknown>;
      if (typeof parsed === 'object' && parsed !== null) {
        base = parsed;
      }
    }
  } catch {
    // If notes is plain text, wrap it
    base = character.notes ? { _plainNotes: character.notes } : {};
  }
  return JSON.stringify({ ...base, hotbar: slots });
}

export async function getHotbar(userId: string, characterId: string): Promise<HotbarResponse> {
  const character = await assertOwnership(characterId, userId);
  return { characterId, slots: parseHotbar(character) };
}

export async function updateHotbar(
  userId: string,
  characterId: string,
  slots: HotbarSlot[],
): Promise<HotbarResponse> {
  const character = await assertOwnership(characterId, userId);
  const db = getDb();

  // Validate slot numbers 0-11 (12-slot hotbar)
  for (const s of slots) {
    if (s.slot < 0 || s.slot > 11) {
      throw new BadRequestError('Hotbar slot must be between 0 and 11');
    }
  }

  const notesJson = serializeHotbar(character, slots);
  await db
    .update(characters)
    .set({ notes: notesJson, updatedAt: new Date() })
    .where(eq(characters.id, characterId));

  return { characterId, slots };
}

// ── Level up ───────────────────────────────────────────────────────────────

export interface LevelUpResult {
  character: Character;
  newLevel: number;
  hitPointsGained: number;
}

/**
 * Increment character level (and optionally update HP, proficiency bonus).
 * The caller provides the HP roll result for the new level.
 */
export async function levelUp(
  userId: string,
  characterId: string,
  opts: {
    classId?: string; // which class gains the level (default: primary class)
    hpRoll?: number; // hit die roll result (default: average)
    conScore?: number; // override CON score for HP calculation
  },
): Promise<LevelUpResult> {
  const character = await assertOwnership(characterId, userId);
  const db = getDb();

  if (character.level >= 20) {
    throw new BadRequestError('Character is already at maximum level (20)');
  }

  // Determine which class gets the level
  const allClasses = await db
    .select()
    .from(characterClasses)
    .where(eq(characterClasses.characterId, characterId));

  let targetClass: typeof characterClasses.$inferSelect | undefined;

  if (opts.classId) {
    targetClass = allClasses.find((c) => c.id === opts.classId);
    if (!targetClass) throw new NotFoundError('Class entry not found for this character');
  } else {
    targetClass = allClasses.find((c) => c.isPrimary) ?? allClasses[0];
  }

  if (!targetClass) throw new BadRequestError('Character has no class to level up');

  // Fetch CON score for HP calculation
  let conScore = opts.conScore ?? 10;
  if (!opts.conScore) {
    const scores = await db.query.characterAbilityScores.findFirst({
      where: eq(characterAbilityScores.characterId, characterId),
    });
    conScore = scores?.constitution ?? 10;
  }
  const conMod = Math.floor((conScore - 10) / 2);

  // Lookup hit die from SRD classes table
  const srdClass = await db.query.srdClasses.findFirst({
    where: (srdClasses, { ilike }) => ilike(srdClasses.name, targetClass!.className),
  });

  const hitDie = srdClass?.hitDie ?? 8;
  const averageRoll = Math.ceil(hitDie / 2) + 1; // average = (hitDie / 2 + 1)
  const hpRoll = opts.hpRoll ?? averageRoll;
  const hpGained = Math.max(1, hpRoll + conMod);

  const newLevel = character.level + 1;
  const newHpMax = character.hitPointsMax + hpGained;
  const newHpCurrent = character.hitPointsCurrent + hpGained;
  // Update proficiency bonus (5e table: +2 at 1-4, +3 at 5-8, +4 at 9-12, +5 at 13-16, +6 at 17-20)
  const newProfBonus = 2 + Math.floor((newLevel - 1) / 4);

  const [updatedChar] = await db.transaction(async (tx) => {
    // Update character level, HP, proficiency bonus
    const updated = await tx
      .update(characters)
      .set({
        level: newLevel,
        hitPointsMax: newHpMax,
        hitPointsCurrent: newHpCurrent,
        proficiencyBonus: newProfBonus,
        updatedAt: new Date(),
      })
      .where(eq(characters.id, characterId))
      .returning();

    // Increment class level
    await tx
      .update(characterClasses)
      .set({ level: targetClass!.level + 1 })
      .where(eq(characterClasses.id, targetClass!.id));

    return updated;
  });

  if (!updatedChar) throw new Error('Failed to level up character');

  return {
    character: toCharacterDto(updatedChar),
    newLevel,
    hitPointsGained: hpGained,
  };
}

// ── Multiclass: add a new class ─────────────────────────────────────────────

export interface AddMulticlassInput {
  /** The new class name to multiclass into. */
  className: string;
  /** Optional hit die roll for the first level of this class; default = average. */
  hpRoll?: number;
  /** CON score for HP calculation; resolved from DB if not provided. */
  conScore?: number;
}

export interface AddMulticlassResult {
  character: Character;
  newClass: CharacterClass;
  hitPointsGained: number;
}

/**
 * Add a new class to a character (multiclassing).
 *
 * Validates the D&D 5e 2024 multiclass prerequisites against the character's
 * current ability scores, then:
 *  - Inserts a new character_classes row at level 1.
 *  - Increments the character's total level.
 *  - Adds first-level HP for the new class (hit die + CON mod).
 *  - Updates proficiency bonus.
 */
export async function addMulticlass(
  userId: string,
  characterId: string,
  input: AddMulticlassInput,
): Promise<AddMulticlassResult> {
  const character = await assertOwnership(characterId, userId);
  const db = getDb();

  if (character.level >= 20) {
    throw new BadRequestError('Character is already at maximum level (20)');
  }

  // Check that the character doesn't already have this class
  const existingClasses = await db
    .select()
    .from(characterClasses)
    .where(eq(characterClasses.characterId, characterId));

  const alreadyHasClass = existingClasses.some(
    (c) => c.className.toLowerCase() === input.className.toLowerCase(),
  );
  if (alreadyHasClass) {
    throw new BadRequestError(
      `Character already has the ${input.className} class. Use level-up to add a level to an existing class.`,
    );
  }

  // Validate multiclass prerequisite
  const scores = await db.query.characterAbilityScores.findFirst({
    where: eq(characterAbilityScores.characterId, characterId),
  });
  const abilityScoreMap: Record<string, number> = {
    strength: scores?.strength ?? 10,
    dexterity: scores?.dexterity ?? 10,
    constitution: scores?.constitution ?? 10,
    intelligence: scores?.intelligence ?? 10,
    wisdom: scores?.wisdom ?? 10,
    charisma: scores?.charisma ?? 10,
  };

  if (!meetsMulticlassPrerequisite(input.className, abilityScoreMap)) {
    throw new BadRequestError(
      `Your ability scores do not meet the multiclassing prerequisites for ${input.className}.`,
    );
  }

  // Calculate HP gained from first level of new class
  const conScore = input.conScore ?? scores?.constitution ?? 10;
  const conMod = Math.floor((conScore - 10) / 2);
  const classData = getClassProficiencies(input.className);
  const hitDie = classData.hitDie;
  const averageRoll = Math.ceil(hitDie / 2) + 1;
  const hpRoll = input.hpRoll ?? averageRoll;
  const hpGained = Math.max(1, hpRoll + conMod);

  const newLevel = character.level + 1;
  const newHpMax = character.hitPointsMax + hpGained;
  const newHpCurrent = character.hitPointsCurrent + hpGained;
  const newProfBonus = 2 + Math.floor((newLevel - 1) / 4);

  return await db.transaction(async (tx) => {
    // Update character stats
    const [updatedChar] = await tx
      .update(characters)
      .set({
        level: newLevel,
        hitPointsMax: newHpMax,
        hitPointsCurrent: newHpCurrent,
        proficiencyBonus: newProfBonus,
        updatedAt: new Date(),
      })
      .where(eq(characters.id, characterId))
      .returning();

    if (!updatedChar) throw new Error('Failed to update character');

    // Insert new class row
    const [newClassRow] = await tx
      .insert(characterClasses)
      .values({
        characterId,
        className: input.className,
        subclassName: null,
        level: 1,
        isPrimary: false,
      })
      .returning();

    if (!newClassRow) throw new Error('Failed to insert multiclass entry');

    return {
      character: toCharacterDto(updatedChar),
      newClass: toCharacterClassDto(newClassRow),
      hitPointsGained: hpGained,
    };
  });
}

// ── Short rest ─────────────────────────────────────────────────────────────

export interface ShortRestInput {
  /** hit dice to spend: array of { size, roll } */
  hitDice?: { size: number; roll: number }[];
}

export interface ShortRestResponse {
  character: Character;
  resourcesRecharged: number;
  hpGained: number;
  hitDiceSpent: number;
}

export async function shortRest(
  userId: string,
  characterId: string,
  input: ShortRestInput,
): Promise<ShortRestResponse> {
  const character = await assertOwnership(characterId, userId);
  const db = getDb();

  // Fetch CON for hit die calculation
  const scores = await db.query.characterAbilityScores.findFirst({
    where: eq(characterAbilityScores.characterId, characterId),
  });
  const conScore = scores?.constitution ?? 10;
  const conMod = Math.floor((conScore - 10) / 2);

  // Compute HP gained from hit dice
  let hpGained = 0;
  const hitDiceToSpend = input.hitDice ?? [];
  for (const die of hitDiceToSpend) {
    hpGained += Math.max(0, die.roll + conMod);
  }
  const newHp = Math.min(character.hitPointsCurrent + hpGained, character.hitPointsMax);

  // Fetch and recharge short-rest resources
  const resources = await db
    .select()
    .from(characterResources)
    .where(eq(characterResources.characterId, characterId));

  const resourceEntries = resources.map((r) => ({
    id: r.id,
    current: r.current,
    max: r.max,
    recharge: r.recharge as 'short_rest' | 'long_rest' | 'dawn' | 'none',
  }));

  const recharged = applyShortRest(resourceEntries);
  let resourcesRecharged = 0;

  await db.transaction(async (tx) => {
    // Update HP
    await tx
      .update(characters)
      .set({ hitPointsCurrent: newHp, updatedAt: new Date() })
      .where(eq(characters.id, characterId));

    // Update resources
    for (const r of recharged) {
      const orig = resourceEntries.find((x) => x.id === r.id);
      if (orig && r.current !== orig.current) {
        resourcesRecharged++;
        await tx
          .update(characterResources)
          .set({ current: r.current })
          .where(eq(characterResources.id, r.id));
      }
    }

    // Recover Warlock pact slots (short rest)
    const slots = await tx
      .select()
      .from(characterSpellSlots)
      .where(eq(characterSpellSlots.characterId, characterId));

    // Pact slots are identified by looking at character class — simple heuristic:
    // if character has a Warlock class, recover all their spell slots (pact magic).
    const allClasses = await tx
      .select()
      .from(characterClasses)
      .where(eq(characterClasses.characterId, characterId));

    const isWarlock = allClasses.some((c) => c.className.toLowerCase() === 'warlock');

    if (isWarlock) {
      // Recover all pact slots (all slots reset to 0 used for Warlock short rest)
      for (const slot of slots) {
        if (slot.used > 0) {
          await tx
            .update(characterSpellSlots)
            .set({ used: 0 })
            .where(
              and(
                eq(characterSpellSlots.characterId, characterId),
                eq(characterSpellSlots.slotLevel, slot.slotLevel),
              ),
            );
        }
      }
    }

    // Recharge features with short_rest recharge
    const features = await tx
      .select()
      .from(characterFeatures)
      .where(eq(characterFeatures.characterId, characterId));

    for (const feature of features) {
      if (
        feature.recharge === 'short_rest' &&
        feature.usesMax !== null &&
        feature.usesRemaining !== feature.usesMax
      ) {
        await tx
          .update(characterFeatures)
          .set({ usesRemaining: feature.usesMax })
          .where(eq(characterFeatures.id, feature.id));
      }
    }
  });

  return {
    character: toCharacterDto({ ...character, hitPointsCurrent: newHp }),
    resourcesRecharged,
    hpGained: newHp - character.hitPointsCurrent,
    hitDiceSpent: hitDiceToSpend.length,
  };
}

// ── Long rest ──────────────────────────────────────────────────────────────

export interface LongRestResponse {
  character: Character;
  resourcesRecharged: number;
  hitDiceRecovered: number;
}

export async function longRest(userId: string, characterId: string): Promise<LongRestResponse> {
  const character = await assertOwnership(characterId, userId);
  const db = getDb();

  // Fetch all resources
  const resources = await db
    .select()
    .from(characterResources)
    .where(eq(characterResources.characterId, characterId));

  const resourceEntries = resources.map((r) => ({
    id: r.id,
    current: r.current,
    max: r.max,
    recharge: r.recharge as 'short_rest' | 'long_rest' | 'dawn' | 'none',
  }));

  const allClasses = await db
    .select()
    .from(characterClasses)
    .where(eq(characterClasses.characterId, characterId));

  // Compute hit dice recovery
  const hitDiceStates = await Promise.all(
    allClasses.map(async (cls) => {
      const srdClass = await db.query.srdClasses.findFirst({
        where: (srdClasses, { ilike }) => ilike(srdClasses.name, cls.className),
      });
      return {
        total: cls.level,
        size: srdClass?.hitDie ?? 8,
        spent: 0, // We don't track spent hit dice in current schema — treated as 0 spent
      };
    }),
  );

  const recoveredDice = recoverHitDiceAfterLongRest(hitDiceStates);
  const totalRecovered = recoveredDice.reduce(
    (sum, hd, i) =>
      sum +
      (hd.spent < (hitDiceStates[i]?.spent ?? 0) ? (hitDiceStates[i]?.spent ?? 0) - hd.spent : 0),
    0,
  );

  const recharged = applyLongRest(
    {
      current: character.hitPointsCurrent,
      max: character.hitPointsMax,
      temp: character.hitPointsTemp,
    },
    hitDiceStates,
    resourceEntries,
  );

  let resourcesRecharged = 0;

  await db.transaction(async (tx) => {
    // Restore HP to max, clear temp HP
    await tx
      .update(characters)
      .set({
        hitPointsCurrent: character.hitPointsMax,
        hitPointsTemp: 0,
        updatedAt: new Date(),
      })
      .where(eq(characters.id, characterId));

    // Reset all spell slots
    const slots = await tx
      .select()
      .from(characterSpellSlots)
      .where(eq(characterSpellSlots.characterId, characterId));

    for (const slot of slots) {
      if (slot.used > 0) {
        await tx
          .update(characterSpellSlots)
          .set({ used: 0 })
          .where(
            and(
              eq(characterSpellSlots.characterId, characterId),
              eq(characterSpellSlots.slotLevel, slot.slotLevel),
            ),
          );
      }
    }

    // Recharge resources
    for (const r of recharged.resources) {
      const orig = resourceEntries.find((x) => x.id === r.id);
      if (orig && r.current !== orig.current) {
        resourcesRecharged++;
        await tx
          .update(characterResources)
          .set({ current: r.current })
          .where(eq(characterResources.id, r.id));
      }
    }

    // Recharge features (short_rest + long_rest)
    const features = await tx
      .select()
      .from(characterFeatures)
      .where(eq(characterFeatures.characterId, characterId));

    for (const feature of features) {
      if (
        (feature.recharge === 'long_rest' || feature.recharge === 'short_rest') &&
        feature.usesMax !== null &&
        feature.usesRemaining !== feature.usesMax
      ) {
        await tx
          .update(characterFeatures)
          .set({ usesRemaining: feature.usesMax })
          .where(eq(characterFeatures.id, feature.id));
      }
    }
  });

  return {
    character: toCharacterDto({
      ...character,
      hitPointsCurrent: character.hitPointsMax,
      hitPointsTemp: 0,
    }),
    resourcesRecharged,
    hitDiceRecovered: totalRecovered,
  };
}

// ── Resources ──────────────────────────────────────────────────────────────

export async function getResources(
  userId: string,
  characterId: string,
): Promise<CharacterResource[]> {
  await assertOwnership(characterId, userId);
  const db = getDb();
  const rows = await db
    .select()
    .from(characterResources)
    .where(eq(characterResources.characterId, characterId));
  return rows.map(toResourceDto);
}

export async function createResource(
  userId: string,
  characterId: string,
  input: CreateResourceInput,
): Promise<CharacterResource> {
  await assertOwnership(characterId, userId);
  const db = getDb();

  const [row] = await db
    .insert(characterResources)
    .values({
      characterId,
      name: input.name,
      current: input.current ?? 0,
      max: input.max,
      recharge: input.recharge,
      source: input.source ?? null,
    })
    .returning();

  if (!row) throw new Error('Failed to create resource');
  return toResourceDto(row);
}

export async function updateResource(
  userId: string,
  characterId: string,
  resourceId: string,
  input: UpdateResourceInput,
): Promise<CharacterResource> {
  await assertOwnership(characterId, userId);
  const db = getDb();

  const existing = await db.query.characterResources.findFirst({
    where: eq(characterResources.id, resourceId),
  });
  if (!existing || existing.characterId !== characterId) {
    throw new NotFoundError('Resource not found');
  }

  const update: Partial<typeof characterResources.$inferInsert> = {};
  if (input.current !== undefined) update.current = input.current;
  if (input.max !== undefined) update.max = input.max;
  if (input.recharge !== undefined) update.recharge = input.recharge;

  const [updated] = await db
    .update(characterResources)
    .set(update)
    .where(eq(characterResources.id, resourceId))
    .returning();

  if (!updated) throw new Error('Failed to update resource');
  return toResourceDto(updated);
}

export async function deleteResource(
  userId: string,
  characterId: string,
  resourceId: string,
): Promise<void> {
  await assertOwnership(characterId, userId);
  const db = getDb();

  const existing = await db.query.characterResources.findFirst({
    where: eq(characterResources.id, resourceId),
  });
  if (!existing || existing.characterId !== characterId) {
    throw new NotFoundError('Resource not found');
  }

  await db.delete(characterResources).where(eq(characterResources.id, resourceId));
}

// ── Currencies ─────────────────────────────────────────────────────────────

export async function getCurrencies(
  userId: string,
  characterId: string,
): Promise<CharacterCurrencies> {
  await assertOwnership(characterId, userId);
  const db = getDb();

  const row = await db.query.characterCurrencies.findFirst({
    where: eq(characterCurrencies.characterId, characterId),
  });

  if (!row) {
    return { characterId, copper: 0, silver: 0, electrum: 0, gold: 0, platinum: 0 };
  }

  return toCurrenciesDto(row);
}

export async function updateCurrencies(
  userId: string,
  characterId: string,
  input: UpdateCurrenciesInput,
): Promise<CharacterCurrencies> {
  await assertOwnership(characterId, userId);
  const db = getDb();

  const existing = await db.query.characterCurrencies.findFirst({
    where: eq(characterCurrencies.characterId, characterId),
  });

  const update: Partial<typeof characterCurrencies.$inferInsert> = {};
  if (input.copper !== undefined) update.copper = input.copper;
  if (input.silver !== undefined) update.silver = input.silver;
  if (input.electrum !== undefined) update.electrum = input.electrum;
  if (input.gold !== undefined) update.gold = input.gold;
  if (input.platinum !== undefined) update.platinum = input.platinum;

  if (!existing) {
    // Create record
    const [row] = await db
      .insert(characterCurrencies)
      .values({
        characterId,
        copper: input.copper ?? 0,
        silver: input.silver ?? 0,
        electrum: input.electrum ?? 0,
        gold: input.gold ?? 0,
        platinum: input.platinum ?? 0,
      })
      .returning();
    if (!row) throw new Error('Failed to create currencies');
    return toCurrenciesDto(row);
  }

  const [updated] = await db
    .update(characterCurrencies)
    .set(update)
    .where(eq(characterCurrencies.characterId, characterId))
    .returning();

  if (!updated) throw new Error('Failed to update currencies');
  return toCurrenciesDto(updated);
}

// ── Features ───────────────────────────────────────────────────────────────

export async function getFeatures(
  userId: string,
  characterId: string,
): Promise<CharacterFeature[]> {
  await assertOwnership(characterId, userId);
  const db = getDb();
  const rows = await db
    .select()
    .from(characterFeatures)
    .where(eq(characterFeatures.characterId, characterId));
  return rows.map(toFeatureDto);
}

export async function createFeature(
  userId: string,
  characterId: string,
  input: CreateFeatureInput,
): Promise<CharacterFeature> {
  await assertOwnership(characterId, userId);
  const db = getDb();

  const [row] = await db
    .insert(characterFeatures)
    .values({
      characterId,
      name: input.name,
      description: input.description ?? null,
      source: input.source ?? null,
      usesMax: input.usesMax ?? null,
      usesRemaining: input.usesMax ?? null,
      recharge: input.recharge ?? 'none',
      actionType: input.actionType ?? null,
    })
    .returning();

  if (!row) throw new Error('Failed to create feature');
  return toFeatureDto(row);
}

export async function updateFeature(
  userId: string,
  characterId: string,
  featureId: string,
  input: UpdateFeatureInput,
): Promise<CharacterFeature> {
  await assertOwnership(characterId, userId);
  const db = getDb();

  const existing = await db.query.characterFeatures.findFirst({
    where: eq(characterFeatures.id, featureId),
  });
  if (!existing || existing.characterId !== characterId) {
    throw new NotFoundError('Feature not found');
  }

  const update: Partial<typeof characterFeatures.$inferInsert> = {};
  if (input.usesRemaining !== undefined) update.usesRemaining = input.usesRemaining;
  if (input.usesMax !== undefined) update.usesMax = input.usesMax;
  if (input.description !== undefined) update.description = input.description;
  if (input.recharge !== undefined) update.recharge = input.recharge;
  if (input.source !== undefined) update.source = input.source;
  if ('actionType' in input) update.actionType = (input.actionType as string | null) ?? null;

  const [updated] = await db
    .update(characterFeatures)
    .set(update)
    .where(eq(characterFeatures.id, featureId))
    .returning();

  if (!updated) throw new Error('Failed to update feature');
  return toFeatureDto(updated);
}

export async function deleteFeature(
  userId: string,
  characterId: string,
  featureId: string,
): Promise<void> {
  await assertOwnership(characterId, userId);
  const db = getDb();

  const existing = await db.query.characterFeatures.findFirst({
    where: eq(characterFeatures.id, featureId),
  });
  if (!existing || existing.characterId !== characterId) {
    throw new NotFoundError('Feature not found');
  }

  await db.delete(characterFeatures).where(eq(characterFeatures.id, featureId));
}

// ── Items ──────────────────────────────────────────────────────────────────

export async function getItems(userId: string, characterId: string): Promise<CharacterItem[]> {
  await assertOwnership(characterId, userId);
  return queryItemsWithSrdName(characterId);
}

export async function addItem(
  userId: string,
  characterId: string,
  input: AddItemInput,
): Promise<CharacterItem> {
  await assertOwnership(characterId, userId);
  const db = getDb();

  // Validate SRD item reference if provided
  if (input.itemId) {
    const srdItem = await db.query.srdItems.findFirst({
      where: eq(srdItems.id, input.itemId),
    });
    if (!srdItem) throw new NotFoundError('Item not found in SRD reference data');
  }

  if (!input.itemId && !input.customName) {
    throw new BadRequestError('Either itemId or customName must be provided');
  }

  const [row] = await db
    .insert(characterItems)
    .values({
      characterId,
      itemId: input.itemId ?? null,
      customName: input.customName ?? null,
      quantity: input.quantity ?? 1,
      equipped: input.equipped ?? false,
      attuned: input.attuned ?? false,
      notes: input.notes ?? null,
    })
    .returning();

  if (!row) throw new Error('Failed to add item');
  return resolveItemSrdName(row);
}

export async function updateItem(
  userId: string,
  characterId: string,
  itemEntryId: string,
  input: UpdateItemInput,
): Promise<CharacterItem> {
  await assertOwnership(characterId, userId);
  const db = getDb();

  const existing = await db.query.characterItems.findFirst({
    where: eq(characterItems.id, itemEntryId),
  });
  if (!existing || existing.characterId !== characterId) {
    throw new NotFoundError('Item not found');
  }

  const update: Partial<typeof characterItems.$inferInsert> = {};
  if (input.customName !== undefined) update.customName = input.customName;
  if (input.quantity !== undefined) update.quantity = input.quantity;
  if (input.equipped !== undefined) update.equipped = input.equipped;
  if (input.attuned !== undefined) update.attuned = input.attuned;
  if (input.notes !== undefined) update.notes = input.notes;

  const [updated] = await db
    .update(characterItems)
    .set(update)
    .where(eq(characterItems.id, itemEntryId))
    .returning();

  if (!updated) throw new Error('Failed to update item');
  return resolveItemSrdName(updated);
}

export async function deleteItem(
  userId: string,
  characterId: string,
  itemEntryId: string,
): Promise<void> {
  await assertOwnership(characterId, userId);
  const db = getDb();

  const existing = await db.query.characterItems.findFirst({
    where: eq(characterItems.id, itemEntryId),
  });
  if (!existing || existing.characterId !== characterId) {
    throw new NotFoundError('Item not found');
  }

  await db.delete(characterItems).where(eq(characterItems.id, itemEntryId));
}

// ── Proficiencies ──────────────────────────────────────────────────────────

export async function getProficiencies(
  userId: string,
  characterId: string,
): Promise<CharacterProficiency[]> {
  await assertOwnership(characterId, userId);
  const db = getDb();
  const rows = await db
    .select()
    .from(characterProficiencies)
    .where(eq(characterProficiencies.characterId, characterId));
  return rows.map(toProficiencyDto);
}

export async function addProficiency(
  userId: string,
  characterId: string,
  input: AddProficiencyInput,
): Promise<CharacterProficiency> {
  await assertOwnership(characterId, userId);
  const db = getDb();

  const [row] = await db
    .insert(characterProficiencies)
    .values({
      characterId,
      type: input.type,
      name: input.name,
      source: input.source ?? null,
    })
    .returning();

  if (!row) throw new Error('Failed to add proficiency');
  return toProficiencyDto(row);
}

export async function deleteProficiency(
  userId: string,
  characterId: string,
  proficiencyId: string,
): Promise<void> {
  await assertOwnership(characterId, userId);
  const db = getDb();

  const existing = await db.query.characterProficiencies.findFirst({
    where: eq(characterProficiencies.id, proficiencyId),
  });
  if (!existing || existing.characterId !== characterId) {
    throw new NotFoundError('Proficiency not found');
  }

  await db.delete(characterProficiencies).where(eq(characterProficiencies.id, proficiencyId));
}

// ── Campaign-wide rest operations (DM tools) ───────────────────────────────

/**
 * Apply a long rest to ALL player characters in a campaign.
 * Restores HP, clears spell slots, recharges all resources and features.
 * Also resets death saving throws.
 *
 * Called by the DM via WS event `rest:long`.
 * No ownership check — caller (realtime handler) must verify DM role.
 */
export async function longRestAllCharacters(campaignId: string): Promise<number> {
  const db = getDb();

  // Get all characters assigned to players in this campaign
  const playerRows = await db.query.campaignPlayers.findMany({
    where: eq(campaignPlayers.campaignId, campaignId),
  });

  const characterIds = playerRows
    .map((p) => p.characterId)
    .filter((id): id is string => id !== null);

  if (characterIds.length === 0) return 0;

  await db.transaction(async (tx) => {
    for (const characterId of characterIds) {
      const character = await tx.query.characters.findFirst({
        where: eq(characters.id, characterId),
      });
      if (!character) continue;

      // Restore HP to max, clear temp HP and death saves
      await tx
        .update(characters)
        .set({
          hitPointsCurrent: character.hitPointsMax,
          hitPointsTemp: 0,
          deathSaveSuccesses: 0,
          deathSaveFailures: 0,
          updatedAt: new Date(),
        })
        .where(eq(characters.id, characterId));

      // Reset all spell slots
      const slots = await tx
        .select()
        .from(characterSpellSlots)
        .where(eq(characterSpellSlots.characterId, characterId));

      for (const slot of slots) {
        if (slot.used > 0) {
          await tx
            .update(characterSpellSlots)
            .set({ used: 0 })
            .where(
              and(
                eq(characterSpellSlots.characterId, characterId),
                eq(characterSpellSlots.slotLevel, slot.slotLevel),
              ),
            );
        }
      }

      // Recharge all resources
      const resources = await tx
        .select()
        .from(characterResources)
        .where(eq(characterResources.characterId, characterId));

      for (const resource of resources) {
        if (
          (resource.recharge === 'long_rest' || resource.recharge === 'short_rest') &&
          resource.current !== resource.max
        ) {
          await tx
            .update(characterResources)
            .set({ current: resource.max })
            .where(eq(characterResources.id, resource.id));
        }
      }

      // Recharge features (short_rest + long_rest recharge types)
      const features = await tx
        .select()
        .from(characterFeatures)
        .where(eq(characterFeatures.characterId, characterId));

      for (const feature of features) {
        if (
          (feature.recharge === 'long_rest' || feature.recharge === 'short_rest') &&
          feature.usesMax !== null &&
          feature.usesRemaining !== feature.usesMax
        ) {
          await tx
            .update(characterFeatures)
            .set({ usesRemaining: feature.usesMax })
            .where(eq(characterFeatures.id, feature.id));
        }
      }
    }
  });

  return characterIds.length;
}

/**
 * Apply a short rest to ALL player characters in a campaign.
 * Restores short-rest resources/features and Warlock spell slots.
 * HP recovery requires rolling hit dice (not done server-side for campaign-wide rest).
 *
 * Called by the DM via WS event `rest:short`.
 * No ownership check — caller (realtime handler) must verify DM role.
 */
export async function shortRestAllCharacters(campaignId: string): Promise<number> {
  const db = getDb();

  const playerRows = await db.query.campaignPlayers.findMany({
    where: eq(campaignPlayers.campaignId, campaignId),
  });

  const characterIds = playerRows
    .map((p) => p.characterId)
    .filter((id): id is string => id !== null);

  if (characterIds.length === 0) return 0;

  await db.transaction(async (tx) => {
    for (const characterId of characterIds) {
      // Recharge short-rest resources
      const resources = await tx
        .select()
        .from(characterResources)
        .where(eq(characterResources.characterId, characterId));

      for (const resource of resources) {
        if (resource.recharge === 'short_rest' && resource.current !== resource.max) {
          await tx
            .update(characterResources)
            .set({ current: resource.max })
            .where(eq(characterResources.id, resource.id));
        }
      }

      // Recharge short-rest features
      const features = await tx
        .select()
        .from(characterFeatures)
        .where(eq(characterFeatures.characterId, characterId));

      for (const feature of features) {
        if (
          feature.recharge === 'short_rest' &&
          feature.usesMax !== null &&
          feature.usesRemaining !== feature.usesMax
        ) {
          await tx
            .update(characterFeatures)
            .set({ usesRemaining: feature.usesMax })
            .where(eq(characterFeatures.id, feature.id));
        }
      }

      // Recover Warlock pact slots
      const allClasses = await tx
        .select()
        .from(characterClasses)
        .where(eq(characterClasses.characterId, characterId));

      const isWarlock = allClasses.some((c) => c.className.toLowerCase() === 'warlock');
      if (isWarlock) {
        const slots = await tx
          .select()
          .from(characterSpellSlots)
          .where(eq(characterSpellSlots.characterId, characterId));

        for (const slot of slots) {
          if (slot.used > 0) {
            await tx
              .update(characterSpellSlots)
              .set({ used: 0 })
              .where(
                and(
                  eq(characterSpellSlots.characterId, characterId),
                  eq(characterSpellSlots.slotLevel, slot.slotLevel),
                ),
              );
          }
        }
      }
    }
  });

  return characterIds.length;
}
