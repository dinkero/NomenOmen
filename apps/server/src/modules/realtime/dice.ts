// ---------------------------------------------------------------------------
// Server-side dice roller — Milestone 4
// ---------------------------------------------------------------------------
// Supports compound expressions like:
//   2d6+3        — single die type with flat modifier
//   1d20         — single die, no modifier
//   3d8-1        — single die type with negative modifier
//   d20          — implicit count of 1
//   2d6+1d8      — multiple die types combined
//   2d6+1d8+5    — multiple die types with flat modifier
//   1d4+2d6+1d12+3 — full compound expression
//   2d20kh1+5    — advantage: roll 2d20, keep highest, add modifier
//   2d20kl1-2    — disadvantage: roll 2d20, keep lowest, add modifier

import type { DiceRollResult, DieGroup } from '@nomenomen/shared';

/**
 * Parse and evaluate a dice expression string.
 *
 * Supports compound expressions with multiple die groups (e.g. "2d6+1d8+5").
 * Also supports keep-highest / keep-lowest notation (e.g. "2d20kh1", "2d20kl1")
 * used for D&D 5e advantage/disadvantage rolls.
 *
 * All NdM groups are extracted and rolled; remaining numeric modifiers are
 * summed into a flat modifier.
 *
 * Returns a {@link DiceRollResult} or throws on invalid input.
 */
export function rollDice(expression: string): DiceRollResult {
  const trimmed = expression.trim().replace(/\s+/g, '');

  if (!trimmed) {
    throw new Error('Empty dice expression');
  }

  // Tokenize the expression into signed segments.
  // Prepend '+' so the first segment also has a sign for uniform processing.
  // E.g. "2d6+1d8-2" → ["+2d6", "+1d8", "-2"]
  // Also handles keep notation: "2d20kh1+5" → ["+2d20kh1", "+5"]
  const tokenized = (trimmed[0] === '-' ? trimmed : '+' + trimmed);
  const segmentRe = /[+-](?:\d*d\d+(?:k[hl]\d+)?|\d+)/gi;
  const segments = tokenized.match(segmentRe);

  if (!segments || segments.length === 0) {
    throw new Error(`Invalid dice expression: "${expression}"`);
  }

  const diceGroups: DieGroup[] = [];
  let flatModifier = 0;
  let hasAnyDie = false;

  for (const seg of segments) {
    // Separate sign from the rest
    const sign = seg[0] === '-' ? -1 : 1;
    const body = seg.slice(1); // strip sign

    const diceMatch = body.match(/^(\d*)d(\d+)(?:k([hl])(\d+))?$/i);
    if (diceMatch) {
      // Die group: NdM or NdMkhK / NdMklK
      const countStr = diceMatch[1];
      const sidesStr = diceMatch[2];
      const keepDir = diceMatch[3]?.toLowerCase() as 'h' | 'l' | undefined; // 'h' = keep highest, 'l' = keep lowest
      const keepCountStr = diceMatch[4];

      const count = !countStr || countStr === '' ? 1 : parseInt(countStr, 10);
      const sides = parseInt(sidesStr ?? '0', 10);
      const keepCount = keepCountStr ? parseInt(keepCountStr, 10) : undefined;

      if (count < 1 || count > 100) {
        throw new Error(`Die count must be between 1 and 100 (got ${count})`);
      }
      if (sides < 2 || sides > 1000) {
        throw new Error(`Die sides must be between 2 and 1000 (got ${sides})`);
      }
      if (keepCount !== undefined && (keepCount < 1 || keepCount > count)) {
        throw new Error(`Keep count must be between 1 and ${count} (got ${keepCount})`);
      }

      // Roll the dice (sign applied to the die group as a whole —
      // negative die groups are rare but supported, e.g. "2d6-1d4")
      const results: number[] = Array.from({ length: count }, () =>
        Math.floor(Math.random() * sides) + 1,
      );

      // Determine keptIndex for keep-highest / keep-lowest (only when keepCount === 1)
      let keptIndex: number | undefined;
      if (keepDir && keepCount === 1) {
        if (keepDir === 'h') {
          // Keep highest: find index of the maximum value
          keptIndex = results.indexOf(Math.max(...results));
        } else {
          // Keep lowest: find index of the minimum value
          keptIndex = results.indexOf(Math.min(...results));
        }
      }

      // For keep-notation groups, do NOT merge — they need their own keptIndex.
      // For normal groups, merge into existing group of same sides if possible
      // for cleaner output, but only when sign is positive.
      const existing = (sign === 1 && keptIndex === undefined)
        ? diceGroups.find((g) => g.sides === sides && g.keptIndex === undefined)
        : null;

      if (existing) {
        existing.count += count;
        existing.results.push(...results);
      } else {
        // For negative die groups we store the results as negative values
        // so the breakdown display shows correct values.
        diceGroups.push({
          count: count * sign,
          sides,
          results: sign === 1 ? results : results.map((r) => -r),
          ...(keptIndex !== undefined && { keptIndex }),
        });
      }

      hasAnyDie = true;
    } else {
      // Flat numeric modifier segment
      const num = parseInt(body, 10);
      if (isNaN(num)) {
        throw new Error(`Invalid token in dice expression: "${seg}"`);
      }
      flatModifier += sign * num;
    }
  }

  if (!hasAnyDie) {
    throw new Error(`No dice found in expression: "${expression}"`);
  }

  // Sum die results. For groups with keptIndex, only count the kept die.
  let diceSum = 0;
  for (const group of diceGroups) {
    if (group.keptIndex !== undefined) {
      // Advantage/disadvantage: only the kept die contributes
      diceSum += group.results[group.keptIndex] ?? 0;
    } else {
      // Normal: sum all results
      diceSum += group.results.reduce((a, b) => a + b, 0);
    }
  }
  const total = diceSum + flatModifier;

  return {
    expression,
    dice: diceGroups,
    modifier: flatModifier,
    total,
  };
}
