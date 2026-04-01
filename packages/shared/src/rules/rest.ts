// ---------------------------------------------------------------------------
// Rest mechanics — Milestone 2
// Pure, framework-agnostic helpers covering:
//   - Short rest: hit die recovery, short-rest resource recharge
//   - Long rest: full HP recovery, hit dice recovery, long-rest resource recharge
//   - Pact magic slot recovery (short rest)
// ---------------------------------------------------------------------------

import { abilityModifier } from './abilities.js';
import type { RechargeType } from '../constants/rest.js';
import { LONG_REST_HIT_DICE_RECOVERY_DIVISOR } from '../constants/rest.js';

// ── Types ──────────────────────────────────────────────────────────────────

/** A tracked resource (class resource or feature uses). */
export interface ResourceEntry {
  id: string;
  current: number;
  max: number;
  recharge: RechargeType;
}

/** Current HP state of a character. */
export interface HitPointState {
  current: number;
  max: number;
  temp: number;
}

/** Hit dice state of a character (one entry per class). */
export interface HitDiceState {
  /** Total hit dice of this type (= class level). */
  total: number;
  /** Hit die size (e.g. 8 for d8). */
  size: number;
  /** How many dice are currently spent (0 = all available). */
  spent: number;
}

/** Short rest result payload. */
export interface ShortRestResult {
  hp: HitPointState;
  hitDice: HitDiceState[];
  resources: ResourceEntry[];
}

/** Long rest result payload. */
export interface LongRestResult {
  hp: HitPointState;
  hitDice: HitDiceState[];
  resources: ResourceEntry[];
}

// ── Short rest ─────────────────────────────────────────────────────────────

/**
 * Spend one or more hit dice during a short rest.
 *
 * Per the 5e SRD: roll d(size) + CON modifier per die spent (minimum 0 healed).
 * This function accepts pre-rolled results; callers provide the dice rolls.
 *
 * @param hp - Current HP state.
 * @param hitDice - Hit dice state array (modified in-place copy).
 * @param rolls - Array of `{ size, roll }` for each die spent (roll = die result, not including con mod).
 * @param conScore - Constitution ability score.
 * @returns Updated HP and hit dice state.
 */
export function spendHitDice(
  hp: HitPointState,
  hitDice: HitDiceState[],
  rolls: { size: number; roll: number }[],
  conScore: number,
): { hp: HitPointState; hitDice: HitDiceState[] } {
  const conMod = abilityModifier(conScore);
  let totalHealed = 0;

  // Build mutable copies
  const updatedDice = hitDice.map((hd) => ({ ...hd }));

  for (const { size, roll } of rolls) {
    // Find matching die type and mark it spent
    const dieEntry = updatedDice.find(
      (hd) => hd.size === size && hd.spent < hd.total,
    );
    if (!dieEntry) continue; // no dice of that size available
    dieEntry.spent += 1;
    totalHealed += Math.max(0, roll + conMod);
  }

  const newCurrent = Math.min(hp.current + totalHealed, hp.max);
  return {
    hp: { ...hp, current: newCurrent },
    hitDice: updatedDice,
  };
}

/**
 * Recharge resources that recover on a short rest.
 *
 * Per the 5e SRD, resources marked `short_rest` recover on short OR long rest.
 *
 * @param resources - Current resource array.
 * @returns New resource array with short-rest resources fully recharged.
 */
export function rechargeShortRestResources(
  resources: ResourceEntry[],
): ResourceEntry[] {
  return resources.map((r) =>
    r.recharge === 'short_rest' ? { ...r, current: r.max } : { ...r },
  );
}

/**
 * Apply a short rest: recharge short-rest resources.
 * HP changes (hit die spending) are handled separately via `spendHitDice`.
 *
 * @param resources - Character's resource array.
 * @returns Updated resources.
 */
export function applyShortRest(resources: ResourceEntry[]): ResourceEntry[] {
  return rechargeShortRestResources(resources);
}

// ── Long rest ──────────────────────────────────────────────────────────────

/**
 * Compute the number of hit dice recovered on a long rest.
 *
 * Per the 5e SRD: recover max(1, floor(totalHitDice / 2)).
 *
 * @param totalHitDice - The character's total hit die count across all classes.
 * @returns Number of hit dice to restore.
 */
export function longRestHitDiceRecovery(totalHitDice: number): number {
  return Math.max(1, Math.floor(totalHitDice / LONG_REST_HIT_DICE_RECOVERY_DIVISOR));
}

