// ---------------------------------------------------------------------------
// Spellcasting rules — Milestone 2
// Pure, framework-agnostic helpers covering:
//   - Spell attack bonus & save DC
//   - Spell slot tables (full, half, pact)
//   - Multiclass slot aggregation
//   - Cantrip damage scaling
// ---------------------------------------------------------------------------

import { abilityModifier } from './abilities.js';
import {
  FULL_CASTER_SPELL_SLOTS,
  HALF_CASTER_SPELL_SLOTS,
  PACT_MAGIC_TABLE,
  CANTRIP_SCALING_LEVELS,
} from '../constants/spells.js';
import type { SpellProgression, SpellSlotLevel } from '../constants/spells.js';

// ── Types ──────────────────────────────────────────────────────────────────

/** Current slot state for one spell level. */
export interface SlotState {
  total: number;
  used: number;
}

/** Spell slot map: keys are 1-9. */
export type SpellSlotMap = Record<SpellSlotLevel, SlotState>;

/**
 * A class entry contributing to spellcasting.
 * Used for multiclass slot calculation.
 */
export interface SpellcastingClassEntry {
  /** Class level (1-20). */
  level: number;
  /** Spellcasting progression type. */
  progression: SpellProgression;
  /** The ability score used as the spellcasting ability (raw score, not modifier). */
  spellcastingAbilityScore: number;
}

// ── Spell attack / save DC ─────────────────────────────────────────────────

/**
 * Spell attack bonus = proficiency bonus + spellcasting ability modifier.
 *
 * @param spellcastingAbilityScore - Raw score (e.g. 18 for INT 18).
 * @param profBonus - Proficiency bonus for the character's total level.
 * @returns Spell attack roll modifier.
 */
export function spellAttackBonus(
  spellcastingAbilityScore: number,
  profBonus: number,
): number {
  return profBonus + abilityModifier(spellcastingAbilityScore);
}

/**
 * Spell save DC = 8 + proficiency bonus + spellcasting ability modifier.
 *
 * @param spellcastingAbilityScore - Raw score.
 * @param profBonus - Proficiency bonus.
 * @returns Spell save DC.
 */
export function spellSaveDC(
  spellcastingAbilityScore: number,
  profBonus: number,
): number {
  return 8 + profBonus + abilityModifier(spellcastingAbilityScore);
}

// ── Spell slot tables ──────────────────────────────────────────────────────

/**
 * Return the spell slot counts for a full caster at the given class level.
 *
 * @param classLevel - Class level 1-20.
 * @returns Array of slot counts indexed 0-8 (slot levels 1-9).
 */
export function fullCasterSlots(classLevel: number): number[] {
  const idx = Math.max(0, Math.min(classLevel - 1, 19));
  // idx is clamped [0, 19] — table always has 20 entries
  return [...FULL_CASTER_SPELL_SLOTS[idx]!];
}

/**
 * Return the spell slot counts for a half caster at the given class level.
 *
 * @param classLevel - Class level 1-20.
 * @returns Array of slot counts indexed 0-8 (slot levels 1-9).
 */
export function halfCasterSlots(classLevel: number): number[] {
  const idx = Math.max(0, Math.min(classLevel - 1, 19));
  return [...HALF_CASTER_SPELL_SLOTS[idx]!];
}

/**
 * Return pact magic slot count and level for a Warlock at the given class level.
 *
 * @param classLevel - Warlock level 1-20.
 * @returns { total, slotLevel }
 */
export function pactMagicSlots(classLevel: number): {
  total: number;
  slotLevel: number;
} {
  const idx = Math.max(0, Math.min(classLevel - 1, 19));
  const entry = PACT_MAGIC_TABLE[idx]!;
  return { total: entry[0], slotLevel: entry[1] };
}

// ── Multiclass slot aggregation ────────────────────────────────────────────

/**
 * Compute the effective caster level for multiclass slot aggregation.
 *
 * Per the 5e SRD multiclass rules:
 *   full   → adds full level
 *   half   → adds floor(level / 2)
 *   third  → adds floor(level / 3)
 *   pact   → counted separately (not added)
 *   none   → contributes 0
 *
 * @param classes - Array of spellcasting class entries (not Warlock pact).
 * @returns Effective caster level (sum, used to look up FULL_CASTER_SPELL_SLOTS).
 */
