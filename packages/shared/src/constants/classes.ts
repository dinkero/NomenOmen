// ---------------------------------------------------------------------------
// D&D 5e SRD class constants — Milestone 1
// ---------------------------------------------------------------------------

/** The 12 base classes from the 5e SRD. */
export const CLASS_NAMES = [
  'Barbarian',
  'Bard',
  'Cleric',
  'Druid',
  'Fighter',
  'Monk',
  'Paladin',
  'Ranger',
  'Rogue',
  'Sorcerer',
  'Warlock',
  'Wizard',
] as const;

/** Union type of SRD class names. */
export type ClassName = (typeof CLASS_NAMES)[number];

/** Hit die size per class. */
export const CLASS_HIT_DICE: Record<ClassName, number> = {
  Barbarian: 12,
  Bard: 8,
  Cleric: 8,
  Druid: 8,
  Fighter: 10,
  Monk: 8,
  Paladin: 10,
  Ranger: 10,
  Rogue: 8,
  Sorcerer: 6,
  Warlock: 8,
  Wizard: 6,
} as const;
