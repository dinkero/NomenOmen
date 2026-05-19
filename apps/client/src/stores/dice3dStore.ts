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
// The 3D dice animation face-up values are captured when onRollComplete fires.
// resolveFromPhysics() overrides resolvedRoll with the physics-derived values
// so that the result banner shows what the roller actually saw.
// The physics roll is also forwarded to the server in dice:result so that the
// dice:roll_chat broadcast uses those same values — ensuring animation faces,
// the banner, and the chat message all show identical numbers for everyone.
//
// Spectators skip this store entirely: useSessionSocket's handleDiceRollChat
// adds the chat message to sessionStore immediately when dice:roll_chat
// arrives (all clients receive this broadcast after the roller confirms).
//
// Usage:
//   • useSessionSocket calls setPending(notation) + resolve(roll, messageId)
//     ONLY when the local user receives dice:roll_ack (they are the roller).
//   • The overlay plays the dice animation. When dice-box's onRollComplete
//     fires, resolveFromPhysics() overwrites resolvedRoll with the physics
//     face-up values and sets animationComplete=true to gate the banner.
//   • useSessionSocket subscribes to animationComplete and emits dice:result
//     (including the physics roll) so the server broadcasts those values.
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
    /**
     * Index into `results` of the die that was kept for the total.
     * Present only for advantage/disadvantage rolls (e.g. "2d20kh1").
     */
    keptIndex?: number;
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
  /**
   * Resolved roll result.  Initially set from the server ack; overwritten
   * with physics-derived values once onRollComplete fires so that the result
   * banner and the dice:result payload sent to the server both reflect the
   * face-up values the roller actually saw in the 3D animation.
   */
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
   * Converts the physics face-up values into a Dice3DRollResult and
   * overwrites resolvedRoll so the banner and dice:result payload both
   * reflect what the roller actually saw in the animation.
   * Also sets animationComplete = true to gate the banner and trigger the
   * useSessionSocket subscription that emits dice:result to the server.
   *
   * Falls back to the existing resolvedRoll when physicsGroups is empty
   * (e.g. dice-box errored) so the banner is never blank.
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

  resolveFromPhysics(physicsGroups) {
    // Convert the physics face-up values into a Dice3DRollResult so the
    // result banner and the dice:result payload both reflect exactly what the
    // roller saw in the 3D animation.  This overrides the server-rolled values
    // stored by resolve(), ensuring animation faces = banner = chat.
    //
    // IMPORTANT: buildPlainNotation strips modifiers from the notation sent to
    // dice-box (e.g. "1d20" not "1d20+5"), so physics groups always have
    // modifier=0.  We MUST use the server-authoritative modifier from the
    // existing resolvedRoll so the total shown in the banner and chat is correct.
    //
    // If physicsGroups is empty or malformed (e.g. dice-box errored) we fall
    // back to the existing resolvedRoll so the banner is never blank.
    set((state) => {
      let nextResolvedRoll = state.resolvedRoll;

      if (physicsGroups.length > 0) {
        // Build dice groups from physics data.  Each PhysicsRollGroup has
        // `rolls` (array of { value, sides }).
        const dice = physicsGroups.map((g, groupIdx) => {
          const results = g.rolls.map((r) => r.value);
          const sides = typeof g.sides === 'string' ? parseInt(g.sides, 10) : (g.sides as number);

          // Preserve keptIndex from the original server-rolled data if present.
          // For advantage/disadvantage rolls the server sets keptIndex, but we
          // need to recompute it for the physics-derived results since the
          // actual face-up values may differ from the pre-rolled server values.
          const origGroup = state.resolvedRoll?.dice[groupIdx];
          let keptIndex: number | undefined;
          if (origGroup?.keptIndex !== undefined && results.length > 1) {
            // Determine keep direction from the expression: kh = keep highest, kl = keep lowest
            const expr = state.resolvedRoll?.expression ?? '';
            const isKeepHighest = /kh\d/i.test(expr);
            if (isKeepHighest) {
              keptIndex = results.indexOf(Math.max(...results));
            } else {
              keptIndex = results.indexOf(Math.min(...results));
            }
          }

          return {
            count: results.length,
            sides,
            results,
            ...(keptIndex !== undefined && { keptIndex }),
          };
        });

        // Use the server-authoritative modifier (NOT from physics groups, which
        // are always 0 because dice-box never receives the modifier).
        const modifier = state.resolvedRoll?.modifier ?? 0;

        // Sum die results. For groups with keptIndex, only count the kept die.
        let diceSum = 0;
        for (const g of dice) {
          if (g.keptIndex !== undefined) {
            diceSum += g.results[g.keptIndex] ?? 0;
          } else {
            diceSum += g.results.reduce((a, b) => a + b, 0);
          }
        }
        const total = diceSum + modifier;

        nextResolvedRoll = {
          // Preserve metadata from the server ack (expression, rollerName, modifier).
          expression: state.resolvedRoll?.expression ?? '',
          rollerName: state.resolvedRoll?.rollerName,
          dice,
          modifier,
          total,
        };
      }

      return { resolvedRoll: nextResolvedRoll, animationComplete: true };
    });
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
