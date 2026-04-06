// ---------------------------------------------------------------------------
// Server-side dice roller — Milestone 4
// ---------------------------------------------------------------------------
// Supports expressions like: 2d6+3, 1d20, 3d8-1, d20, 1d100+0

import type { DiceRollResult, DieGroup } from '@nomenomen/shared';

const DICE_EXPR_RE =
  /^(?:(\d+)d(\d+)|d(\d+))(([+-]\d+)*)$/i;

/**
 * Parse and evaluate a dice expression string.
 * Returns a {@link DiceRollResult} or throws on invalid input.
 */
export function rollDice(expression: string): DiceRollResult {
  const trimmed = expression.trim().replace(/\s+/g, '');

  // Extract leading NdM or dM and trailing +/- modifier
  const match = trimmed.match(/^(\d*)d(\d+)(([+-]\d+)*)$/i);

  if (!match) {
    throw new Error(`Invalid dice expression: "${expression}"`);
  }

  const countStr = match[1] ?? '';
  const sidesStr = match[2] ?? '6';
  const modStr = match[3] ?? '';

  const count = countStr === '' ? 1 : parseInt(countStr, 10);
  const sides = parseInt(sidesStr, 10);

  if (count < 1 || count > 100) {
    throw new Error('Die count must be between 1 and 100');
  }
  if (sides < 2 || sides > 1000) {
    throw new Error('Die sides must be between 2 and 1000');
  }

  // Roll each die
  const results: number[] = Array.from({ length: count }, () =>
    Math.floor(Math.random() * sides) + 1,
  );

  const diceGroup: DieGroup = { count, sides, results };

  // Parse flat modifier (handles e.g. "+5", "-2", "+3-1")
  let modifier = 0;
  if (modStr) {
    // Walk each +N or -N segment
    const mods = modStr.match(/[+-]\d+/g) ?? [];
    for (const m of mods) {
      modifier += parseInt(m, 10);
    }
  }

  const diceSum = results.reduce((a, b) => a + b, 0);
  const total = diceSum + modifier;

  return {
    expression,
    dice: [diceGroup],
    modifier,
    total,
  };
}
