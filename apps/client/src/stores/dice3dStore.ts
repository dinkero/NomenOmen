// ---------------------------------------------------------------------------
// dice3dStore.ts — Zustand store for 3D dice animation state
//
// State machine (roller's client only — spectators never enter this FSM):
//   idle  ──setPending()──▶  pending  ──setRolling()──▶  rolling
//   Any state ──resolve()──▶  settled  ──setAnimationComplete()──▶  (banner)
//   Any state ──dismiss()──▶  idle
//
// The result banner is shown only AFTER the physics simulation fires
// onRollComplete (animationComplete === true).
//
// Two-phase dice protocol:
//   1. Roller receives dice:roll_ack from server (private socket emit).
//      resolve(roll, messageId) is called — stores the result and the
//      messageId needed to confirm back to the server.
//   2. Dice3DOverlay plays the animation. When onRollComplete fires,
//      resolveFromPhysics() sets animationComplete = true.
//   3. useSessionSocket subscribes to animationComplete and emits
//      dice:result to the server with pendingMessageId.
//   4. Server broadcasts dice:roll_chat to the campaign room.
//
// resolve() always resets animationComplete to false so each new roll
// guarantees a clean false → true transition when resolveFromPhysics()
// fires, even if a second roll arrives while the first banner is visible.
//
// The 3D dice animation is purely cosmetic.  The physics face-up values are
// intentionally ignored; the server-authoritative roll result is used for
// both the result banner and the chat message so every player sees the same
// values.
//
// Spectators skip this store entirely: useSessionSocket's handleDiceRollChat
// adds the chat message to sessionStore immediately when dice:roll_chat
// arrives (all clients receive this broadcast after the roller confirms).
//
// Usage:
//   • useSessionSocket calls setPending(notation) + resolve(roll, messageId)
//     ONLY when the local user receives dice:roll_ack (they are the roller).
//   • The overlay plays a cosmetic dice animation. When dice-box's
//     onRollComplete fires, resolveFromPhysics() sets animationComplete=true
//     (without overriding any values) to gate the banner.
//   • useSessionSocket subscribes to animationComplete and emits dice:result.
//   • The overlay calls dismiss() after the banner auto-dismisses.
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

/**
 * Shape of a single roll group returned by dice-box's onRollComplete callback.
 * Each group corresponds to one dice notation term (e.g. "2d6").
 */
export interface PhysicsRollGroup {
  /** die type, e.g. "d20" */
  dieType: string;
  /** number of dice in this group */
  qty: number;
  /** faces on each die */
  sides: number | string;
  /** flat modifier for this group */
  modifier: number;
  /** total value of the group (sum of rolls + modifier) */
  value: number;
  /** individual die results */
  rolls: Array<{ value: number; sides: number | string; dieType: string }>;
}

interface Dice3DState {
  /** Whether the 3D dice overlay is enabled (user preference) */
  isEnabled: boolean;
  /** Current animation phase */
  phase: AnimationPhase;
  /** Notation string from the pending roll request */
  pendingNotation: string | null;
  /** Resolved roll result from the server (server-authoritative) */
  resolvedRoll: Dice3DRollResult | null;

  /**
   * True once dice-box's onRollComplete fires after the settled roll.
   * The result banner is withheld until this becomes true.
   * useSessionSocket watches this to emit dice:result to the server.
   */
  animationComplete: boolean;

  /**
   * The messageId from the dice:roll_ack payload.
   * Used by useSessionSocket to send dice:result back to the server once
   * animationComplete becomes true.  Cleared on dismiss().
   */
  pendingMessageId: string | null;

  // ── Actions ──────────────────────────────────────────────────────────────

  /**
   * Enable or disable 3D dice. Persists the preference to localStorage.
   */
  setEnabled(enabled: boolean): void;

  /**
   * Called on the roller's client when the dice:roll_ack arrives.
   * Transitions from idle → pending so the overlay becomes visible.
   * Spectators never call this — they receive the chat result via dice:roll_chat.
   */
  setPending(notation: string): void;

  /**
   * Called by the Dice3DOverlay once dice-box has started the physics
   * simulation (so we know it's actually rolling).
   */
  setRolling(): void;

  /**
   * Called by useSessionSocket on the roller's client when dice:roll_ack
   * arrives.  Stores the server-authoritative roll result and the messageId
   * needed to confirm back to the server after animation completes.
   *
   * Also resets animationComplete to false so that each new resolve() call
   * always produces a clean false → true transition when resolveFromPhysics()
   * fires, ensuring the dice:result emit subscription always triggers even when
   * a second roll arrives before the first has been dismissed.
   */
  resolve(roll: Dice3DRollResult, messageId: string): void;

  /**
   * Called by the Dice3DOverlay when dice-box's onRollComplete fires.
   * Gates the result banner by setting animationComplete = true.
   * The server-authoritative resolvedRoll is kept unchanged.
   *
   * The 3D dice animation is purely cosmetic — the face-up values from the
   * local physics simulation are intentionally ignored.
   */
  resolveFromPhysics(physicsGroups: PhysicsRollGroup[]): void;

  /**
   * Called by the Dice3DOverlay when dice-box's onRollComplete fires —
   * i.e. the physics simulation has finished and dice are visually at rest.
   * This gates the result banner.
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
  pendingMessageId: null,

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
      pendingMessageId: null,
    });
  },

  setRolling() {
    set((s) => (s.phase === 'pending' ? { phase: 'rolling' } : {}));
  },

  resolve(roll, messageId) {
    // Reset animationComplete to false so that when resolveFromPhysics() later
    // sets it to true, the dice:result emit subscription in useSessionSocket
    // always sees a clean false → true transition — even if this resolve()
    // is called while a previous roll's animation is still completing
    // (phase !== 'idle', animationComplete still true from the prior cycle).
    // Without this reset the subscription's `!prevState.animationComplete`
    // guard blocks the emit and the server never gets the confirmation.
    set({
      resolvedRoll: roll,
      phase: 'settled',
      animationComplete: false,
      pendingMessageId: messageId,
    });
  },

  resolveFromPhysics(_physicsGroups) {
    // The 3D dice animation is purely cosmetic.  We intentionally ignore the
    // physics face-up values and keep the server-authoritative resolvedRoll
    // unchanged so that the result banner shows the correct server values.
    //
    // Setting animationComplete triggers the useSessionSocket subscription
    // which emits dice:result to the server, causing it to broadcast
    // dice:roll_chat to the campaign room.
    set({ animationComplete: true });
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
      pendingMessageId: null,
    });
  },
}));
