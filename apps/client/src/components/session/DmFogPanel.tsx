// ---------------------------------------------------------------------------
// DmFogPanel — DM fog-of-war tool options panel
//
// Floats beside the toolbar when the 'fog' tool is active.
// Controls:
//   • Shape: polygon / rectangle / circle
//   • Mode: hide (new regions block vision) vs. reveal (clear fog)
//   • Quick actions: "Fog whole map" / "Clear all fog"
// ---------------------------------------------------------------------------

import { useCallback } from 'react';
import type { FogShape } from '@nomenomen/shared';
import type { FogToolOptions } from '../map/types';

export interface DmFogPanelProps {
  options: FogToolOptions;
  onChange: (opts: FogToolOptions) => void;
  /** Called when DM wants to create a single region covering the entire map. */
  onFogAll?: () => void;
  /** Called when DM wants to delete all fog regions. */
  onClearAll?: () => void;
  /** Total fog region count — shown for context. */
  regionCount?: number;
  /** Whether the fog erase drag mode is active. */
  eraseMode?: boolean;
  /** Called when the DM toggles the fog erase mode. */
  onToggleEraseMode?: () => void;
}

const SHAPES: { value: FogShape; label: string; icon: string; hint: string }[] = [
  {
    value: 'polygon',
    label: 'Polygon',
    icon: '⬡',
    hint: 'Click to add vertices; double-click or Enter to close',
  },
  { value: 'rectangle', label: 'Rectangle', icon: '⬜', hint: 'Click two corners' },
  { value: 'circle', label: 'Circle', icon: '◯', hint: 'Click centre then edge' },
];

export function DmFogPanel({
  options,
  onChange,
  onFogAll,
  onClearAll,
  regionCount = 0,
  eraseMode = false,
  onToggleEraseMode,
}: DmFogPanelProps) {
  const setShape = useCallback(
    (shape: FogShape) => onChange({ ...options, shape }),
    [options, onChange],
  );
  const setRevealOnDraw = useCallback(
    (revealOnDraw: boolean) => onChange({ ...options, revealOnDraw }),
    [options, onChange],
  );

  const activeShape = SHAPES.find((s) => s.value === options.shape);

  return (
    <div
      className="absolute right-12 top-1/2 z-20 w-56 -translate-y-1/2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3 shadow-2xl"
      role="dialog"
      aria-label="Fog of War Settings"
    >
      {/* Header */}
      <div className="mb-3 flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-widest text-[var(--color-primary)]">
          ☁ Fog of War
        </span>
        {regionCount > 0 && (
          <span className="rounded bg-[var(--color-bg)] px-1.5 py-0.5 text-[10px] text-[var(--color-text-muted)]">
            {regionCount} region{regionCount !== 1 ? 's' : ''}
          </span>
        )}
      </div>

      {/* Erase Mode toggle */}
      {onToggleEraseMode && (
        <div className="mb-3">
          <button
            onClick={onToggleEraseMode}
            className={`flex w-full items-center justify-center gap-2 rounded-md border py-1.5 text-xs font-semibold transition ${
              eraseMode
                ? 'border-orange-500 bg-orange-900/30 text-orange-300'
                : 'border-[var(--color-border)] text-[var(--color-text-muted)] hover:bg-[var(--color-surface-alt)]'
            }`}
            title={eraseMode ? 'Click to exit erase mode' : 'Click and drag on the map to erase fog regions'}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5">
              <path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21" />
              <path d="M22 21H7" />
              <path d="m5 11 9 9" />
            </svg>
            {eraseMode ? 'Erase Mode Active (drag to erase)' : 'Erase Mode'}
          </button>
        </div>
      )}

      {/* Mode toggle (only shown when not in erase mode) */}
      {!eraseMode && (
      <div className="mb-3">
        <p className="mb-1.5 text-[11px] text-[var(--color-text-muted)]">Draw mode</p>
        <div className="flex rounded-md border border-[var(--color-border)] overflow-hidden">
          <button
            onClick={() => setRevealOnDraw(false)}
            className={`flex-1 py-1.5 text-xs transition ${
              !options.revealOnDraw
                ? 'bg-[var(--color-primary)] text-white font-semibold'
                : 'text-[var(--color-text-muted)] hover:bg-[var(--color-surface-alt)]'
            }`}
            title="Drawn regions hide the map from players"
          >
            Hide
          </button>
          <button
            onClick={() => setRevealOnDraw(true)}
            className={`flex-1 py-1.5 text-xs transition ${
              options.revealOnDraw
                ? 'bg-[var(--color-primary)] text-white font-semibold'
                : 'text-[var(--color-text-muted)] hover:bg-[var(--color-surface-alt)]'
            }`}
            title="Drawn regions reveal the map to players"
          >
            Reveal
          </button>
        </div>
      </div>
      )}

      {/* Shape selector (hidden in erase mode) */}
      {!eraseMode && (
      <div className="mb-3">
        <p className="mb-1.5 text-[11px] text-[var(--color-text-muted)]">Shape</p>
        <div className="flex gap-1">
          {SHAPES.map((s) => (
            <button
              key={s.value}
              onClick={() => setShape(s.value)}
              title={s.hint}
              className={`flex flex-1 flex-col items-center gap-0.5 rounded-md border py-2 text-xs transition ${
                options.shape === s.value
                  ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/10 text-[var(--color-primary)]'
                  : 'border-[var(--color-border)] text-[var(--color-text-muted)] hover:bg-[var(--color-surface-alt)]'
              }`}
            >
              <span className="text-base leading-none">{s.icon}</span>
              <span>{s.label}</span>
            </button>
          ))}
        </div>
      </div>
      )}

      {/* Shape hint (hidden in erase mode) */}
      {!eraseMode && activeShape && (
        <p className="mb-3 rounded bg-[var(--color-bg)] px-2 py-1.5 text-[10px] text-[var(--color-text-muted)]">
          {activeShape.hint}
          {options.shape === 'polygon' ? '; Escape to cancel' : ''}
        </p>
      )}

      {/* Erase mode hint */}
      {eraseMode && (
        <p className="mb-3 rounded bg-orange-950/30 border border-orange-800/40 px-2 py-1.5 text-[10px] text-orange-300">
          Click and drag on the map to erase fog regions within the selection area.
        </p>
      )}

      {/* Quick actions */}
      <div className="flex gap-1.5">
        <button
          onClick={onFogAll}
          className="flex-1 rounded border border-[var(--color-border)] px-2 py-1.5 text-[10px] text-[var(--color-text-muted)] transition hover:bg-[var(--color-surface-alt)]"
          title="Create a fog region covering the entire map"
        >
          Fog All
        </button>
        <button
          onClick={onClearAll}
          disabled={regionCount === 0}
          className="flex-1 rounded border border-red-800/50 px-2 py-1.5 text-[10px] text-red-400 transition hover:bg-red-900/20 disabled:cursor-not-allowed disabled:opacity-40"
          title="Remove all fog regions from this map"
        >
          Clear All
        </button>
      </div>
    </div>
  );
}