export function effectiveCasterLevel(
  classes: Pick<SpellcastingClassEntry, 'level' | 'progression'>[],
): number {
  return classes.reduce((sum, cls) => {
    switch (cls.progression) {
      case 'full':
        return sum + cls.level;
      case 'half':
        return sum + Math.floor(cls.level / 2);
      case 'third':
        return sum + Math.floor(cls.level / 3);
      default:
        return sum;
    }
  }, 0);
}

/**
 * Compute the multiclass spell slot totals for a character.
 * Pact slots are NOT aggregated here — they are tracked separately.
 *
 * @param classes - All non-pact spellcasting classes.
 * @returns Array of slot counts indexed 0-8 (slot levels 1-9), or zeros if < 1.
 */
export function multiclassSpellSlots(
  classes: Pick<SpellcastingClassEntry, 'level' | 'progression'>[],
): number[] {
  const eff = effectiveCasterLevel(classes);
  if (eff < 1) return new Array(9).fill(0);
  return fullCasterSlots(eff);
}

// ── Prepared spell count ───────────────────────────────────────────────────

/**
 * Maximum number of prepared spells for classes that prepare spells
 * (Cleric, Druid, Paladin, Wizard, Land Druid, etc.).
 *
 * Formula: max(1, spellcastingAbilityModifier + classLevel)
 *
 * @param classLevel - Levels in the spellcasting class.
 * @param spellcastingAbilityScore - Raw ability score.
 * @returns Minimum 1.
 */
export function maxPreparedSpells(
  classLevel: number,
  spellcastingAbilityScore: number,
): number {
  return Math.max(1, classLevel + abilityModifier(spellcastingAbilityScore));
}

// ── Cantrip scaling ────────────────────────────────────────────────────────

/**
 * Return the cantrip damage die multiplier (number of dice) for a given character level.
 *
 * Per the 5e SRD cantrip scaling: 1 die at levels 1-4, 2 at 5-10, 3 at 11-16, 4 at 17+.
 *
 * @param characterLevel - Total character level (1-20).
 * @returns Number of damage dice (1-4).
 */
export function cantripDiceCount(characterLevel: number): number {
  if (characterLevel >= CANTRIP_SCALING_LEVELS[3]) return 4; // 17+
  if (characterLevel >= CANTRIP_SCALING_LEVELS[2]) return 3; // 11-16
  if (characterLevel >= CANTRIP_SCALING_LEVELS[1]) return 2; // 5-10
  return 1;                                                   // 1-4
}

// ── Named convenience wrappers (spec-compatible API) ──────────────────────

/**
 * Return spell slot totals (levels 1-9) for a given class and level.
 *
 * Returns a Record<slotLevel, count> containing only non-zero entries.
 * Classes without spellcasting ('Barbarian', 'Fighter', etc.) return {}.
 *
 * @param className - Full class name (case-insensitive).
 * @param classLevel - Class level (1-20).
 */
export function getSpellSlotsForLevel(
  className: string,
  classLevel: number,
): Record<number, number> {
  const lc = className.toLowerCase();

  let slots: number[];
  if (lc === 'warlock') {
    const pact = pactMagicSlots(classLevel);
    return pact.total > 0 ? { [pact.slotLevel]: pact.total } : {};
  } else if (
    lc === 'paladin' ||
    lc === 'ranger'
  ) {
    slots = halfCasterSlots(classLevel);
  } else if (
    lc === 'eldritch knight' ||
    lc === 'arcane trickster'
  ) {
    // Third casters — use effectiveCasterLevel then look up full table
    const eff = Math.floor(classLevel / 3);
    slots = eff >= 1 ? fullCasterSlots(eff) : new Array(9).fill(0);
  } else if (
    lc === 'wizard' ||
    lc === 'cleric' ||
    lc === 'druid' ||
    lc === 'bard' ||
    lc === 'sorcerer' ||
    lc === 'artificer'
  ) {
    slots = fullCasterSlots(classLevel);
  } else {
    return {};
  }

  const result: Record<number, number> = {};
  slots.forEach((count, idx) => {
    if (count > 0) result[idx + 1] = count;
  });
  return result;
}

/**
 * Compute multiclass spell slot totals for a combination of classes.
 * Warlock slots are handled separately via getWarlockSlots.
 *
 * @param classes - Array of { name, level } for each class.
 * @returns Record<slotLevel, count> of combined slots (non-zero only).
 */
