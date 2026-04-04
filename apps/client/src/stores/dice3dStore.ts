// ---------------------------------------------------------------------------
// dice3dStore.ts — Zustand store for 3D dice animation state
//
// State machine:
//   idle  ──setPending()──▶  pending  ──setRolling()──▶  rolling
//   rolling ──resolve()──▶  settled  ──setAnimationComplete()──▶  (banner)
//   Any state ──dismiss()──▶  idle
//
// Key change from original: the result banner is now shown only AFTER the
// physics simulation fires onRollComplete (animationComplete === true).
// Chat messages are deferred the same way — they are stored as
// deferredChatMessage and flushed once animationComplete becomes true.
//
// Usage:
//   • ChatWidget calls setPending(notation) when the user clicks Roll.
//   • The overlay starts a single @value roll (no double-roll) and calls
//     setRolling() once dice-box has started the physics simulation.
//   • useSessionSocket calls resolve(roll) when the dice:roll broadcast
//     arrives, also storing the chat message via setDeferredChat().
//   • The overlay wires onRollComplete → setAnimationComplete().
//   • useSessionSocket subscribes to animationComplete and flushes the
//     deferred chat message when it becomes true.
//   • The overlay calls dismiss() after the banner auto-dismisses.
// ---------------------------------------------------------------------------

import { create } from 'zustand';
import { DICE_3D_ENABLED_KEY } from '../components/dice3d/dice3d.config';
import type { SessionChatMessage } from '../components/session/types';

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

  /**
   * True once dice-box's onRollComplete fires after the settled roll.
   * The result banner and chat message are withheld until this becomes true.
   */
  animationComplete: boolean;

  /**
   * Chat message that should be added to the session store only after the
   * dice animation completes, so the result doesn't appear in the log
   * while the dice are still mid-air.
   * When 3D dice are disabled, this is always null (message added immediately).
   */
  deferredChatMessage: SessionChatMessage | null;

  // ── Actions ──────────────────────────────────────────────────────────────

  /**
   * Enable or disable 3D dice. Persists the preference to localStorage.
   */
  setEnabled(enabled: boolean): void;

  /**
   * Called when ANY client (roller or spectator) receives the dice:roll
   * broadcast (or, for the roller, when they click Roll before the server
   * responds). Transitions from idle → pending so the overlay can start.
   */
  setPending(notation: string): void;

  /**
   * Called by the Dice3DOverlay once dice-box has started the physics
   * simulation (so we know it's actually rolling).
   */
  setRolling(): void;

  /**
   * Called by useSessionSocket when the dice:roll broadcast arrives.
   * Provides the authoritative die values for the overlay to settle on.
   * The chat message is deferred here and flushed after animationComplete.
   */
  resolve(roll: Dice3DRollResult, deferredMsg: SessionChatMessage): void;

  /**
   * Called by the Dice3DOverlay when dice-box's onRollComplete fires —
   * i.e. the physics simulation has finished and dice are visually at rest.
   * This gates both the result banner and the deferred chat message.
   */
  setAnimationComplete(): void;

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
  animationComplete: false,
  deferredChatMessage: null,

  setEnabled(enabled) {
    try {
      localStorage.setItem(DICE_3D_ENABLED_KEY, String(enabled));
    } catch {
      // Ignore storage errors (e.g. private browsing)
    }
    set({ isEnabled: enabled });
  },

  setPending(notation) {
    set({
      phase: 'pending',
      pendingNotation: notation,
      resolvedRoll: null,
      animationComplete: false,
      deferredChatMessage: null,
    });
  },

  setRolling() {
    set((s) => (s.phase === 'pending' ? { phase: 'rolling' } : {}));
  },

  resolve(roll, deferredMsg) {
    set({ resolvedRoll: roll, phase: 'settled', deferredChatMessage: deferredMsg });
  },

  setAnimationComplete() {
    set({ animationComplete: true });
  },

  dismiss() {
    set({
      phase: 'idle',
      pendingNotation: null,
      resolvedRoll: null,
      animationComplete: false,
      deferredChatMessage: null,
    });
  },
}));
