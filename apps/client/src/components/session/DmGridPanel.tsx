// ---------------------------------------------------------------------------
// DmGridPanel — DM-only floating panel for grid cell size and offset settings
//
// Allows the DM to:
//   1. Adjust gridCellPx (pixel size per grid cell, 10–300)
//   2. Set gridOffsetX / gridOffsetY (pixel offset of the grid origin, 0–299)
//   3. Preview changes in real-time via the onPreview callback
//   4. Apply (persist) changes via the onApply callback
//   5. Cancel (revert to persisted values) via the onCancel callback
//
// The panel is positioned absolute over the map viewport (bottom-left area).
// ---------------------------------------------------------------------------

import { useState, useEffect, useCallback } from 'react';
import type { GameMap } from '@nomenomen/shared';

export interface GridPreviewState {
  gridCellPx: number;
  gridOffsetX: number;
  gridOffsetY: number;
  /** Grid line opacity, 0–1 (client-side only, not persisted). */
  gridOpacity?: number;
}

export interface DmGridPanelProps {
  /** The currently persisted map (used to seed local state on open and on cancel). */
  map: GameMap;
  /** Called with preview values as the DM edits — updates the canvas in real time. */
  onPreview: (values: GridPreviewState) => void;
  /** Called when DM clicks Apply — persists the values. */
  onApply: (values: GridPreviewState) => void;
  /** Called when DM clicks Cancel — reverts to persisted map values. */
  onCancel: () => void;
  /** Whether the apply mutation is in progress. */
  isSaving?: boolean;
  /** Initial grid opacity (from session state). Defaults to 0.45. */
  initialOpacity?: number;
}