export function getMulticlassSpellSlots(
  classes: Array<{ name: string; level: number }>,
): Record<number, number> {
  const entries = classes.map((cls) => {
    const lc = cls.name.toLowerCase();
    let progression: SpellProgression = 'none';
    if (lc === 'wizard' || lc === 'cleric' || lc === 'druid' || lc === 'bard' || lc === 'sorcerer' || lc === 'artificer') {
      progression = 'full';
    } else if (lc === 'paladin' || lc === 'ranger') {
      progression = 'half';
    } else if (lc === 'eldritch knight' || lc === 'arcane trickster') {
      progression = 'third';
    } else if (lc === 'warlock') {
      progression = 'pact';
    }
    return { level: cls.level, progression };
  });

  // Filter out pact and none — pact handled separately
  const nonPact = entries.filter((e) => e.progression !== 'pact' && e.progression !== 'none');
  const slots = multiclassSpellSlots(nonPact);
  const result: Record<number, number> = {};
  slots.forEach((count, idx) => {
    if (count > 0) result[idx + 1] = count;
  });
  return result;
}

/**
 * Return Warlock pact magic slot details for a given Warlock level.
 *
 * @param warlockLevel - Warlock class level (1-20).
 * @returns { slots: number, level: number }
 */
export function getWarlockSlots(warlockLevel: number): { slots: number; level: number } {
  const pact = pactMagicSlots(warlockLevel);
  return { slots: pact.total, level: pact.slotLevel };
}

// ── Spell preparation types ────────────────────────────────────────────────

/** How a class manages its spell list. */
export type SpellPrepType = 'known' | 'prepared' | 'spellbook' | 'none';

/**
 * Determine the spell preparation type for a given class.
 *
 * - Known: Sorcerer, Bard, Ranger, Warlock
 * - Prepared: Cleric, Druid, Paladin
 * - Spellbook: Wizard
 * - None: non-casters (Barbarian, Fighter, Monk, Rogue, etc.)
 *
 * @param className - Class name (case-insensitive).
 */
export function getSpellPrepType(className: string): SpellPrepType {
  const lc = className.toLowerCase();
  if (lc === 'wizard') return 'spellbook';
  if (lc === 'cleric' || lc === 'druid' || lc === 'paladin') return 'prepared';
  if (lc === 'sorcerer' || lc === 'bard' || lc === 'ranger' || lc === 'warlock') return 'known';
  return 'none';
}

/**
 * Calculate the maximum number of prepared spells for a specific class,
 * accounting for class-specific formulas.
 *
 * - Cleric/Druid/Wizard: classLevel + ability modifier (min 1)
 * - Paladin: floor(classLevel / 2) + ability modifier (min 1)
 * - Known casters (Sorcerer, Bard, Ranger, Warlock): N/A — return 0
 *   (they use "spells known" progression, not preparation)
 *
 * @param className - Class name (case-insensitive).
 * @param classLevel - Levels in the spellcasting class.
 * @param abilityModifierValue - Already-computed ability modifier (not raw score).
 */
export function maxPreparedSpellsForClass(
  className: string,
  classLevel: number,
  abilityModifierValue: number,
): number {
  const lc = className.toLowerCase();
  if (lc === 'cleric' || lc === 'druid' || lc === 'wizard') {
    return Math.max(1, classLevel + abilityModifierValue);
  }
  if (lc === 'paladin') {
    return Math.max(1, Math.floor(classLevel / 2) + abilityModifierValue);
  }
  // Known casters and non-casters don't prepare
  return 0;
}

// ── Cantrip progression ────────────────────────────────────────────────────

/**
 * Cantrip progression tables per class.
 * Returns the number of cantrips known at each class level (index 0 = level 1).
 */
const CANTRIP_PROGRESSION: Record<string, readonly number[]> = {
  bard:      [2, 2, 2, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4],
  cleric:    [3, 3, 3, 4, 4, 4, 4, 4, 4, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5],
  druid:     [2, 2, 2, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4],
  sorcerer:  [4, 4, 4, 5, 5, 5, 5, 5, 5, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6],
  warlock:   [2, 2, 2, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4],
  wizard:    [3, 3, 3, 4, 4, 4, 4, 4, 4, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5],
  artificer: [2, 2, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4],
};

/**
 * Calculate the maximum number of cantrips known for a class at a given level.
 *
 * @param className - Class name (case-insensitive).
 * @param classLevel - Class level (1-20).
 * @returns Number of cantrips known, or 0 for non-casters.
 */
export function maxCantripsKnown(className: string, classLevel: number): number {
  const table = CANTRIP_PROGRESSION[className.toLowerCase()];
  if (!table) return 0;
  const idx = Math.max(0, Math.min(classLevel - 1, 19));
  return table[idx]!;
}

