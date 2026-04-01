// ---------------------------------------------------------------------------
// D&D 5e SRD rest and recharge constants — Milestone 2
// ---------------------------------------------------------------------------

/**
 * Rest types available in D&D 5e.
 * - `short_rest`: 1 hour of downtime; recovers some hit dice and short-rest resources.
 * - `long_rest`: 8 hours; recovers all HP, spent hit dice (half), all spell slots,
 *   and long-rest resources.
 */
export const REST_TYPES = ['short_rest', 'long_rest'] as const;
export type RestType = (typeof REST_TYPES)[number];

/**
 * Recharge cadences used by features, resources, and items.
 * Matches the `recharge` column in character_resources and character_features.
 */
export const RECHARGE_TYPES = [
  'short_rest',  // Recovers on short OR long rest (e.g., Ki Points, Bardic Inspiration)
  'long_rest',   // Recovers only on long rest (e.g., spell slots, Channel Divinity for most clerics)
  'dawn',        // Recovers at dawn (some racial and class features)
  'none',        // Does not recover automatically (manually tracked)
] as const;
export type RechargeType = (typeof RECHARGE_TYPES)[number];

/**
 * Hit Die sizes per class (duplicated here for convenience without importing classes).
 * Used during hit-die recovery on long rests.
 */
export const HIT_DIE_SIZES = [6, 8, 10, 12] as const;
export type HitDieSize = (typeof HIT_DIE_SIZES)[number];

/**
 * Minimum number of hit dice recovered on a long rest.
 * Per the 5e SRD: you recover max(1, floor(totalHitDice / 2)).
 */
export const LONG_REST_HIT_DICE_RECOVERY_DIVISOR = 2;

/**
 * Number of HP restored when spending one hit die during a short rest
 * is added to the die roll + constitution modifier.
 * (This is zero by default — the actual recovery is die roll + con modifier.)
 */
export const HIT_DIE_CON_MODIFIER_APPLIES = true;
