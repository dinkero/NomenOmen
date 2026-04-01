// ---------------------------------------------------------------------------
// D&D 5e SRD spell constants — Milestone 2
// ---------------------------------------------------------------------------

/** The 8 schools of magic in the 5e SRD. */
export const SPELL_SCHOOLS = [
  'Abjuration',
  'Conjuration',
  'Divination',
  'Enchantment',
  'Evocation',
  'Illusion',
  'Necromancy',
  'Transmutation',
] as const;

/** Union type of SRD spell school names. */
export type SpellSchool = (typeof SPELL_SCHOOLS)[number];

/** Spell slot levels (1-9). Cantrips are level 0 and are not tracked as slots. */
export const SPELL_SLOT_LEVELS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

/** Type for a spell slot level (1–9). */
export type SpellSlotLevel = (typeof SPELL_SLOT_LEVELS)[number];

/** Spell component types. */
export const SPELL_COMPONENTS = ['V', 'S', 'M'] as const;
export type SpellComponent = (typeof SPELL_COMPONENTS)[number];

/** Casting time types. */
export const CASTING_TIME_TYPES = [
  'action',
  'bonus_action',
  'reaction',
  'minute',
  'hour',
  'other',
] as const;
export type CastingTimeType = (typeof CASTING_TIME_TYPES)[number];

/** Attack types a spell may use. */
export const SPELL_ATTACK_TYPES = [
  'melee_spell',
  'ranged_spell',
  'none',
] as const;
export type SpellAttackType = (typeof SPELL_ATTACK_TYPES)[number];

/** Area of effect shapes. */
export const AOE_SHAPES = [
  'cone',
  'sphere',
  'cube',
  'line',
  'cylinder',
  'wall',
  'ring',
] as const;
export type AoeShape = (typeof AOE_SHAPES)[number];

/**
 * Spellcasting progression types.
 * Matches the `spell_progression` column in `classes_ref`.
 */
export const SPELL_PROGRESSIONS = [
  'full',    // Bard, Cleric, Druid, Sorcerer, Wizard
  'half',    // Paladin, Ranger
  'third',   // Arcane Trickster, Eldritch Knight
  'pact',    // Warlock (pact slots)
  'none',    // Barbarian, Fighter, Monk, Rogue (base)
] as const;
export type SpellProgression = (typeof SPELL_PROGRESSIONS)[number];

/**
 * Full caster spell slot table (Levels 1-20, Slots 1-9).
 * Index 0 = level 1, last row = level 20.
 * Per the 5e SRD multiclass spellcasting table.
 */
export const FULL_CASTER_SPELL_SLOTS: Readonly<number[][]> = [
  //  1  2  3  4  5  6  7  8  9
  [2, 0, 0, 0, 0, 0, 0, 0, 0],  // Level  1
  [3, 0, 0, 0, 0, 0, 0, 0, 0],  // Level  2
  [4, 2, 0, 0, 0, 0, 0, 0, 0],  // Level  3
  [4, 3, 0, 0, 0, 0, 0, 0, 0],  // Level  4
  [4, 3, 2, 0, 0, 0, 0, 0, 0],  // Level  5
  [4, 3, 3, 0, 0, 0, 0, 0, 0],  // Level  6
  [4, 3, 3, 1, 0, 0, 0, 0, 0],  // Level  7
  [4, 3, 3, 2, 0, 0, 0, 0, 0],  // Level  8
  [4, 3, 3, 3, 1, 0, 0, 0, 0],  // Level  9
  [4, 3, 3, 3, 2, 0, 0, 0, 0],  // Level 10
  [4, 3, 3, 3, 2, 1, 0, 0, 0],  // Level 11
  [4, 3, 3, 3, 2, 1, 0, 0, 0],  // Level 12
  [4, 3, 3, 3, 2, 1, 1, 0, 0],  // Level 13
  [4, 3, 3, 3, 2, 1, 1, 0, 0],  // Level 14
  [4, 3, 3, 3, 2, 1, 1, 1, 0],  // Level 15
  [4, 3, 3, 3, 2, 1, 1, 1, 0],  // Level 16
  [4, 3, 3, 3, 2, 1, 1, 1, 1],  // Level 17
  [4, 3, 3, 3, 3, 1, 1, 1, 1],  // Level 18
  [4, 3, 3, 3, 3, 2, 1, 1, 1],  // Level 19
  [4, 3, 3, 3, 3, 2, 2, 1, 1],  // Level 20
];