/**
 * Apply hit dice recovery after a long rest, distributing recovered dice
 * across all hit die groups (largest die first, by convention).
 *
 * @param hitDice - Current hit dice state.
 * @returns Updated hit dice state.
 */
export function recoverHitDiceAfterLongRest(
  hitDice: HitDiceState[],
): HitDiceState[] {
  const totalHitDice = hitDice.reduce((sum, hd) => sum + hd.total, 0);
  let toRecover = longRestHitDiceRecovery(totalHitDice);

  // Sort descending by die size to distribute from largest first
  const sorted = [...hitDice].sort((a, b) => b.size - a.size);

  const result = sorted.map((hd) => {
    if (toRecover <= 0) return { ...hd };
    const canRecover = Math.min(hd.spent, toRecover);
    toRecover -= canRecover;
    return { ...hd, spent: hd.spent - canRecover };
  });

  return result;
}

/**
 * Recharge resources that recover on a long rest (includes short_rest resources).
 *
 * @param resources - Current resource array.
 * @returns New resource array with long-rest (and short-rest) resources recharged.
 */
export function rechargeLongRestResources(
  resources: ResourceEntry[],
): ResourceEntry[] {
  return resources.map((r) =>
    r.recharge === 'long_rest' || r.recharge === 'short_rest'
      ? { ...r, current: r.max }
      : { ...r },
  );
}

/**
 * Apply a long rest to a character:
 * - Fully restores HP.
 * - Clears temporary HP.
 * - Recovers hit dice (up to half total, minimum 1).
 * - Recharges all long-rest and short-rest resources.
 *
 * Spell slots are reset separately on the server (set `used = 0` for all rows).
 *
 * @param hp - Current HP state.
 * @param hitDice - Current hit dice state.
 * @param resources - Character's resource array.
 * @returns LongRestResult with fully refreshed values.
 */
export function applyLongRest(
  hp: HitPointState,
  hitDice: HitDiceState[],
  resources: ResourceEntry[],
): LongRestResult {
  const restoredHp: HitPointState = {
    current: hp.max,
    max: hp.max,
    temp: 0, // temp HP is always lost on long rest
  };

  const recoveredDice = recoverHitDiceAfterLongRest(hitDice);
  const rechargedResources = rechargeLongRestResources(resources);

  return {
    hp: restoredHp,
    hitDice: recoveredDice,
    resources: rechargedResources,
  };
}

// ── Pact magic recovery ─────────────────────────────────────────────────────

/**
 * Recharge Warlock pact magic slots on a short rest.
 * Pact slots recover fully on short OR long rest (unlike standard spell slots).
 *
 * @param totalPactSlots - Maximum pact slot count for the character's Warlock level.
 * @returns Remaining used count after recovery (always 0 — fully recovered).
 */
export function recoverPactSlots(_totalPactSlots: number): number {
  return 0; // used is reset to 0
}

// ── Condition / dawn recharge ───────────────────────────────────────────────

/**
 * Recharge resources that recover at dawn.
 * In practice this is identical to a long rest recharge for "dawn" resources.
 *
 * @param resources - Current resource array.
 * @returns Updated resources with `dawn` resources recharged.
 */
export function rechargeDawnResources(
  resources: ResourceEntry[],
): ResourceEntry[] {
  return resources.map((r) =>
    r.recharge === 'dawn' ? { ...r, current: r.max } : { ...r },
  );
}

// ── Utilities ──────────────────────────────────────────────────────────────

/**
 * Return the total number of available hit dice (not yet spent).
 *
 * @param hitDice - Hit dice state array.
 * @returns Total available hit dice across all classes.
 */
export function availableHitDice(hitDice: HitDiceState[]): number {
  return hitDice.reduce((sum, hd) => sum + (hd.total - hd.spent), 0);
}

/**
 * Determine whether a resource recharges on a given rest type.
 *
 * @param recharge - The resource's recharge cadence.
 * @param restType - The type of rest being taken.
 * @returns `true` if the resource should be recharged.
 */
export function rechargesOnRest(
  recharge: RechargeType,
  restType: 'short_rest' | 'long_rest',
): boolean {
  if (restType === 'short_rest') return recharge === 'short_rest';
  // long_rest recovers both long_rest and short_rest resources
  return recharge === 'long_rest' || recharge === 'short_rest';
}
