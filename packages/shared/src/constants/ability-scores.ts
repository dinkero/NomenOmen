// ---------------------------------------------------------------------------
// Ability score constants — Milestone 1
// ---------------------------------------------------------------------------

/** The six D&D 5e ability names (lowercase). */
export const ABILITY_NAMES = [
  'strength',
  'dexterity',
  'constitution',
  'intelligence',
  'wisdom',
  'charisma',
] as const;

/** Union type of the six ability names. */
export type AbilityName = (typeof ABILITY_NAMES)[number];

/** Standard three-letter abbreviations. */
export const ABILITY_ABBREVIATIONS: Record<AbilityName, string> = {
  strength: 'STR',
  dexterity: 'DEX',
  constitution: 'CON',
  intelligence: 'INT',
  wisdom: 'WIS',
  charisma: 'CHA',
} as const;

/** A display-friendly label for each ability. */
export const ABILITY_LABELS: Record<AbilityName, string> = {
  strength: 'Strength',
  dexterity: 'Dexterity',
  constitution: 'Constitution',
  intelligence: 'Intelligence',
  wisdom: 'Wisdom',
  charisma: 'Charisma',
} as const;

/** Default score assigned to each ability on character creation. */
export const DEFAULT_ABILITY_SCORE = 10;

/** Minimum valid ability score. */
export const MIN_ABILITY_SCORE = 1;

/** Maximum valid ability score (natural). */
export const MAX_ABILITY_SCORE = 30;
