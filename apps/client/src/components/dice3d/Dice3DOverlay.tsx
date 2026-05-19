// ---------------------------------------------------------------------------
// Dice3DOverlay.tsx — Fullscreen fixed overlay that renders 3D dice
//
// Lifecycle (roller only — spectators skip this entirely):
//   1. Overlay mounts once inside MapPage, always in the DOM but invisible
//      when phase === 'idle'.
//   2. When phase transitions to 'settled' (server result arrived on the
//      roller's client), dice-box is lazy-loaded if needed and plays a
//      cosmetic roll animation with the plain die-count notation (e.g. "2d20").
//   3. dice-box fires onRollComplete when the physics simulation finishes.
//      Only then does the result banner appear. Auto-dismiss starts from
//      this moment. The roller's socket emits dice:result to the server,
//      which broadcasts dice:roll_chat to the campaign room.
//   4. The user can click the overlay or press Escape to dismiss early.
//
// Visibility model (server-authoritative result, cosmetic animation):
//   - The 3D animation is shown ONLY on the rolling client. Spectators never
//     see the overlay; they receive the chat result immediately when the
//     dice:roll_chat broadcast arrives (useSessionSocket's handleDiceRollChat).
//   - @3d-dice/dice-box runs a non-deterministic physics simulation locally.
//     The face-up values from the physics engine are intentionally ignored.
//   - When onRollComplete fires, resolveFromPhysics() simply sets
//     animationComplete = true to gate the result banner and chat flush.
//     The server-authoritative resolvedRoll is used for the banner.
//     After onRollComplete, the roller emits dice:result so the server
//     can broadcast dice:roll_chat to all players in the campaign room.
//   - Spectators always see the server-authoritative result (no 3D animation).
//   - The result banner is withheld until onRollComplete fires, so the
//     roller never sees the total while dice are still mid-air.
//
// Performance:
//   - dice-box is imported dynamically so it does not inflate the initial
//     JS bundle. The module is only fetched on first roll.
//   - The canvas container is always rendered; dice-box attaches to it once
//     and reuses the WebWorker + WebGL context across multiple rolls.
// ---------------------------------------------------------------------------

import { useEffect, useRef, useState, useCallback } from 'react';
import { useDice3DStore } from '../../stores/dice3dStore';
import type { PhysicsRollGroup } from '../../stores/dice3dStore';
import {
  DICE_BOX_CONFIG,
  DICE_BOX_SELECTOR,
  DICE_RESULT_DISMISS_MS,
  DICE_ROLL_TIMEOUT_MS,
} from './dice3d.config';

// ── Types ─────────────────────────────────────────────────────────────────────

// Loose type for the dice-box instance (no official TS types)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DiceBoxInstance = any;

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Build a plain dice-box notation array from the authoritative roll result.
 * Returns one string per die group (e.g. ["2d6", "1d8"]).
 *
 * dice-box accepts an array of notation strings — each is parsed independently
 * and all groups are rolled together in a single physics simulation.
 * Passing a space-joined string ("2d6 1d8") does NOT work; the parser only
 * handles one NdM token per string. Array form is the correct multi-group API.
 *
 * Negative-count groups (subtracted die pools) are skipped — they are
 * cosmetic-only and the physics engine cannot animate negative dice.
 */
function buildDiceBoxNotation(
  dice: Array<{ count: number; sides: number; results: number[] }>,
): string[] {
  return dice
    .filter((group) => group.count > 0)
    .map((group) => `${group.count}d${group.sides}`);
}

/** Check basic WebGL support to decide if 3D dice can run at all. */
function isWebGLAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return !!(
      canvas.getContext('webgl2') ||
      canvas.getContext('webgl') ||
      canvas.getContext('experimental-webgl')
    );
  } catch {
    return false;
  }
}

/** Check if the user prefers reduced motion */
function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// ── Sub-components ────────────────────────────────────────────────────────────

interface ResultBannerProps {
  roll: NonNullable<ReturnType<typeof useDice3DStore.getState>['resolvedRoll']>;
  onDismiss: () => void;
}

/**
 * Simplified result banner.
 * Shows: "[RollerName rolled] Rolled N" — avoids the redundant "1d20 13 = 13" format.
 * For advantage/disadvantage rolls, shows both dice with the discarded one struck through.
 * Individual die faces are listed only when there are multiple dice.
 */