/** Clamp and parse a string input to an integer within [min, max]. */
function clampInt(raw: string, min: number, max: number, fallback: number): number {
  const n = parseInt(raw, 10);
  if (isNaN(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

const DEFAULT_GRID_OPACITY = 0.45;

export function DmGridPanel({
  map,
  onPreview,
  onApply,
  onCancel,
  isSaving = false,
  initialOpacity,
}: DmGridPanelProps) {
  const [cellPx, setCellPx] = useState(map.gridCellPx);
  const [offsetX, setOffsetX] = useState(map.gridOffsetX ?? 0);
  const [offsetY, setOffsetY] = useState(map.gridOffsetY ?? 0);
  const [opacity, setOpacity] = useState(initialOpacity ?? DEFAULT_GRID_OPACITY);
  const [savedOpacity] = useState(initialOpacity ?? DEFAULT_GRID_OPACITY);

  // Re-seed when the map prop changes (e.g. after a successful save or external change)
  useEffect(() => {
    setCellPx(map.gridCellPx);
    setOffsetX(map.gridOffsetX ?? 0);
    setOffsetY(map.gridOffsetY ?? 0);
  }, [map.gridCellPx, map.gridOffsetX, map.gridOffsetY]);

  // Notify parent of preview changes whenever local values change
  useEffect(() => {
    onPreview({
      gridCellPx: cellPx,
      gridOffsetX: offsetX,
      gridOffsetY: offsetY,
      gridOpacity: opacity,
    });
  }, [cellPx, offsetX, offsetY, opacity, onPreview]);

  const handleApply = useCallback(() => {
    onApply({
      gridCellPx: cellPx,
      gridOffsetX: offsetX,
      gridOffsetY: offsetY,
      gridOpacity: opacity,
    });
  }, [cellPx, offsetX, offsetY, opacity, onApply]);

  const handleCancel = useCallback(() => {
    // Revert local state to persisted map values
    setCellPx(map.gridCellPx);
    setOffsetX(map.gridOffsetX ?? 0);
    setOffsetY(map.gridOffsetY ?? 0);
    setOpacity(savedOpacity);
    onCancel();
  }, [map, savedOpacity, onCancel]);

  const isDirty =
    cellPx !== map.gridCellPx ||
    offsetX !== (map.gridOffsetX ?? 0) ||
    offsetY !== (map.gridOffsetY ?? 0) ||
    opacity !== savedOpacity;

  const inputClass =
    'w-20 rounded border border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-1 text-right text-sm text-[var(--color-text)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)]';

  const nudge = (
    setter: React.Dispatch<React.SetStateAction<number>>,
    delta: number,
    min: number,
    max: number,
  ) => {
    setter((v) => Math.max(min, Math.min(max, v + delta)));
  };

  return (
    <div
      className="absolute right-12 top-1/2 z-20 w-64 -translate-y-1/2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3 shadow-2xl"
      role="dialog"
      aria-label="Grid Settings"
    >
      {/* Header */}
      <div className="mb-3 flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-widest text-[var(--color-primary)]">
          ⊞ Grid Settings
        </span>
        {isDirty && (
          <span className="rounded bg-yellow-500/20 px-1.5 py-0.5 text-[10px] text-yellow-400">
            unsaved
          </span>
        )}
      </div>

      {/* Cell Size */}
      <div className="mb-2">
        <label className="mb-1 block text-[11px] text-[var(--color-text-muted)]">
          Cell Size (px)
        </label>
        <div className="flex items-center gap-1">
          <button
            onClick={() => nudge(setCellPx, -1, 10, 300)}
            className="flex h-7 w-7 items-center justify-center rounded border border-[var(--color-border)] text-sm text-[var(--color-text-muted)] hover:bg-[var(--color-surface-alt)]"
            title="Decrease cell size by 1px"
          >
            −
          </button>
          <input
            type="number"
            min={10}
            max={300}
            value={cellPx}
            onChange={(e) => setCellPx(clampInt(e.target.value, 10, 300, cellPx))}
            className={inputClass}
          />
          <button
            onClick={() => nudge(setCellPx, 1, 10, 300)}
            className="flex h-7 w-7 items-center justify-center rounded border border-[var(--color-border)] text-sm text-[var(--color-text-muted)] hover:bg-[var(--color-surface-alt)]"
            title="Increase cell size by 1px"
          >
            +
          </button>
        </div>
        {/* Slider for quick coarse adjustment */}
        <input
          type="range"
          min={10}
          max={300}
          value={cellPx}
          onChange={(e) => setCellPx(parseInt(e.target.value, 10))}
          className="mt-1 w-full accent-[var(--color-primary)]"
        />
      </div>

      {/* Grid Offset X */}
      <div className="mb-2">
        <label className="mb-1 block text-[11px] text-[var(--color-text-muted)]">
          Offset X (px) &mdash; 0 – {cellPx - 1}
        </label>
        <div className="flex items-center gap-1">
          <button
            onClick={() => nudge(setOffsetX, -1, 0, cellPx - 1)}
            className="flex h-7 w-7 items-center justify-center rounded border border-[var(--color-border)] text-sm text-[var(--color-text-muted)] hover:bg-[var(--color-surface-alt)]"
            title="Shift grid left by 1px"
          >
            −
          </button>
          <input
            type="number"
            min={0}
            max={cellPx - 1}
            value={offsetX}
            onChange={(e) => setOffsetX(clampInt(e.target.value, 0, cellPx - 1, offsetX))}
            className={inputClass}
          />
          <button
            onClick={() => nudge(setOffsetX, 1, 0, cellPx - 1)}
            className="flex h-7 w-7 items-center justify-center rounded border border-[var(--color-border)] text-sm text-[var(--color-text-muted)] hover:bg-[var(--color-surface-alt)]"
            title="Shift grid right by 1px"
          >
            +
          </button>
        </div>
        <input
          type="range"
          min={0}
          max={cellPx - 1}
          value={offsetX}
          onChange={(e) => setOffsetX(parseInt(e.target.value, 10))}
          className="mt-1 w-full accent-[var(--color-primary)]"
        />
      </div>

      {/* Grid Offset Y */}
      <div className="mb-3">
        <label className="mb-1 block text-[11px] text-[var(--color-text-muted)]">
          Offset Y (px) &mdash; 0 – {cellPx - 1}
        </label>
        <div className="flex items-center gap-1">
          <button
            onClick={() => nudge(setOffsetY, -1, 0, cellPx - 1)}
            className="flex h-7 w-7 items-center justify-center rounded border border-[var(--color-border)] text-sm text-[var(--color-text-muted)] hover:bg-[var(--color-surface-alt)]"
            title="Shift grid up by 1px"
          >
            −
          </button>
          <input
            type="number"
            min={0}
            max={cellPx - 1}
            value={offsetY}
            onChange={(e) => setOffsetY(clampInt(e.target.value, 0, cellPx - 1, offsetY))}
            className={inputClass}
          />
          <button
            onClick={() => nudge(setOffsetY, 1, 0, cellPx - 1)}
            className="flex h-7 w-7 items-center justify-center rounded border border-[var(--color-border)] text-sm text-[var(--color-text-muted)] hover:bg-[var(--color-surface-alt)]"
            title="Shift grid down by 1px"
          >
            +
          </button>
        </div>
        <input
          type="range"
          min={0}
          max={cellPx - 1}
          value={offsetY}
          onChange={(e) => setOffsetY(parseInt(e.target.value, 10))}
          className="mt-1 w-full accent-[var(--color-primary)]"
        />
      </div>

      {/* Grid Opacity */}
      <div className="mb-3">
        <label className="mb-1 block text-[11px] text-[var(--color-text-muted)]">
          Grid Opacity &mdash; {Math.round(opacity * 100)}%
        </label>
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(opacity * 100)}
          onChange={(e) => setOpacity(parseInt(e.target.value, 10) / 100)}
          className="w-full accent-[var(--color-primary)]"
        />
      </div>

      {/* Map dimensions info */}
      <div className="mb-3 rounded bg-[var(--color-bg)] px-2 py-1.5 text-[10px] text-[var(--color-text-muted)] space-y-0.5">
        <div className="flex justify-between">
          <span>Grid</span>
          <span className="font-mono text-[var(--color-text)]">
            {map.gridWidth} × {map.gridHeight} cells
          </span>
        </div>
        <div className="flex justify-between">
          <span>Preview size</span>
          <span className="font-mono text-[var(--color-text)]">
            {map.gridWidth * cellPx} × {map.gridHeight * cellPx} px
          </span>
        </div>
        <div className="flex justify-between">
          <span>Saved</span>
          <span className="font-mono text-[var(--color-text)]">
            {map.gridCellPx}px · ({map.gridOffsetX ?? 0}, {map.gridOffsetY ?? 0})
          </span>
        </div>
      </div>

      {/* Action buttons */}
      <div className="flex gap-2">
        <button
          onClick={handleApply}
          disabled={isSaving || !isDirty}
          className="flex-1 rounded bg-[var(--color-primary)] px-3 py-1.5 text-xs font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {isSaving ? 'Saving…' : 'Apply'}
        </button>
        <button
          onClick={handleCancel}
          disabled={isSaving}
          className="flex-1 rounded border border-[var(--color-border)] px-3 py-1.5 text-xs text-[var(--color-text-muted)] transition hover:bg-[var(--color-surface-alt)] disabled:cursor-not-allowed disabled:opacity-40"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
