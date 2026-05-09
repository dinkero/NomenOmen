// ---------------------------------------------------------------------------
// Class rules — Character Creator automation & multiclassing
// ---------------------------------------------------------------------------

// ── Class proficiency data ──────────────────────────────────────────────────

export interface ClassProficiencies {
  savingThrows: string[];
  armorProf: string[];
  weaponProf: string[];
  toolProf: string[];
  hitDie: number;
  /** Subclass choice level (first level you pick a subclass). */
  subclassLevel: number;
  /** Spellcasting progression type for multiclass slot calculation. */
  spellProgression: 'full' | 'half' | 'third' | 'pact' | 'none';
}

/**
 * Proficiency and hit die data for each core D&D 5e class.
 * Used during character creation to auto-assign proficiencies.
 */
export const CLASS_PROFICIENCIES: Record<string, ClassProficiencies> = {
  Barbarian: {
    savingThrows: ['strength', 'constitution'],
    armorProf: ['light', 'medium', 'shields'],
    weaponProf: ['simple', 'martial'],
    toolProf: [],
    hitDie: 12,
    subclassLevel: 3,
    spellProgression: 'none',
  },
  Bard: {
    savingThrows: ['dexterity', 'charisma'],
    armorProf: ['light'],
    weaponProf: ['simple', 'hand_crossbow', 'longsword', 'rapier', 'shortsword'],
    toolProf: ['musical_instrument'],
    hitDie: 8,
    subclassLevel: 3,
    spellProgression: 'full',
  },
  Cleric: {
    savingThrows: ['wisdom', 'charisma'],
    armorProf: ['light', 'medium', 'shields'],
    weaponProf: ['simple'],
    toolProf: [],
    hitDie: 8,
    subclassLevel: 1,
    spellProgression: 'full',
  },
  Druid: {
    savingThrows: ['intelligence', 'wisdom'],
    armorProf: ['light', 'medium', 'shields_non_metal'],
    weaponProf: ['clubs', 'daggers', 'darts', 'javelins', 'maces', 'quarterstaffs', 'scimitars', 'sickles', 'slings', 'spears'],
    toolProf: ['herbalism_kit'],
    hitDie: 8,
    subclassLevel: 2,
    spellProgression: 'full',
  },
  Fighter: {
    savingThrows: ['strength', 'constitution'],
    armorProf: ['all', 'shields'],
    weaponProf: ['simple', 'martial'],
    toolProf: [],
    hitDie: 10,
    subclassLevel: 3,
    spellProgression: 'none',
  },
  Monk: {
    savingThrows: ['strength', 'dexterity'],
    armorProf: [],
    weaponProf: ['simple', 'shortsword'],
    toolProf: [],
    hitDie: 8,
    subclassLevel: 3,
    spellProgression: 'none',
  },
  Paladin: {
    savingThrows: ['wisdom', 'charisma'],
    armorProf: ['all', 'shields'],
    weaponProf: ['simple', 'martial'],
    toolProf: [],
    hitDie: 10,
    subclassLevel: 3,
    spellProgression: 'half',
  },
  Ranger: {
    savingThrows: ['strength', 'dexterity'],
    armorProf: ['light', 'medium', 'shields'],
    weaponProf: ['simple', 'martial'],
    toolProf: [],
    hitDie: 10,
    subclassLevel: 3,
    spellProgression: 'half',
  },
  Rogue: {
    savingThrows: ['dexterity', 'intelligence'],
    armorProf: ['light'],
    weaponProf: ['simple', 'hand_crossbow', 'longsword', 'rapier', 'shortsword'],
    toolProf: ['thieves_tools'],
    hitDie: 8,
    subclassLevel: 3,
    spellProgression: 'none',
  },
  Sorcerer: {
    savingThrows: ['constitution', 'charisma'],
    armorProf: [],
    weaponProf: ['daggers', 'darts', 'slings', 'quarterstaffs', 'light_crossbow'],
    toolProf: [],
    hitDie: 6,
    subclassLevel: 1,
    spellProgression: 'full',
  },
  Warlock: {
    savingThrows: ['wisdom', 'charisma'],
    armorProf: ['light'],
    weaponProf: ['simple'],
    toolProf: [],
    hitDie: 8,
    subclassLevel: 1,
    spellProgression: 'pact',
  },
  Wizard: {
    savingThrows: ['intelligence', 'wisdom'],
    armorProf: [],
    weaponProf: ['daggers', 'darts', 'slings', 'quarterstaffs', 'light_crossbow'],
    toolProf: [],
    hitDie: 6,
    subclassLevel: 2,
    spellProgression: 'full',
  },
  Artificer: {
    savingThrows: ['constitution', 'intelligence'],
    armorProf: ['light', 'medium', 'shields'],
    weaponProf: ['simple'],
    toolProf: ['thieves_tools', 'tinkers_tools'],
    hitDie: 8,
    subclassLevel: 3,
    spellProgression: 'half',
  },
} as const;

