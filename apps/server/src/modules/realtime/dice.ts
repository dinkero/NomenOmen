// ---------------------------------------------------------------------------
// Server-side dice roller — Milestone 4
// ---------------------------------------------------------------------------
// Supports compound expressions like:
//   2d6+3      — single die type with flat modifier
//   1d20       — single die, no modifier
//   3d8-1      — single die type with negative modifier
//   d20        — implicit count of 1
//   2d6+1d8    — multiple die types combined
//   2d6+1d8+5  — multiple die types with flat modifier
//   1d4+2d6+1d12+3 — full compound expression

import type { DiceRollResult, DieGroup } from '@nomenomen/shared';

/**
 * Parse and evaluate a dice expression string.
 *
 * Supports compound expressions with multiple die groups (e.g. "2d6+1d8+5").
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
  const tokenized = (trimmed[0] === '-' ? trimmed : '+' + trimmed);
  const segmentRe = /[+-](?:\d*d\d+|\d+)/gi;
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

    const diceMatch = body.match(/^(\d*)d(\d+)$/i);
    if (diceMatch) {
      // Die group: NdM
      const countStr = diceMatch[1];
      const sidesStr = diceMatch[2];

      const count = !countStr || countStr === '' ? 1 : parseInt(countStr, 10);
      const sides = parseInt(sidesStr ?? '0', 10);

      if (count < 1 || count > 100) {
        throw new Error(`Die count must be between 1 and 100 (got ${count})`);
      }
      if (sides < 2 || sides > 1000) {
        throw new Error(`Die sides must be between 2 and 1000 (got ${sides})`);
      }

      // Roll the dice (sign applied to the die group as a whole —
      // negative die groups are rare but supported, e.g. "2d6-1d4")
      const results: number[] = Array.from({ length: count }, () =>
        Math.floor(Math.random() * sides) + 1,
      );

      // Merge into existing group of same sides if possible for cleaner output,
      // but only when sign is positive (negative die groups stay separate).
      const existing = sign === 1
        ? diceGroups.find((g) => g.sides === sides)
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

  // Sum all individual die results (already signed via stored values)
  const allResults: number[] = diceGroups.flatMap((g) => g.results);
  const diceSum = allResults.reduce((a, b) => a + b, 0);
  const total = diceSum + flatModifier;

  return {
    expression,
    dice: diceGroups,
    modifier: flatModifier,
    total,
  };
}
