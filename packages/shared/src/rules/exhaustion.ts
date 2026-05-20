// ---------------------------------------------------------------------------
// Exhaustion Rules — D&D 5e 2024 — Phase D
// ---------------------------------------------------------------------------

/** 2024 Exhaustion: -2 per level to d20 Tests, -5ft speed per level, death at 10 */
export const MAX_EXHAUSTION = 10;

export interface ExhaustionEffects {
  d20Penalty: number;      // -2 per level
  speedReduction: number;  // -5 per level (in feet)
  dead: boolean;
}

export function getExhaustionEffects(level: number): ExhaustionEffects {
  const clamped = Math.max(0, Math.min(MAX_EXHAUSTION, level));
  return {
    d20Penalty: clamped * -2,
    speedReduction: clamped * 5,
    dead: clamped >= MAX_EXHAUSTION,
  };
}

/** Apply exhaustion penalty to a d20 roll */
export function applyExhaustionToRoll(roll: number, exhaustionLevel: number): number {
  const { d20Penalty } = getExhaustionEffects(exhaustionLevel);
  return roll + d20Penalty;
}

/** Apply exhaustion speed reduction */
export function applyExhaustionToSpeed(baseSpeed: number, exhaustionLevel: number): number {
  const { speedReduction } = getExhaustionEffects(exhaustionLevel);
  return Math.max(0, baseSpeed - speedReduction);
}
