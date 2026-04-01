// ---------------------------------------------------------------------------
// Skill check calculations — Milestone 2
// Pure, framework-agnostic helpers.
// ---------------------------------------------------------------------------

import { abilityModifier } from './abilities.js';
import type { SkillName } from '../constants/skills.js';
import { SKILL_ABILITY } from '../constants/skills.js';

// ── Types ──────────────────────────────────────────────────────────────────

/**
 * Minimal set of ability scores needed to compute skill bonuses.
 * Matches the shape of `CharacterAbilityScores` (snake_case keys omitted for
 * framework-agnosticism; callers pass an object with all six scores).
 */
export interface AbilityScores {
  strength: number;
  dexterity: number;
  constitution: number;
  intelligence: number;
  wisdom: number;
  charisma: number;
}

/** A single row from the character_skills table. */
export interface SkillEntry {
  skillName: string;
  proficient: boolean;
  expertise: boolean;
}

// ── Helpers ────────────────────────────────────────────────────────────────

/**
 * Compute the ability modifier for the governing ability of a given skill.
 *
 * @param skill - The skill name.
 * @param scores - The character's ability scores.
 * @returns The integer modifier for the governing ability.
 */
export function skillAbilityModifier(
  skill: SkillName,
  scores: AbilityScores,
): number {
  const ability = SKILL_ABILITY[skill];
  return abilityModifier(scores[ability]);
}

/**
 * Compute the total bonus for a skill check.
 *
 * Formula (5e SRD):
 *   bonus = abilityModifier
 *         + proficiencyBonus (if proficient)
 *         + proficiencyBonus (again if expertise — i.e. double proficiency)
 *
 * @param skill - The skill name.
 * @param scores - The character's ability scores.
 * @param proficient - Whether the character is proficient.
 * @param expertise - Whether the character has expertise (doubles proficiency).
 * @param profBonus - The character's proficiency bonus.
 * @returns The total skill check modifier.
 */
export function skillBonus(
  skill: SkillName,
  scores: AbilityScores,
  proficient: boolean,
  expertise: boolean,
  profBonus: number,
): number {
  const base = skillAbilityModifier(skill, scores);
  if (expertise) return base + profBonus * 2;
  if (proficient) return base + profBonus;
  return base;
}

/**
 * Compute skill bonuses for all 18 skills in a single pass.
 *
 * @param scores - The character's ability scores.
 * @param skills - The character's skill proficiency entries.
 * @param profBonus - The character's proficiency bonus.
 * @returns A record mapping each SkillName to its total modifier.
 */
export function allSkillBonuses(
  scores: AbilityScores,
  skills: SkillEntry[],
  profBonus: number,
): Record<SkillName, number> {
  // Build a lookup from the stored entries
  const lookup = new Map(
    skills.map((s) => [s.skillName, s]),
  );

  const result = {} as Record<SkillName, number>;

  const skillNames = Object.keys(SKILL_ABILITY) as SkillName[];
  for (const skill of skillNames) {
    const entry = lookup.get(skill);
    result[skill] = skillBonus(
      skill,
      scores,
      entry?.proficient ?? false,
      entry?.expertise ?? false,
      profBonus,
    );
  }

  return result;
}

/**
 * Return the governing ability name for a given skill.
 *
 * Convenience re-export of the constant map, typed for use in rules logic.
 *
 * @param skill - The skill name.
 * @returns The governing ability name (lowercase).
 */
export function governingAbility(skill: SkillName): keyof AbilityScores {
  return SKILL_ABILITY[skill];
}

/**
 * Determine whether a passive skill score triggers a perception check
 * result (or any skill): passive = 10 + modifier.
 *
 * @param skillMod - The computed skill bonus (from `skillBonus`).
 * @returns Passive score.
 */
export function passiveScore(skillMod: number): number {
  return 10 + skillMod;
}