// ── Highest spell level ────────────────────────────────────────────────────

/**
 * Calculate the highest spell level a class has access to at a given level.
 *
 * - Full casters (Wizard, Cleric, Druid, Bard, Sorcerer): ceil(level / 2), capped at 9
 * - Half casters (Paladin, Ranger): ceil(level / 4), capped at 5
 * - Third casters (Eldritch Knight, Arcane Trickster): ceil(level / 7), capped at 4
 * - Pact magic (Warlock): from PACT_MAGIC_TABLE slotLevel
 * - Non-casters: 0
 *
 * @param className - Class name (case-insensitive).
 * @param classLevel - Class level (1-20).
 */
export function highestSpellLevel(className: string, classLevel: number): number {
  const lc = className.toLowerCase();

  if (lc === 'warlock') {
    const pact = pactMagicSlots(classLevel);
    return pact.slotLevel;
  }

  if (
    lc === 'wizard' || lc === 'cleric' || lc === 'druid' ||
    lc === 'bard' || lc === 'sorcerer' || lc === 'artificer'
  ) {
    return Math.min(9, Math.ceil(classLevel / 2));
  }

  if (lc === 'paladin' || lc === 'ranger') {
    return classLevel < 2 ? 0 : Math.min(5, Math.ceil(classLevel / 4));
  }

  if (lc === 'eldritch knight' || lc === 'arcane trickster') {
    return classLevel < 3 ? 0 : Math.min(4, Math.ceil(classLevel / 7));
  }

  return 0;
}

// ── Ritual casting ─────────────────────────────────────────────────────────

/**
 * Check whether a class has the ritual casting feature.
 *
 * - Wizard: can cast any ritual in spellbook without preparing
 * - Cleric, Druid: can cast ritual spells if prepared
 * - Bard: can cast ritual spells if known
 * - Others: no ritual casting feature
 *
 * @param className - Class name (case-insensitive).
 */
export function canRitualCast(className: string): boolean {
  const lc = className.toLowerCase();
  return lc === 'wizard' || lc === 'cleric' || lc === 'druid' || lc === 'bard';
}

// ── Spellcasting ability mapping ───────────────────────────────────────────

/**
 * Return the spellcasting ability for a given class.
 *
 * @param className - Class name (case-insensitive).
 * @returns The ability name, or null for non-casters.
 */
export function getSpellcastingAbility(
  className: string,
): 'intelligence' | 'wisdom' | 'charisma' | null {
  const lc = className.toLowerCase();
  if (lc === 'wizard' || lc === 'artificer' || lc === 'eldritch knight' || lc === 'arcane trickster') {
    return 'intelligence';
  }
  if (lc === 'cleric' || lc === 'druid' || lc === 'ranger') {
    return 'wisdom';
  }
  if (lc === 'bard' || lc === 'sorcerer' || lc === 'paladin' || lc === 'warlock') {
    return 'charisma';
  }
  return null;
}

// ── Slot availability helpers ──────────────────────────────────────────────

/**
 * Derive remaining slots from a SpellSlotMap.
 *
 * @param slots - Current slot state map.
 * @returns Record with remaining count per slot level.
 */
export function remainingSlots(
  slots: Partial<SpellSlotMap>,
): Partial<Record<SpellSlotLevel, number>> {
  const result: Partial<Record<SpellSlotLevel, number>> = {};
  for (const [levelStr, state] of Object.entries(slots)) {
    const level = Number(levelStr) as SpellSlotLevel;
    result[level] = Math.max(0, state.total - state.used);
  }
  return result;
}

/**
 * Check whether a character has at least one slot available at a given level.
 *
 * @param slots - Current slot state map.
 * @param slotLevel - The spell slot level to check (1-9).
 * @returns `true` if a slot is available.
 */
export function hasSlotAvailable(
  slots: Partial<SpellSlotMap>,
  slotLevel: SpellSlotLevel,
): boolean {
  const state = slots[slotLevel];
  if (!state) return false;
  return state.used < state.total;
}

/**
 * Determine whether a spell can be upcast to a higher slot level.
 *
 * @param spellLevel - The base spell level (0 = cantrip cannot be upcast).
 * @param slotLevel - The slot level to cast with.
 * @returns `true` if casting is valid (slot level >= spell level, not cantrip).
 */
export function canUpcast(spellLevel: number, slotLevel: number): boolean {
  if (spellLevel === 0) return false; // cantrips cannot be upcast
  return slotLevel >= spellLevel;
}
