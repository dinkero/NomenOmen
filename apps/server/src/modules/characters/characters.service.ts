// ---------------------------------------------------------------------------
// Characters service — Milestone 1
// ---------------------------------------------------------------------------

import { eq, and } from 'drizzle-orm';

import {
  getDb,
  characters,
  characterAbilityScores,
  characterClasses,
  characterSkills,
  characterProficiencies,
  characterCurrencies,
  characterResources,
  characterSpells,
  characterSpellSlots,
  characterItems,
  characterFeatures,
  characterAttacks,
  campaignPlayers,
  campaigns,
} from '../../db/index.js';
import { NotFoundError, ForbiddenError } from '../../utils/errors.js';

import type {
  Character,
  CharacterAbilityScores,
  CharacterClass,
  CharacterDetailResponse,
  CharacterResponse,
  CharacterListResponse,
  CreateCharacterInput,
  UpdateCharacterInput,
  SpeedMap,
  CharacterSource,
} from '@nomenomen/shared';
import { getRaceDefaults, getClassProficiencies, abilityModifier } from '@nomenomen/shared';

// ── Helpers ────────────────────────────────────────────────────────────────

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

// ── Service functions ──────────────────────────────────────────────────────

/**
 * List all characters owned by the user.
 */
export async function listCharacters(userId: string): Promise<CharacterListResponse> {
  const db = getDb();

  const rows = await db
    .select()
    .from(characters)
    .where(eq(characters.userId, userId))
    .orderBy(characters.createdAt);

  return { characters: rows.map(toCharacterDto) };
}

/**
 * Create a new character with ability scores and optional class.
 * All records are created in a single transaction.
 */
export async function createCharacter(
  userId: string,
  input: CreateCharacterInput,
): Promise<CharacterDetailResponse> {
  const db = getDb();

  // Use transaction for atomicity
  return await db.transaction(async (tx) => {
    // Resolve racial defaults for speed & size auto-population
    const effectiveRace = input.subrace ?? input.race ?? '';
    const raceDefaults = effectiveRace ? getRaceDefaults(effectiveRace) : null;
    const raceSpeed: SpeedMap = raceDefaults ? { walk: raceDefaults.speed } : { walk: 30 };

    // 2. Create ability scores (defaults or provided) — needed for HP calc
    const abilityScores = input.abilityScores ?? {
      strength: 10,
      dexterity: 10,
      constitution: 10,
      intelligence: 10,
      wisdom: 10,
      charisma: 10,
    };

    // Auto-calculate Level 1 HP: hit die max + CON modifier
    let initialHp = 8; // default if no class
    if (input.className) {
      const classData = getClassProficiencies(input.className);
      const conMod = abilityModifier(abilityScores.constitution ?? 10);
      initialHp = Math.max(1, classData.hitDie + conMod);
    }

    // Auto-apply saving throw proficiencies based on class
    const classSaves = input.className
      ? getClassProficiencies(input.className).savingThrows
      : [];

    // 1. Create the character
    const [character] = await tx
      .insert(characters)
      .values({
        userId,
        name: input.name,
        race: input.race ?? null,
        subrace: input.subrace ?? null,
        background: input.background ?? null,
        alignment: input.alignment ?? null,
        speed: raceSpeed,
        hitPointsMax: initialHp,
        hitPointsCurrent: initialHp,
      })
      .returning();

    if (!character) throw new Error('Failed to create character');

    const [scores] = await tx
      .insert(characterAbilityScores)
      .values({
        characterId: character.id,
        strength: abilityScores.strength,
        dexterity: abilityScores.dexterity,
        constitution: abilityScores.constitution,
        intelligence: abilityScores.intelligence,
        wisdom: abilityScores.wisdom,
        charisma: abilityScores.charisma,
        // Auto-apply class saving throw proficiencies
        strengthSaveProficient: classSaves.includes('strength'),
        dexteritySaveProficient: classSaves.includes('dexterity'),
        constitutionSaveProficient: classSaves.includes('constitution'),
        intelligenceSaveProficient: classSaves.includes('intelligence'),
        wisdomSaveProficient: classSaves.includes('wisdom'),
        charismaSaveProficient: classSaves.includes('charisma'),
      })
      .returning();

    if (!scores) throw new Error('Failed to create ability scores');

    // 3. Create class entry if provided
    let classRows: (typeof characterClasses.$inferSelect)[] = [];
    if (input.className) {
      const [classRow] = await tx
        .insert(characterClasses)
        .values({
          characterId: character.id,
          className: input.className,
          subclassName: input.subclassName ?? null,
          level: 1,
          isPrimary: true,
        })
        .returning();

      if (classRow) {
        classRows = [classRow];
      }
    }

    return {
      character: toCharacterDto(character),
      abilityScores: toAbilityScoresDto(scores),
      classes: classRows.map(toCharacterClassDto),
    };
  });
}

