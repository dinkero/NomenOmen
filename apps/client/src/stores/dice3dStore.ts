// ---------------------------------------------------------------------------
// dice3dStore.ts — Zustand store for 3D dice animation state
//
// State machine:
//   idle  ──setPending()──▶  pending  ──setRolling()──▶  rolling
//   rolling ──resolve()──▶  settled  ──dismiss()──▶  idle
//   Any state ──dismiss()──▶  idle
//
// Usage:
//   • ChatWidget calls setPending(notation) when the user clicks Roll.
//     This signals the overlay to start a generic tumble animation.
//   • useSessionSocket calls resolve(roll) when the dice:roll broadcast
//     arrives. The overlay snaps/settles dice to the authoritative values.
//   • The overlay calls dismiss() after the result banner auto-dismisses.
// ---------------------------------------------------------------------------

import { create } from 'zustand';
import { DICE_3D_ENABLED_KEY } from '../components/dice3d/dice3d.config';

// ── Types ─────────────────────────────────────────────────────────────────────

/** Mirrors the DiceRollResult shape from the server broadcast */
export interface Dice3DRollResult {
  /** Original notation, e.g. "2d20+5" */
  expression: string;
  /** Per-die group: [{count, sides, results:[17,4]}, …] */
  dice: Array<{
    count: number;
    sides: number;
    results: number[];
  }>;
  /** Sum of all modifiers */
  modifier: number;
  /** Grand total including modifier */
  total: number;
  /** Display name of the roller */
  rollerName?: string;
}

type AnimationPhase = 'idle' | 'pending' | 'rolling' | 'settled';

interface Dice3DState {
  /** Whether the 3D dice overlay is enabled (user preference) */
  isEnabled: boolean;
  /** Current animation phase */
  phase: AnimationPhase;
  /** Notation string from the pending roll request */
  pendingNotation: string | null;
  /** Resolved roll result from the server */
  resolvedRoll: Dice3DRollResult | null;

  // ── Actions ──────────────────────────────────────────────────────────────

  /**
   * Enable or disable 3D dice. Persists the preference to localStorage.
   */
  setEnabled(enabled: boolean): void;

  /**
   * Called when the user clicks Roll, before the server responds.
   * Transitions from idle → pending so the overlay can start tumbling.
   */
  setPending(notation: string): void;

  /**
   * Called by the Dice3DOverlay once the dice-box instance has started
   * the physics simulation (so we know it's actually rolling).
   */
  setRolling(): void;

  /**
   * Called by useSessionSocket when the dice:roll broadcast arrives.
   * Provides the authoritative die values for the overlay to settle on.
   */
  resolve(roll: Dice3DRollResult): void;

  /**
   * Dismiss the overlay and return to idle.
   * Called automatically after the banner timer, or manually by the user.
   */
  dismiss(): void;
}

// ── Store ─────────────────────────────────────────────────────────────────────

function readEnabledPref(): boolean {
  try {
    const v = localStorage.getItem(DICE_3D_ENABLED_KEY);
    // Default to enabled if no preference set
    return v === null ? true : v === 'true';
  } catch {
    return true;
  }
}

export const useDice3DStore = create<Dice3DState>((set) => ({
  isEnabled: readEnabledPref(),
  phase: 'idle',
  pendingNotation: null,
  resolvedRoll: null,

  setEnabled(enabled) {
    try {
      localStorage.setItem(DICE_3D_ENABLED_KEY, String(enabled));
    } catch {
      // Ignore storage errors (e.g. private browsing)
    }
    set({ isEnabled: enabled });
  },

  setPending(notation) {
    set({ phase: 'pending', pendingNotation: notation, resolvedRoll: null });
  },

  setRolling() {
    set((s) => (s.phase === 'pending' ? { phase: 'rolling' } : {}));
  },

  resolve(roll) {
    set({ resolvedRoll: roll, phase: 'settled' });
  },

  dismiss() {
    set({ phase: 'idle', pendingNotation: null, resolvedRoll: null });
  },
}));
