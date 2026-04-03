// ---------------------------------------------------------------------------
// Dice3DOverlay.tsx — Fullscreen fixed overlay that renders 3D dice
//
// Lifecycle:
//   1. Overlay mounts once inside MapPage, always in the DOM but invisible
//      when phase === 'idle'.
//   2. When phase transitions to 'pending', dice-box is lazy-loaded and
//      initialized (once). A generic tumble animation starts immediately.
//   3. When phase transitions to 'settled' (server result arrived), the
//      dice-box roll with predetermined @values is triggered so the dice
//      land on the authoritative faces.
//   4. A result banner appears. After DICE_RESULT_DISMISS_MS the overlay
//      auto-dismisses (phase → idle). The user can also click the overlay
//      or press Escape to dismiss early.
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
 */
function buildPredeterminedNotation(dice: Dice3DOverlayProps['resolvedRoll']): string {
  if (!dice) return '';
  return dice.dice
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
  roll: NonNullable<Dice3DOverlayProps['resolvedRoll']>;
  onDismiss: () => void;
}

function ResultBanner({ roll, onDismiss }: ResultBannerProps) {
  const allRolls = roll.dice.flatMap((g) => g.results);
  const modStr =
    roll.modifier > 0
      ? ` +${roll.modifier}`
      : roll.modifier < 0
        ? ` ${roll.modifier}`
        : '';

  return (
    <div
      className="pointer-events-auto animate-[fadeInUp_0.3s_ease-out] rounded-xl border border-amber-700/60 bg-[rgba(15,12,8,0.92)] px-6 py-3 shadow-2xl"
      style={{ animation: 'fadeInUp 0.3s ease-out' }}
    >
      <div className="flex items-center gap-2">
        <span className="text-xl">🎲</span>
        <div>
          {roll.rollerName && (
            <p className="text-[10px] font-medium text-amber-400/80">
              {roll.rollerName} rolled
            </p>
          )}
          <p className="font-mono text-sm font-bold text-amber-300">
            {roll.expression}
          </p>
        </div>
        <div className="ml-2 flex flex-wrap items-center gap-1">
          {allRolls.map((r, i) => (
            <span
              key={i}
              className="rounded bg-amber-900/40 px-2 py-0.5 font-mono text-sm font-semibold text-amber-200"
            >
              {r}
            </span>
          ))}
          {roll.modifier !== 0 && (
            <span className="font-mono text-xs text-amber-400/70">{modStr}</span>
          )}
          <span className="ml-1 text-lg font-bold text-amber-300">= {roll.total}</span>
        </div>
        <button
          onClick={onDismiss}
          aria-label="Dismiss dice result"
          className="ml-3 rounded-full p-1 text-amber-400/60 hover:bg-amber-900/40 hover:text-amber-300"
          title="Dismiss (Esc)"
        >
          ×
        </button>
      </div>
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────

interface Dice3DOverlayProps {
  resolvedRoll?: {
    expression: string;
    dice: Array<{ count: number; sides: number; results: number[] }>;
    modifier: number;
    total: number;
    rollerName?: string;
  } | null;
}

/**
 * Fullscreen 3D dice overlay.
 * Mount once inside MapPage; always rendered but only visible during a roll.
 */
export function Dice3DOverlay() {
  const phase = useDice3DStore((s) => s.phase);
  const pendingNotation = useDice3DStore((s) => s.pendingNotation);
  const resolvedRoll = useDice3DStore((s) => s.resolvedRoll);
  const isEnabled = useDice3DStore((s) => s.isEnabled);
  const { setRolling, dismiss } = useDice3DStore();

  const diceBoxRef = useRef<DiceBoxInstance | null>(null);
  const initPromiseRef = useRef<Promise<void> | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [initError, setInitError] = useState<string | null>(null);

  const isVisible = phase !== 'idle';

  // ── Cleanup on unmount ──────────────────────────────────────────────────────

  useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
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
          const instance = new DiceBox(DICE_BOX_SELECTOR, DICE_BOX_CONFIG);
          await instance.init();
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

  // ── Phase: pending → start generic tumble ───────────────────────────────────

  useEffect(() => {
    if (phase !== 'pending' || !isEnabled) return;

    let cancelled = false;

    const startTumble = async () => {
      const ok = await ensureInitialized();
      if (cancelled || !ok) return;

      // Start generic tumble while we wait for the server result.
      // We roll the dice without predetermined values — this is purely visual.
      // When the server result arrives (phase → settled) we clear and re-roll
      // with the authoritative values.
      try {
        setRolling();
        // Use the pending notation to roll "dummy" dice (values don't matter
        // here — they will be overridden in the 'settled' phase).
        await diceBoxRef.current?.roll(pendingNotation ?? '1d20');
      } catch {
        // Dice-box roll error — overlay will be dismissed by timeout below
      }

      // Safety timeout: if server never responds, dismiss the overlay
      timeoutRef.current = setTimeout(() => {
        if (!cancelled) dismiss();
      }, DICE_ROLL_TIMEOUT_MS);
    };

    startTumble();

    return () => {
      cancelled = true;
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    };
  }, [phase, isEnabled, pendingNotation, ensureInitialized, setRolling, dismiss]);

  // ── Phase: settled → land dice on authoritative values ─────────────────────

  useEffect(() => {
    if (phase !== 'settled' || !resolvedRoll || !isEnabled) return;

    // Cancel the generic-tumble safety timeout
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }

    let cancelled = false;

    const landDice = async () => {
      const ok = await ensureInitialized();
      if (cancelled || !ok) {
        // Skip 3D, just auto-dismiss — result is already in chat
        if (!cancelled) dismiss();
        return;
      }

      try {
        const notation = buildPredeterminedNotation(resolvedRoll);
        // Clear previous tumble and roll with predetermined face values
        await diceBoxRef.current?.clear();
        await diceBoxRef.current?.roll(notation);
      } catch {
        // On any error, fall through to auto-dismiss
      }

      // Auto-dismiss after result is visible
      if (!cancelled) {
        dismissTimerRef.current = setTimeout(() => {
          if (!cancelled) dismiss();
        }, DICE_RESULT_DISMISS_MS);
      }
    };

    landDice();

    return () => {
      cancelled = true;
      if (dismissTimerRef.current) {
        clearTimeout(dismissTimerRef.current);
        dismissTimerRef.current = null;
      }
    };
  }, [phase, resolvedRoll, isEnabled, ensureInitialized, dismiss]);

  // ── Render ─────────────────────────────────────────────────────────────────

  // Always render the canvas container so dice-box can attach to it once.
  // The overlay wrapper is only visible during an active roll.
  return (
    <>
      {/* Canvas host — always in DOM so dice-box can attach at first roll */}
      <div
        id="dice3d-canvas-container"
        aria-hidden="true"
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: isVisible ? 35 : -1,
          pointerEvents: 'none',
        }}
      />

      {/* Result banner + translucent backdrop — visible only during active roll */}
      {isVisible && (
        <div
          role="dialog"
          aria-label="Dice roll result"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 36,
            pointerEvents: 'none',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'flex-end',
            paddingBottom: '6rem',
          }}
        >
          {/* Error notice (dev-only fallback) */}
          {initError && (
            <div className="pointer-events-auto mb-2 rounded border border-red-700/50 bg-red-900/30 px-4 py-2 text-xs text-red-300">
              {initError}
            </div>
          )}

          {/* Result banner — shown after dice settle */}
          {phase === 'settled' && resolvedRoll && (
            <ResultBanner roll={resolvedRoll} onDismiss={dismiss} />
          )}

          {/* Rolling indicator */}
          {(phase === 'pending' || phase === 'rolling') && (
            <div className="pointer-events-none flex items-center gap-2 rounded-full bg-[rgba(15,12,8,0.80)] px-4 py-2 text-xs font-medium text-amber-400/80">
              <span className="animate-spin">🎲</span>
              <span>Rolling…</span>
            </div>
          )}
        </div>
      )}
    </>
  );
}
