// ---------------------------------------------------------------------------
// D&D 5e SRD skill constants — Milestone 2
// ---------------------------------------------------------------------------

import type { AbilityName } from './ability-scores.js';

/**
 * The 18 skills defined in the D&D 5e SRD.
 * Order matches the Player's Handbook.
 */
export const SKILL_NAMES = [
  'Acrobatics',
  'Animal Handling',
  'Arcana',
  'Athletics',
  'Deception',
  'History',
  'Insight',
  'Intimidation',
  'Investigation',
  'Medicine',
  'Nature',
  'Perception',
  'Performance',
  'Persuasion',
  'Religion',
  'Sleight of Hand',
  'Stealth',
  'Survival',
] as const;

/** Union type of all 18 SRD skill names. */
export type SkillName = (typeof SKILL_NAMES)[number];

/**
 * The governing ability for each skill.
 * Per the 5e SRD (Basic Rules, Chapter 7).
 */
export const SKILL_ABILITY: Record<SkillName, AbilityName> = {
  Acrobatics: 'dexterity',
  'Animal Handling': 'wisdom',
  Arcana: 'intelligence',
  Athletics: 'strength',
  Deception: 'charisma',
  History: 'intelligence',
  Insight: 'wisdom',
  Intimidation: 'charisma',
  Investigation: 'intelligence',
  Medicine: 'wisdom',
  Nature: 'intelligence',
  Perception: 'wisdom',
  Performance: 'charisma',
  Persuasion: 'charisma',
  Religion: 'intelligence',
  'Sleight of Hand': 'dexterity',
  Stealth: 'dexterity',
  Survival: 'wisdom',
} as const;

/** Short "slug" identifier for each skill (for DB / API keys). */
export const SKILL_SLUGS: Record<SkillName, string> = {
  Acrobatics: 'acrobatics',
  'Animal Handling': 'animal_handling',
  Arcana: 'arcana',
  Athletics: 'athletics',
  Deception: 'deception',
  History: 'history',
  Insight: 'insight',
  Intimidation: 'intimidation',
  Investigation: 'investigation',
  Medicine: 'medicine',
  Nature: 'nature',
  Perception: 'perception',
  Performance: 'performance',
  Persuasion: 'persuasion',
  Religion: 'religion',
  'Sleight of Hand': 'sleight_of_hand',
  Stealth: 'stealth',
  Survival: 'survival',
} as const;