function ResultBanner({ roll, onDismiss }: ResultBannerProps) {
  // Detect advantage/disadvantage: a die group with keptIndex set
  const advGroup = roll.dice.find((g) => g.keptIndex !== undefined);
  const isAdvantageRoll = !!advGroup;

  // For non-advantage rolls, show normal multi-dice breakdown
  const allRolls = roll.dice.flatMap((g) => g.results);
  const hasMultipleDice = allRolls.length > 1;

  return (
    <div
      className="pointer-events-auto rounded-xl border border-amber-700/60 bg-[rgba(15,12,8,0.92)] px-6 py-3 shadow-2xl"
      style={{ animation: 'fadeInUp 0.3s ease-out' }}
    >
      <div className="flex items-center gap-3">
        <span className="text-2xl">🎲</span>
        <div>
          {roll.rollerName && (
            <p className="text-[10px] font-medium text-amber-400/70 uppercase tracking-wider">
              {roll.rollerName}
            </p>
          )}
          {/* Primary result: the final total (kept die + modifier) */}
          <p className="font-mono text-3xl font-bold text-amber-300 leading-none">{roll.total}</p>
          {/* Advantage/disadvantage breakdown: show both dice, strike-through the discarded one */}
          {isAdvantageRoll && advGroup && (
            <p className="mt-1 text-[10px] font-mono flex items-center gap-1">
              {advGroup.results.map((r, i) => (
                <span
                  key={i}
                  className={
                    i === advGroup.keptIndex
                      ? 'text-amber-300 font-bold'
                      : 'text-amber-400/40 line-through'
                  }
                >
                  {r}
                </span>
              ))}
              {roll.modifier !== 0 && (
                <span className="text-amber-400/60">
                  {roll.modifier > 0 ? `+${roll.modifier}` : roll.modifier}
                </span>
              )}
            </p>
          )}
          {/* Normal multi-dice breakdown (non-advantage rolls only) */}
          {!isAdvantageRoll && hasMultipleDice && (
            <p className="mt-1 text-[10px] text-amber-400/60 font-mono">
              {allRolls.join(' + ')}
              {roll.modifier !== 0 && (
                <span> {roll.modifier > 0 ? `+${roll.modifier}` : roll.modifier}</span>
              )}{' '}
              = {roll.total}
            </p>
          )}
        </div>
        <button
          onClick={onDismiss}
          aria-label="Dismiss dice result"
          className="ml-3 rounded-full p-1 text-amber-400/60 hover:bg-amber-900/40 hover:text-amber-300 text-lg leading-none"
          title="Dismiss (Esc)"
        >
          ×
        </button>
      </div>
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────

/**
 * Fullscreen 3D dice overlay.
 * Mount once inside MapPage; always rendered but only visible during a roll.
 */
export function Dice3DOverlay() {
  const phase = useDice3DStore((s) => s.phase);
  const resolvedRoll = useDice3DStore((s) => s.resolvedRoll);
  const animationComplete = useDice3DStore((s) => s.animationComplete);
  const isEnabled = useDice3DStore((s) => s.isEnabled);
  const { setRolling, setAnimationComplete, dismiss } = useDice3DStore();

  const diceBoxRef = useRef<DiceBoxInstance | null>(null);
  const initPromiseRef = useRef<Promise<void> | null>(null);
  // Safety timeout for the animation (onRollComplete never fires)
  const animTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fadeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Guard ref: prevents the settled effect from starting a new dice-box
  // animation when one is already in progress.  Without this, spurious
  // re-renders could call roll() multiple times.
  const rollingInProgressRef = useRef(false);
  const [initError, setInitError] = useState<string | null>(null);
  // isFading: true during the fade-out animation before full dismiss
  const [isFading, setIsFading] = useState(false);

  // Ref that mirrors resolvedRoll so the settled effect can read it
  // without adding resolvedRoll to the dependency array (which would
  // re-trigger the effect on every store render and cause double/triple
  // animation starts).
  const resolvedRollRef = useRef(resolvedRoll);
  useEffect(() => {
    resolvedRollRef.current = resolvedRoll;
  }, [resolvedRoll]);

  // isVisible: show the overlay when any roll is in progress
  const isVisible = phase !== 'idle';

  // When phase returns to idle, reset fade state.
  // NOTE: rollingInProgressRef is intentionally NOT reset here.
  // It is only cleared in the dismiss() path (via the settled effect's
  // cleanup function) so that a phase reset caused by rapid re-resolve
  // (a second roll arriving while the first banner is still visible)
  // does not prematurely unblock the guard and cause duplicate animations.
  useEffect(() => {
    if (phase === 'idle') {
      setIsFading(false);
      // Safe to reset here because dismiss() only fires after the animation
      // completes (or is forcibly skipped). At this point no concurrent
      // animation is running, so clearing the guard is always correct.
      rollingInProgressRef.current = false;
    }
  }, [phase]);

  // ── Cleanup on unmount ──────────────────────────────────────────────────────

  useEffect(() => {
    return () => {
      if (animTimeoutRef.current) clearTimeout(animTimeoutRef.current);
      if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
      if (fadeTimerRef.current) clearTimeout(fadeTimerRef.current);
    };
  }, []);

  // ── Keyboard dismiss ────────────────────────────────────────────────────────

  useEffect(() => {
    if (!isVisible) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismiss();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [isVisible, dismiss]);

  // ── dice-box lazy initialization ────────────────────────────────────────────

  const ensureInitialized = useCallback(async (): Promise<boolean> => {
    if (diceBoxRef.current) return true;

    if (!isWebGLAvailable()) {
      setInitError('WebGL not available — falling back to chat-only rolls.');
      return false;
    }

    if (prefersReducedMotion()) {
      // Respect accessibility preference — skip 3D, result goes to chat only
      return false;
    }

    if (!initPromiseRef.current) {
      initPromiseRef.current = (async () => {
        try {
          const { default: DiceBox } = await import('@3d-dice/dice-box');
          // Use the v1.1.0 single-config-object API so the container selector
          // is passed as `config.container` rather than as the first positional
          // argument.  The two-argument path is the "old API" compatibility
          // branch which triggers a console.warn and (due to a buggy typeof
          // check in the library) always fires — but more importantly it
          // mutates the config object passed in, which can cause side-effects.
          const instance = new DiceBox({ ...DICE_BOX_CONFIG, container: DICE_BOX_SELECTOR });
          await instance.init();

          // ── Kick the canvas to full size immediately after init ──────────
          // world.onscreen.js sets canvas.width = e.width and
          // canvas.height = e.height during initScene(), but neither value is
          // passed to the World constructor (the dice-box main file only
          // passes { canvas, options, onInitComplete }).  This leaves the
          // canvas buffer at 0×0.  The library's resizeWorld() only registers
          // a debounced window.resize listener — it never fires immediately.
          //
          // Fix: dispatch a synthetic resize event right after init so that
          // resizeWorld()'s handler fires on the next animation frame.  At
          // that point the .dice-box-canvas CSS rule (width/height: 100%) has
          // already taken effect, so clientWidth/clientHeight reflect the
          // full viewport dimensions and BabylonJS sizes its buffer correctly.
          window.dispatchEvent(new Event('resize'));

          // Wire the completion callback once, right after init.
          // This fires when all dice in a roll have settled in the physics sim.
          // resolveFromPhysics() captures the physics face-up values, overwrites
          // resolvedRoll with them, then sets animationComplete = true.
          // The overwritten resolvedRoll is forwarded to the server via
          // dice:result so chat/banner/animation all show the same numbers.
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          instance.onRollComplete = (results: any[]) => {
            useDice3DStore.getState().resolveFromPhysics((results ?? []) as PhysicsRollGroup[]);
          };
          diceBoxRef.current = instance;
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          setInitError(`3D dice init failed: ${msg}`);
          initPromiseRef.current = null; // allow retry
          throw err;
        }
      })();
    }

    try {
      await initPromiseRef.current;
      return true;
    } catch {
      return false;
    }
  }, []);

  // ── Phase: settled → play 3D dice animation ───────────────────────────────
  // This executes ONLY on the roller's client because useSessionSocket only
  // calls setPending() + resolve() when the local user matches the broadcaster.
  // Spectators skip this overlay entirely; they receive the chat result
  // immediately in handleDiceRollChat without going through the dice3dStore.
  //
  // When onRollComplete fires, resolveFromPhysics() captures the physics
  // face-up values, overwrites resolvedRoll, then sets animationComplete=true
  // to reveal the banner.  The overwritten resolvedRoll is forwarded to the
  // server via dice:result so that chat/banner/animation show the same numbers.

  useEffect(() => {
    if (phase !== 'settled' || !isEnabled) return;

    // Read the roll from the ref so we do NOT add resolvedRoll to this
    // effect's dependency array.  Adding it would cause the effect to
    // re-fire every time resolvedRoll's object identity changes (which
    // happens on each Zustand update), producing double/triple animations.
    const roll = resolvedRollRef.current;
    if (!roll) return;

    // Prevent concurrent animations.  The guard is only cleared when
    // dismiss() resets the phase to 'idle' (see the phase==='idle' effect
    // above) or in this effect's own cleanup.  It is intentionally NOT
    // cleared mid-roll so that a rapid second resolve() arriving while the
    // first animation runs does not trigger another animation start.
    if (rollingInProgressRef.current) {
      if (import.meta.env.DEV) {
        console.debug('[Dice3DOverlay] settled effect skipped — roll already in progress');
      }
      return;
    }
    rollingInProgressRef.current = true;

    if (import.meta.env.DEV) {
      console.debug('[Dice3DOverlay] settled effect fired — starting dice animation', {
        total: roll.total,
        expression: roll.expression,
      });
    }

    let cancelled = false;

    const startAuthoritativeRoll = async () => {
      const ok = await ensureInitialized();
      if (cancelled) return;

      if (ok && diceBoxRef.current) {
        try {
          // Use plain notation (e.g. "2d20") — dice-box does NOT support @value
          // face-forcing syntax. The physics engine runs freely; when it finishes
          // onRollComplete fires and resolveFromPhysics() sets animationComplete
          // to gate the server-authoritative banner and chat message.
          const notationGroups = buildDiceBoxNotation(roll.dice);
          // Clear any previous roll (handles rapid successive rolls)
          await diceBoxRef.current.clear();
          setRolling();
          // Pass array of notation strings — dice-box rolls all groups together
          // in one physics simulation. A single string only handles one NdM group.
          await diceBoxRef.current.roll(notationGroups.length === 1 ? notationGroups[0] : notationGroups);
          // onRollComplete will fire → setAnimationComplete()
        } catch {
          // If dice-box fails, force-complete so the banner still appears
          if (!cancelled) {
            useDice3DStore.getState().setAnimationComplete();
          }
        }

        // Safety timeout: if onRollComplete never fires, force-complete after
        // DICE_ROLL_TIMEOUT_MS so the banner and chat message are not lost.
        animTimeoutRef.current = setTimeout(() => {
          if (!cancelled) {
            useDice3DStore.getState().setAnimationComplete();
          }
        }, DICE_ROLL_TIMEOUT_MS);
      } else {
        // WebGL / reduced-motion path — no 3D animation; complete immediately
        if (!cancelled) {
          useDice3DStore.getState().setAnimationComplete();
        }
      }
    };

    startAuthoritativeRoll();

    return () => {
      cancelled = true;
      // Do NOT clear rollingInProgressRef here — it must stay true until
      // dismiss() (phase → idle) so a re-render during the animation does not
      // start a duplicate roll.  The idle-phase effect is the single owner of
      // the reset.
      if (animTimeoutRef.current) {
        clearTimeout(animTimeoutRef.current);
        animTimeoutRef.current = null;
      }
    };
  }, [phase, isEnabled, ensureInitialized, setRolling]);

  // ── animationComplete → start dismiss timer ─────────────────────────────────
  // The banner appears as soon as animationComplete becomes true.
  // The auto-dismiss countdown also starts here.

  useEffect(() => {
    if (!animationComplete || phase !== 'settled') return;

    // Clear the animation safety timeout (onRollComplete fired naturally)
    if (animTimeoutRef.current) {
      clearTimeout(animTimeoutRef.current);
      animTimeoutRef.current = null;
    }

    let cancelled = false;

    // Start fade-out 700ms before actual dismiss
    fadeTimerRef.current = setTimeout(() => {
      if (!cancelled) setIsFading(true);
    }, DICE_RESULT_DISMISS_MS - 700);

    dismissTimerRef.current = setTimeout(() => {
      if (!cancelled) dismiss();
    }, DICE_RESULT_DISMISS_MS);

    return () => {
      cancelled = true;
      if (fadeTimerRef.current) {
        clearTimeout(fadeTimerRef.current);
        fadeTimerRef.current = null;
      }
      if (dismissTimerRef.current) {
        clearTimeout(dismissTimerRef.current);
        dismissTimerRef.current = null;
      }
    };
  }, [animationComplete, phase, dismiss]);

  // ── Render ─────────────────────────────────────────────────────────────────

  // Layout intent:
  //   • The dice-box canvas occupies the full viewport (fixed inset-0) so the
  //     physics simulation has maximum room and dice appear large & centred.
  //     Explicit width/height:100vw/100vh ensure dice-box sizes its WebGL
  //     canvas to fill the container exactly.
  //   • A semi-transparent bottom bar holds the result banner after settle.
  //   • The full-screen click-to-dismiss area is transparent so it does not
  //     darken the dice; only the bottom bar has a backdrop.
  return (
    <>
      {/* ── Canvas host ──────────────────────────────────────────────────────
          Always in the DOM so dice-box can attach once and reuse its WebGL
          context. Covers the full viewport with explicit width/height so
          dice-box sizes the canvas correctly; dice roll across the whole
          screen, edge-to-edge and centred by the physics engine. */}
      <div
        id="dice3d-canvas-container"
        aria-hidden="true"
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: '100vw',
          height: '100vh',
          zIndex: isVisible ? 50 : -1,
          pointerEvents: 'none',
          opacity: isFading ? 0 : 1,
          transition: 'opacity 0.7s ease-out',
        }}
      />

      {/* ── Info overlay — visible only during an active roll ───────────────
          Transparent full-screen layer to capture click-to-dismiss; the
          visible chrome (rolling indicator / result banner) is anchored to
          the bottom so it never covers the dice. */}
      {isVisible && (
        <div
          role="dialog"
          aria-label="Dice roll result"
          onClick={dismiss}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 51,
            pointerEvents: 'auto',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'stretch',
            justifyContent: 'flex-end',
            // No full-screen dark tint — keep the dice fully visible
            background: 'transparent',
            opacity: isFading ? 0 : 1,
            transition: 'opacity 0.7s ease-out',
          }}
        >
          {/* ── Bottom info bar ─────────────────────────────────────────────
              Dark frosted strip at the very bottom of the screen.
              Holds the rolling indicator, result banner, and dismiss hint. */}
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.75rem 1.5rem 1rem',
              background: 'rgba(10, 8, 5, 0.82)',
              borderTop: '1px solid rgba(180, 120, 40, 0.25)',
              backdropFilter: 'blur(6px)',
              WebkitBackdropFilter: 'blur(6px)',
            }}
          >
            {/* Error notice */}
            {initError && (
              <div className="rounded border border-red-700/50 bg-red-900/30 px-4 py-2 text-xs text-red-300">
                {initError}
              </div>
            )}

            {/* Rolling indicator — shown while dice are in motion */}
            {(phase === 'pending' ||
              phase === 'rolling' ||
              (phase === 'settled' && !animationComplete)) && (
              <div className="pointer-events-none flex items-center gap-3 rounded-full bg-[rgba(15,12,8,0.85)] px-6 py-3 text-sm font-semibold text-amber-400/90 shadow-2xl ring-1 ring-amber-700/30">
                <span className="animate-spin text-2xl">🎲</span>
                <span>Rolling…</span>
              </div>
            )}

            {/* Result banner — shown only AFTER onRollComplete fires */}
            {phase === 'settled' && animationComplete && resolvedRoll && (
              <ResultBanner roll={resolvedRoll} onDismiss={dismiss} />
            )}

            {/* Dismiss hint */}
            <p className="text-[10px] text-amber-200/30">Click anywhere to dismiss</p>
          </div>
        </div>
      )}
    </>
  );
}
