// ---------------------------------------------------------------------------
// DmGridPanel — Grid calibration panel, rendered as an inline drawer that
// slides up from the SessionDock. Not a floating window.
//
// Layout:
//   ┌─ header ──────────────────────────────────────────────────────────┐
//   │ Cell Size │ Offset X │ Offset Y   (3 equal columns)               │
//   ├───────────────────────────────────────────────────────────────────┤
//   │ Opacity ██████████████████████████████████  (full-width row)      │
//   ├───────────────────────────────────────────────────────────────────┤
//   │                             Cancel  Apply  (footer)               │
//   └───────────────────────────────────────────────────────────────────┘
// ---------------------------------------------------------------------------

import { useState, useEffect, useCallback } from 'react';
import type React from 'react';
import type { GameMap } from '@nomenomen/shared';

export interface GridPreviewState {
  gridCellPx: number;
  gridOffsetX: number;
  gridOffsetY: number;
  /** Grid line opacity, 0–1 (client-side only, not persisted). */
  gridOpacity?: number;
  /** D&D 5e feet per cell (5, 10, 15, 25, 50). Persisted to DB and synced to players. */
  gridCellFeet?: number;
}

/** Feet-per-cell options for the D&D 5e scale selector. */
const FEET_OPTIONS = [5, 10, 15, 25, 50] as const;
type FeetOption = (typeof FEET_OPTIONS)[number];

export interface DmGridPanelProps {
  map: GameMap;
  onPreview: (values: GridPreviewState) => void;
  onApply: (values: GridPreviewState) => void;
  onCancel: () => void;
  isSaving?: boolean;
  initialOpacity?: number;
}

