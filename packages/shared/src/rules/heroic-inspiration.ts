// ---------------------------------------------------------------------------
// Heroic Inspiration — D&D 5e 2024 — Phase D
// ---------------------------------------------------------------------------

/** In 2024 rules, rolling nat 1 on a d20 Test grants Heroic Inspiration */
export function grantsHeroicInspiration(roll: number): boolean {
  return roll === 1;
}

/** Check if Heroic Inspiration can be used (must have it, then loses it) */
export function useHeroicInspiration(hasInspiration: boolean): {
  canUse: boolean;
  newState: boolean;
} {
  if (!hasInspiration) return { canUse: false, newState: false };
  return { canUse: true, newState: false };
}

/** Heroic Inspiration lets you reroll any d20 Test */
export function heroicInspirationReroll(originalRoll: number, newRoll: number): number {
  // You must use the new roll
  return newRoll;
}
