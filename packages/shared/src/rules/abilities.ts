// ---------------------------------------------------------------------------
// Ability score calculations — Milestone 1
// ---------------------------------------------------------------------------

/**
 * Compute the ability modifier for a given score.
 *
 * Per the 5e SRD: modifier = floor((score − 10) / 2)
 *
 * @param score - The ability score (typically 1–30).
 * @returns The integer modifier (can be negative).
 */
export function abilityModifier(score: number): number {
  return Math.floor((score - 10) / 2);
}

/**
 * Compute the proficiency bonus for a given character level.
 *
 * Per the 5e SRD: +2 at levels 1–4, +3 at 5–8, +4 at 9–12, +5 at 13–16, +6 at 17–20.
 * Formula: floor((level - 1) / 4) + 2
 *
 * @param level - Character level (1–20).
 * @returns The proficiency bonus.
 */
export function proficiencyBonus(level: number): number {
  return Math.floor((level - 1) / 4) + 2;
}