function clampInt(raw: string, min: number, max: number, fallback: number): number {
  const n = parseInt(raw, 10);
  if (isNaN(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

const DEFAULT_GRID_OPACITY = 0.45;

function NudgeBtn({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button onClick={onClick} className="grid-panel-nudge" type="button" aria-label={label}>
      {label}
    </button>
  );
}

export function DmGridPanel({
  map,
  onPreview,
  onApply,
  onCancel,
  isSaving = false,
  initialOpacity,
}: DmGridPanelProps) {
  const [cellPx,    setCellPx]    = useState(map.gridCellPx);
  const [offsetX,   setOffsetX]   = useState(map.gridOffsetX ?? 0);
  const [offsetY,   setOffsetY]   = useState(map.gridOffsetY ?? 0);
  const [opacity,   setOpacity]   = useState(initialOpacity ?? DEFAULT_GRID_OPACITY);
  const [cellFeet,  setCellFeet]  = useState<FeetOption>((map.gridCellFeet as FeetOption) ?? 5);
  const [savedOpacity]            = useState(initialOpacity ?? DEFAULT_GRID_OPACITY);
  const [visible,   setVisible]   = useState(false);

  useEffect(() => {
    const id = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    setCellPx(map.gridCellPx);
    setOffsetX(map.gridOffsetX ?? 0);
    setOffsetY(map.gridOffsetY ?? 0);
    setCellFeet((map.gridCellFeet as FeetOption) ?? 5);
  }, [map.gridCellPx, map.gridOffsetX, map.gridOffsetY, map.gridCellFeet]);

  useEffect(() => {
    onPreview({ gridCellPx: cellPx, gridOffsetX: offsetX, gridOffsetY: offsetY, gridOpacity: opacity, gridCellFeet: cellFeet });
  }, [cellPx, offsetX, offsetY, opacity, cellFeet, onPreview]);

  const handleApply = useCallback(() => {
    onApply({ gridCellPx: cellPx, gridOffsetX: offsetX, gridOffsetY: offsetY, gridOpacity: opacity, gridCellFeet: cellFeet });
  }, [cellPx, offsetX, offsetY, opacity, cellFeet, onApply]);

  const handleCancel = useCallback(() => {
    setCellPx(map.gridCellPx);
    setOffsetX(map.gridOffsetX ?? 0);
    setOffsetY(map.gridOffsetY ?? 0);
    setOpacity(savedOpacity);
    setCellFeet((map.gridCellFeet as FeetOption) ?? 5);
    onCancel();
  }, [map, savedOpacity, onCancel]);

  const nudge = (
    setter: React.Dispatch<React.SetStateAction<number>>,
    delta: number, min: number, max: number,
  ) => setter((v) => Math.max(min, Math.min(max, v + delta)));

  const isDirty =
    cellPx    !== map.gridCellPx           ||
    offsetX   !== (map.gridOffsetX ?? 0)   ||
    offsetY   !== (map.gridOffsetY ?? 0)   ||
    opacity   !== savedOpacity             ||
    cellFeet  !== ((map.gridCellFeet as FeetOption) ?? 5);

  return (
    <div
      className={`grid-panel-drawer ${visible ? 'grid-panel-drawer--visible' : ''}`}
      role="region"
      aria-label="Grid Settings"
    >
      {/* ── Header ──────────────────────────────────────────────── */}
      <div className="grid-panel-header">
        <div className="grid-panel-header-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" className="h-3.5 w-3.5">
            <rect x="3" y="3" width="18" height="18" rx="2"/>
            <line x1="9" y1="3" x2="9" y2="21"/><line x1="15" y1="3" x2="15" y2="21"/>
            <line x1="3" y1="9" x2="21" y2="9"/><line x1="3" y1="15" x2="21" y2="15"/>
          </svg>
        </div>
        <span className="grid-panel-header-title">Grid Settings</span>
        {isDirty && <span className="grid-panel-dirty-badge">unsaved</span>}
      </div>

      <div className="grid-panel-accent" />

      {/* ── Top row: Cell Size · Offset X · Offset Y (3 cols) ─── */}
      <div className="grid-panel-body">

        {/* Cell Size */}
        <div className="grid-panel-col">
          <label className="grid-panel-label">Cell Size</label>
          <div className="grid-panel-control">
            <NudgeBtn onClick={() => nudge(setCellPx, -1, 40, 120)} label="−" />
            <input
              type="number" min={40} max={120} value={cellPx}
              onChange={(e) => setCellPx(clampInt(e.target.value, 40, 120, cellPx))}
              className="grid-panel-input"
            />
            <span className="grid-panel-unit">px</span>
            <NudgeBtn onClick={() => nudge(setCellPx, 1, 40, 120)} label="+" />
          </div>
          <input
            type="range" min={40} max={120} value={cellPx}
            onChange={(e) => setCellPx(parseInt(e.target.value, 10))}
            className="grid-panel-slider"
          />
        </div>

        {/* Offset X */}
        <div className="grid-panel-col">
          <label className="grid-panel-label">
            Offset X <span className="grid-panel-range">0–{cellPx - 1}</span>
          </label>
          <div className="grid-panel-control">
            <NudgeBtn onClick={() => nudge(setOffsetX, -1, 0, cellPx - 1)} label="−" />
            <input
              type="number" min={0} max={cellPx - 1} value={offsetX}
              onChange={(e) => setOffsetX(clampInt(e.target.value, 0, cellPx - 1, offsetX))}
              className="grid-panel-input"
            />
            <span className="grid-panel-unit">px</span>
            <NudgeBtn onClick={() => nudge(setOffsetX, 1, 0, cellPx - 1)} label="+" />
          </div>
          <input
            type="range" min={0} max={cellPx - 1} value={offsetX}
            onChange={(e) => setOffsetX(parseInt(e.target.value, 10))}
            className="grid-panel-slider"
          />
        </div>

        {/* Offset Y */}
        <div className="grid-panel-col">
          <label className="grid-panel-label">
            Offset Y <span className="grid-panel-range">0–{cellPx - 1}</span>
          </label>
          <div className="grid-panel-control">
            <NudgeBtn onClick={() => nudge(setOffsetY, -1, 0, cellPx - 1)} label="−" />
            <input
              type="number" min={0} max={cellPx - 1} value={offsetY}
              onChange={(e) => setOffsetY(clampInt(e.target.value, 0, cellPx - 1, offsetY))}
              className="grid-panel-input"
            />
            <span className="grid-panel-unit">px</span>
            <NudgeBtn onClick={() => nudge(setOffsetY, 1, 0, cellPx - 1)} label="+" />
          </div>
          <input
            type="range" min={0} max={cellPx - 1} value={offsetY}
            onChange={(e) => setOffsetY(parseInt(e.target.value, 10))}
            className="grid-panel-slider"
          />
        </div>

      </div>

      {/* ── Feet per cell row ────────────────────────────────────── */}
      <div className="grid-panel-opacity-row">
        <div className="grid-panel-opacity-header">
          <label className="grid-panel-label">Scale</label>
          <span className="grid-panel-value">{cellFeet} ft / cell</span>
        </div>
        <div className="flex gap-1.5 mt-1">
          {FEET_OPTIONS.map((ft) => (
            <button
              key={ft}
              type="button"
              onClick={() => setCellFeet(ft)}
              className={`flex-1 rounded border py-1 text-[10px] font-semibold transition ${
                cellFeet === ft
                  ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/20 text-[var(--color-primary)]'
                  : 'border-[var(--color-border)] text-[var(--color-text-muted)] hover:bg-[var(--color-surface-alt)]'
              }`}
              title={`${ft} feet per grid cell`}
            >
              {ft}ft
            </button>
          ))}
        </div>
      </div>

      {/* ── Opacity row: full width ──────────────────────────────── */}
      <div className="grid-panel-opacity-row">
        <div className="grid-panel-opacity-header">
          <label className="grid-panel-label">Grid Opacity</label>
          <span className="grid-panel-value">{Math.round(opacity * 100)}%</span>
        </div>
        <input
          type="range" min={0} max={100} value={Math.round(opacity * 100)}
          onChange={(e) => setOpacity(parseInt(e.target.value, 10) / 100)}
          className="grid-panel-slider"
        />
      </div>

      {/* ── Footer ──────────────────────────────────────────────── */}
      <div className="grid-panel-footer">
        <button
          onClick={handleCancel}
          disabled={isSaving}
          className="grid-panel-btn grid-panel-btn--cancel"
        >
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="h-3 w-3">
            <line x1="2" y1="2" x2="14" y2="14"/><line x1="14" y1="2" x2="2" y2="14"/>
          </svg>
          Cancel
        </button>
        <button
          onClick={handleApply}
          disabled={isSaving || !isDirty}
          className="grid-panel-btn grid-panel-btn--apply"
        >
          {isSaving
            ? <span className="grid-panel-spinner" />
            : (
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-3 w-3">
                <polyline points="2 8 6 12 14 4"/>
              </svg>
            )
          }
          {isSaving ? 'Saving…' : 'Apply'}
        </button>
      </div>
    </div>
  );
}
