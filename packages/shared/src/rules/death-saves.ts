// ---------------------------------------------------------------------------
// Death Save Rules — D&D 5e (2024) — Phase C
// ---------------------------------------------------------------------------

export interface DeathSaveState {
  successes: number; // 0-3
  failures: number;  // 0-3
  stable: boolean;
  dead: boolean;
}

export function initialDeathSaveState(): DeathSaveState {
  return { successes: 0, failures: 0, stable: false, dead: false };
}

/** Process a death save roll. Returns new state. */
export function resolveDeathSave(state: DeathSaveState, roll: number): DeathSaveState {
  if (state.stable || state.dead) return state;

  const next = { ...state };

  if (roll === 20) {
    // Nat 20: regain 1 HP, reset saves
    return { successes: 0, failures: 0, stable: false, dead: false };
  }

  if (roll === 1) {
    // Nat 1: 2 failures
    next.failures = Math.min(3, next.failures + 2);
  } else if (roll >= 10) {
    next.successes = Math.min(3, next.successes + 1);
  } else {
    next.failures = Math.min(3, next.failures + 1);
  }

  if (next.failures >= 3) {
    next.dead = true;
  } else if (next.successes >= 3) {
    next.stable = true;
  }

  return next;
}

/** Process damage while at 0 HP. Returns new state. */
export function damageAtZeroHp(
  state: DeathSaveState,
  damage: number,
  maxHp: number,
  isCritical: boolean,
): DeathSaveState {
  if (state.dead) return state;

  // Massive damage: instant death
  if (damage >= maxHp) {
    return { ...state, dead: true, failures: 3 };
  }

  const next = { ...state, stable: false };
  const failuresToAdd = isCritical ? 2 : 1;
  next.failures = Math.min(3, next.failures + failuresToAdd);

  if (next.failures >= 3) {
    next.dead = true;
  }

  return next;
}

/** Check if a character needs a death save (at 0 HP, not stable/dead) */
export function needsDeathSave(hp: number, state: DeathSaveState): boolean {
  return hp <= 0 && !state.stable && !state.dead;
}