/**
 * Get a character by ID with ability scores and classes.
 *
 * Access is granted to:
 *  1. The character owner.
 *  2. Any member of a campaign where this character is assigned as a player
 *     character (DM or fellow party member).  This enables the party sheet and
 *     token-click character views without requiring character ownership.
 */
export async function getCharacter(
  userId: string,
  characterId: string,
): Promise<CharacterDetailResponse> {
  const db = getDb();

  const character = await db.query.characters.findFirst({
    where: eq(characters.id, characterId),
  });

  if (!character) {
    throw new NotFoundError('Character not found');
  }

  if (character.userId !== userId) {
    // Not the owner — check if the requesting user is in the same campaign
    // where this character is assigned.
    //
    // Strategy: find a campaign_players row where characterId matches, then
    // verify the requesting userId also has a row in that same campaign.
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
  }

  const scores = await db.query.characterAbilityScores.findFirst({
    where: eq(characterAbilityScores.characterId, characterId),
  });

  if (!scores) {
    throw new Error('Character ability scores not found');
  }

  const classes = await db
    .select()
    .from(characterClasses)
    .where(eq(characterClasses.characterId, characterId));

  return {
    character: toCharacterDto(character),
    abilityScores: toAbilityScoresDto(scores),
    classes: classes.map(toCharacterClassDto),
  };
}

/**
 * Update a character and optionally its ability scores.
 * Access is granted to:
 *  1. The character owner.
 *  2. The DM of a campaign this character is assigned to (e.g. editing HP
 *     from the character HUD during a session).
 */
