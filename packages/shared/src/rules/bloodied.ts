// ---------------------------------------------------------------------------
// Bloodied Status — D&D 5e 2024 — Phase D
// ---------------------------------------------------------------------------

/** A creature is Bloodied when HP ≤ half max HP */
export function isBloodied(currentHp: number, maxHp: number): boolean {
  return currentHp > 0 && currentHp <= Math.floor(maxHp / 2);
}

/** Get bloodied threshold for a given max HP */
export function bloodiedThreshold(maxHp: number): number {
  return Math.floor(maxHp / 2);
}
