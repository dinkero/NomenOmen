// ---------------------------------------------------------------------------
// Dice3DOverlay.tsx — Fullscreen fixed overlay that renders 3D dice
//
// Lifecycle (synchronized across all clients):
//   1. Overlay mounts once inside MapPage, always in the DOM but invisible
//      when phase === 'idle'.
//   2. When phase transitions to 'settled' (server result arrived on every
//      client), dice-box is lazy-loaded if needed and rolls with the
//      authoritative @value notation so EVERY client sees the same faces.
//   3. dice-box fires onRollComplete when the physics simulation finishes.
//      Only then does the result banner appear and the deferred chat message
//      get flushed. Auto-dismiss starts from this moment.
//   4. The user can click the overlay or press Escape to dismiss early.
//
// Synchronization guarantee:
//   - For the ROLLER: setPending is NOT called locally on click. Instead,
//     both roller and spectators call resolve() when the dice:roll broadcast
//     arrives. This means both start the 3D animation at the same moment.
//   - Both paths execute a single dice-box.roll() with @value notation so
//     every client's dice land on the same faces.
//   - The result banner is withheld until onRollComplete fires, so no client
//     sees the total while dice are still mid-air.
//
// Performance:
//   - dice-box is imported dynamically so it does not inflate the initial
//     JS bundle. The module is only fetched on first roll.
//   - The canvas container is always rendered; dice-box attaches to it once
//     and reuses the WebWorker + WebGL context across multiple rolls.
// ---------------------------------------------------------------------------

import { useEffect, useRef, useState, useCallback } from 'react';
import { useDice3DStore } from '../../stores/dice3dStore';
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
 * Build the dice-box `@value` notation from the authoritative roll result.
 * Example: 2d20 that rolled [17, 4] → "2d20@17,4"
 *
 * The @value notation is what tells dice-box which face to land on, ensuring
 * all clients see the exact same result as the server returned.
 */
function buildPredeterminedNotation(
  dice: Array<{ count: number; sides: number; results: number[] }>,
): string {
  return dice
    .map((group) => `${group.count}d${group.sides}@${group.results.join(',')}`)
    .join(' ');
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
 * Individual die faces are listed only when there are multiple dice.
 */
function ResultBanner({ roll, onDismiss }: ResultBannerProps) {
  const allRolls = roll.dice.flatMap((g) => g.results);
  const hasMultipleDice = allRolls.length > 1;
  const modStr =
    roll.modifier > 0
      ? ` +${roll.modifier}`
      : roll.modifier < 0
        ? ` ${roll.modifier}`
        : '';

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
          {/* Primary result: large, prominent total */}
          <p className="font-mono text-3xl font-bold text-amber-300 leading-none">
            {roll.total}{modStr ? <span className="text-lg text-amber-400/70">{modStr}</span> : null}
          </p>
          {/* Secondary line: die breakdown, only shown for multi-dice rolls */}
          {hasMultipleDice && (
            <p className="mt-1 text-[10px] text-amber-400/60 font-mono">
              {allRolls.join(' + ')} = {roll.total - roll.modifier}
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
  const [initError, setInitError] = useState<string | null>(null);
  // isFading: true during the fade-out animation before full dismiss
  const [isFading, setIsFading] = useState(false);

  // isVisible: show the overlay when any roll is in progress
  const isVisible = phase !== 'idle';

  // When phase returns to idle, reset fade state
  useEffect(() => {
    if (phase === 'idle') {
      setIsFading(false);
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
          instance.onRollComplete = () => {
            useDice3DStore.getState().setAnimationComplete();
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

  // ── Phase: settled → roll with authoritative @value notation ───────────────
  // This executes on EVERY client (roller and spectators) because useSessionSocket
  // calls resolve() on every connected client when the dice:roll broadcast arrives.
  // The roller no longer calls setPending() early — both paths are identical.

  useEffect(() => {
    if (phase !== 'settled' || !resolvedRoll || !isEnabled) return;

    let cancelled = false;

    const startAuthoritativeRoll = async () => {
      const ok = await ensureInitialized();
      if (cancelled) return;

      if (ok && diceBoxRef.current) {
        try {
          // Build @value notation — dice land on the server-authoritative faces.
          // This is the key to face alignment: every client uses the SAME values
          // from the server broadcast, so all clients see the same face up.
          const notation = buildPredeterminedNotation(resolvedRoll.dice);
          // Clear any previous roll (handles rapid successive rolls)
          await diceBoxRef.current.clear();
          setRolling();
          await diceBoxRef.current.roll(notation);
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
      if (animTimeoutRef.current) {
        clearTimeout(animTimeoutRef.current);
        animTimeoutRef.current = null;
      }
    };
  }, [phase, resolvedRoll, isEnabled, ensureInitialized, setRolling]);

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
            {(phase === 'pending' || phase === 'rolling' || (phase === 'settled' && !animationComplete)) && (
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