// ── Multiclassing prerequisites ─────────────────────────────────────────────

export interface MulticlassPrerequisite {
  /** At least one of these conditions must be satisfied (OR logic). */
  any?: Array<{ ability: string; minimum: number }>;
  /** All of these conditions must be satisfied (AND logic). */
  all?: Array<{ ability: string; minimum: number }>;
}

/**
 * D&D 5e 2024 multiclassing prerequisites per class.
 * When `any` is provided, satisfying ANY condition is enough.
 * When `all` is provided, ALL conditions must be met.
 */
export const MULTICLASS_PREREQUISITES: Record<string, MulticlassPrerequisite> = {
  Barbarian: { any: [{ ability: 'strength', minimum: 13 }] },
  Bard: { any: [{ ability: 'charisma', minimum: 13 }] },
  Cleric: { any: [{ ability: 'wisdom', minimum: 13 }] },
  Druid: { any: [{ ability: 'wisdom', minimum: 13 }] },
  Fighter: {
    any: [
      { ability: 'strength', minimum: 13 },
      { ability: 'dexterity', minimum: 13 },
    ],
  },
  Monk: {
    all: [
      { ability: 'dexterity', minimum: 13 },
      { ability: 'wisdom', minimum: 13 },
    ],
  },
  Paladin: {
    all: [
      { ability: 'strength', minimum: 13 },
      { ability: 'charisma', minimum: 13 },
    ],
  },
  Ranger: {
    all: [
      { ability: 'dexterity', minimum: 13 },
      { ability: 'wisdom', minimum: 13 },
    ],
  },
  Rogue: { any: [{ ability: 'dexterity', minimum: 13 }] },
  Sorcerer: { any: [{ ability: 'charisma', minimum: 13 }] },
  Warlock: { any: [{ ability: 'charisma', minimum: 13 }] },
  Wizard: { any: [{ ability: 'intelligence', minimum: 13 }] },
  Artificer: { any: [{ ability: 'intelligence', minimum: 13 }] },
} as const;

/**
 * Check whether a character's ability scores satisfy the multiclassing
 * prerequisite for the given target class.
 *
 * @param targetClass - Name of the class to multiclass into.
 * @param abilityScores - Map of ability name → score value.
 * @returns `true` if the prerequisite is met (or the class has no prerequisite).
 */
export function meetsMulticlassPrerequisite(
  targetClass: string,
  abilityScores: Record<string, number>,
): boolean {
  const prereq = MULTICLASS_PREREQUISITES[targetClass];
  if (!prereq) return true; // no known prerequisite → allow

  if (prereq.all) {
    return prereq.all.every(({ ability, minimum }) => (abilityScores[ability] ?? 0) >= minimum);
  }

  if (prereq.any) {
    return prereq.any.some(({ ability, minimum }) => (abilityScores[ability] ?? 0) >= minimum);
  }

  return true;
}

/**
 * Human-readable description of multiclassing prerequisites for a class.
 */
export function multiclassPrerequisiteLabel(targetClass: string): string {
  const prereq = MULTICLASS_PREREQUISITES[targetClass];
  if (!prereq) return 'No prerequisite';

  const fmt = (c: { ability: string; minimum: number }) =>
    `${c.ability.charAt(0).toUpperCase() + c.ability.slice(1)} ${c.minimum}+`;

  if (prereq.all) return prereq.all.map(fmt).join(' and ');
  if (prereq.any) return prereq.any.map(fmt).join(' or ');
  return 'No prerequisite';
}

/**
 * Get proficiency data for a class, with graceful fallback for unknown classes.
 */
export function getClassProficiencies(className: string): ClassProficiencies {
  return (
    CLASS_PROFICIENCIES[className] ?? {
      savingThrows: [],
      armorProf: [],
      weaponProf: [],
      toolProf: [],
      hitDie: 8,
      subclassLevel: 3,
      spellProgression: 'none' as const,
    }
  );
}