/**
 * Half caster spell slot table (Paladin, Ranger — Levels 1-20).
 * Uses effective caster level = floor(class level / 2).
 */
export const HALF_CASTER_SPELL_SLOTS: Readonly<number[][]> = [
  [0, 0, 0, 0, 0, 0, 0, 0, 0],  // Level  1 (no slots yet)
  [2, 0, 0, 0, 0, 0, 0, 0, 0],  // Level  2
  [3, 0, 0, 0, 0, 0, 0, 0, 0],  // Level  3
  [3, 0, 0, 0, 0, 0, 0, 0, 0],  // Level  4
  [4, 2, 0, 0, 0, 0, 0, 0, 0],  // Level  5
  [4, 2, 0, 0, 0, 0, 0, 0, 0],  // Level  6
  [4, 3, 0, 0, 0, 0, 0, 0, 0],  // Level  7
  [4, 3, 0, 0, 0, 0, 0, 0, 0],  // Level  8
  [4, 3, 2, 0, 0, 0, 0, 0, 0],  // Level  9
  [4, 3, 2, 0, 0, 0, 0, 0, 0],  // Level 10
  [4, 3, 3, 0, 0, 0, 0, 0, 0],  // Level 11
  [4, 3, 3, 0, 0, 0, 0, 0, 0],  // Level 12
  [4, 3, 3, 1, 0, 0, 0, 0, 0],  // Level 13
  [4, 3, 3, 1, 0, 0, 0, 0, 0],  // Level 14
  [4, 3, 3, 2, 0, 0, 0, 0, 0],  // Level 15
  [4, 3, 3, 2, 0, 0, 0, 0, 0],  // Level 16
  [4, 3, 3, 3, 1, 0, 0, 0, 0],  // Level 17
  [4, 3, 3, 3, 1, 0, 0, 0, 0],  // Level 18
  [4, 3, 3, 3, 2, 0, 0, 0, 0],  // Level 19
  [4, 3, 3, 3, 2, 0, 0, 0, 0],  // Level 20
];

/**
 * Warlock pact magic slot table (Levels 1-20).
 * [slots_total, slot_level]
 */
export const PACT_MAGIC_TABLE: Readonly<[number, number][]> = [
  [1, 1],  // Level  1
  [2, 1],  // Level  2
  [2, 2],  // Level  3
  [2, 2],  // Level  4
  [2, 3],  // Level  5
  [2, 3],  // Level  6
  [2, 4],  // Level  7
  [2, 4],  // Level  8
  [2, 5],  // Level  9
  [2, 5],  // Level 10
  [3, 5],  // Level 11
  [3, 5],  // Level 12
  [3, 5],  // Level 13
  [3, 5],  // Level 14
  [3, 5],  // Level 15
  [3, 5],  // Level 16
  [4, 5],  // Level 17
  [4, 5],  // Level 18
  [4, 5],  // Level 19
  [4, 5],  // Level 20
];

/** Sources a character spell entry can come from. */
export const SPELL_SOURCES = [
  'class',
  'race',
  'subclass',
  'item',
  'feat',
] as const;
export type SpellSource = (typeof SPELL_SOURCES)[number];

/** Cantrip level breakpoints for damage scaling (levels 1, 5, 11, 17). */
export const CANTRIP_SCALING_LEVELS = [1, 5, 11, 17] as const;