export async function updateCharacter(
  userId: string,
  characterId: string,
  input: UpdateCharacterInput,
): Promise<CharacterDetailResponse> {
  const db = getDb();

  const character = await db.query.characters.findFirst({
    where: eq(characters.id, characterId),
  });

  if (!character) {
    throw new NotFoundError('Character not found');
  }

  if (character.userId !== userId) {
    // Not the owner — allow if the requester is the DM of a campaign this
    // character is assigned to.
    const playerRecord = await db.query.campaignPlayers.findFirst({
      where: eq(campaignPlayers.characterId, characterId),
    });

    if (!playerRecord) {
      throw new ForbiddenError('You do not own this character');
    }

    const campaign = await db.query.campaigns.findFirst({
      where: eq(campaigns.id, playerRecord.campaignId),
    });

    if (!campaign || campaign.dmUserId !== userId) {
      throw new ForbiddenError('You do not own this character');
    }
  }

  // Build update payload for character
  const characterUpdate: Partial<typeof characters.$inferInsert> = {
    updatedAt: new Date(),
  };

  if (input.name !== undefined) characterUpdate.name = input.name;
  if (input.race !== undefined) characterUpdate.race = input.race;
  if (input.subrace !== undefined) characterUpdate.subrace = input.subrace;
  if (input.background !== undefined) characterUpdate.background = input.background;
  if (input.alignment !== undefined) characterUpdate.alignment = input.alignment;
  if (input.level !== undefined) characterUpdate.level = input.level;
  if (input.experiencePoints !== undefined)
    characterUpdate.experiencePoints = input.experiencePoints;
  if (input.hitPointsMax !== undefined) characterUpdate.hitPointsMax = input.hitPointsMax;
  if (input.hitPointsCurrent !== undefined)
    characterUpdate.hitPointsCurrent = input.hitPointsCurrent;
  if (input.hitPointsTemp !== undefined) characterUpdate.hitPointsTemp = input.hitPointsTemp;
  if (input.armorClass !== undefined) characterUpdate.armorClass = input.armorClass;
  if (input.speed !== undefined) characterUpdate.speed = input.speed;
  if (input.initiativeBonus !== undefined) characterUpdate.initiativeBonus = input.initiativeBonus;
  if (input.proficiencyBonus !== undefined)
    characterUpdate.proficiencyBonus = input.proficiencyBonus;
  if (input.inspiration !== undefined) characterUpdate.inspiration = input.inspiration;
  if (input.deathSaveSuccesses !== undefined)
    characterUpdate.deathSaveSuccesses = Math.max(0, Math.min(3, input.deathSaveSuccesses));
  if (input.deathSaveFailures !== undefined)
    characterUpdate.deathSaveFailures = Math.max(0, Math.min(3, input.deathSaveFailures));
  if (input.heroicInspiration !== undefined)
    characterUpdate.heroicInspiration = input.heroicInspiration;
  if (input.resistances !== undefined) characterUpdate.resistances = input.resistances;
  if (input.vulnerabilities !== undefined) characterUpdate.vulnerabilities = input.vulnerabilities;
  if (input.immunities !== undefined) characterUpdate.immunities = input.immunities;
  if (input.notes !== undefined) characterUpdate.notes = input.notes;
  if (input.portraitUrl !== undefined) characterUpdate.portraitUrl = input.portraitUrl;

  // Update character
  const [updatedCharacter] = await db
    .update(characters)
    .set(characterUpdate)
    .where(eq(characters.id, characterId))
    .returning();

  if (!updatedCharacter) throw new Error('Failed to update character');

  // Update ability scores if provided
  if (input.abilityScores || input.saveProficiencies) {
    const scoresUpdate: Partial<typeof characterAbilityScores.$inferInsert> = {};

    if (input.abilityScores) {
      if (input.abilityScores.strength !== undefined)
        scoresUpdate.strength = input.abilityScores.strength;
      if (input.abilityScores.dexterity !== undefined)
        scoresUpdate.dexterity = input.abilityScores.dexterity;
      if (input.abilityScores.constitution !== undefined)
        scoresUpdate.constitution = input.abilityScores.constitution;
      if (input.abilityScores.intelligence !== undefined)
        scoresUpdate.intelligence = input.abilityScores.intelligence;
      if (input.abilityScores.wisdom !== undefined)
        scoresUpdate.wisdom = input.abilityScores.wisdom;
      if (input.abilityScores.charisma !== undefined)
        scoresUpdate.charisma = input.abilityScores.charisma;
    }

    if (input.saveProficiencies) {
      if (input.saveProficiencies.strengthSaveProficient !== undefined)
        scoresUpdate.strengthSaveProficient = input.saveProficiencies.strengthSaveProficient;
      if (input.saveProficiencies.dexteritySaveProficient !== undefined)
        scoresUpdate.dexteritySaveProficient = input.saveProficiencies.dexteritySaveProficient;
      if (input.saveProficiencies.constitutionSaveProficient !== undefined)
        scoresUpdate.constitutionSaveProficient =
          input.saveProficiencies.constitutionSaveProficient;
      if (input.saveProficiencies.intelligenceSaveProficient !== undefined)
        scoresUpdate.intelligenceSaveProficient =
          input.saveProficiencies.intelligenceSaveProficient;
      if (input.saveProficiencies.wisdomSaveProficient !== undefined)
        scoresUpdate.wisdomSaveProficient = input.saveProficiencies.wisdomSaveProficient;
      if (input.saveProficiencies.charismaSaveProficient !== undefined)
        scoresUpdate.charismaSaveProficient = input.saveProficiencies.charismaSaveProficient;
    }

    if (Object.keys(scoresUpdate).length > 0) {
      await db
        .update(characterAbilityScores)
        .set(scoresUpdate)
        .where(eq(characterAbilityScores.characterId, characterId));
    }
  }

  // Fetch updated data
  return getCharacter(userId, characterId);
}

/**
 * Delete a character. User must be the owner.
 * Manually deletes all child records to handle cases where DB CASCADE
 * constraints weren't applied (e.g. after a manual migration fix).
 */
export async function deleteCharacter(userId: string, characterId: string): Promise<void> {
  const db = getDb();

  const character = await db.query.characters.findFirst({
    where: eq(characters.id, characterId),
  });

  if (!character) {
    throw new NotFoundError('Character not found');
  }

  if (character.userId !== userId) {
    throw new ForbiddenError('You do not own this character');
  }

  // Delete all child records in dependency order
  await db.delete(characterAttacks).where(eq(characterAttacks.characterId, characterId));
  await db.delete(characterItems).where(eq(characterItems.characterId, characterId));
  await db.delete(characterFeatures).where(eq(characterFeatures.characterId, characterId));
  await db.delete(characterSpells).where(eq(characterSpells.characterId, characterId));
  await db.delete(characterSpellSlots).where(eq(characterSpellSlots.characterId, characterId));
  await db.delete(characterResources).where(eq(characterResources.characterId, characterId));
  await db.delete(characterCurrencies).where(eq(characterCurrencies.characterId, characterId));
  await db
    .delete(characterProficiencies)
    .where(eq(characterProficiencies.characterId, characterId));
  await db.delete(characterSkills).where(eq(characterSkills.characterId, characterId));
  await db
    .delete(characterAbilityScores)
    .where(eq(characterAbilityScores.characterId, characterId));
  await db.delete(characterClasses).where(eq(characterClasses.characterId, characterId));
  await db.delete(characters).where(eq(characters.id, characterId));
}
