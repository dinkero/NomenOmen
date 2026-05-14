// ---------------------------------------------------------------------------
// DmLightPanel — DM light source placement tool options panel
//
// Floats beside the toolbar when the 'light' tool is active.
//
// Presets are organised into two categories:
//   • Equipment — mundane light sources (Candle, Lamp, Torch, Lanterns)
//   • Spells    — magical light sources (Light, Dancing Lights, etc.)
//
// Radii are entered in feet (the D&D native unit) and converted to grid
// cells internally using the map's gridCellFeet setting (default 5 ft).
//
// All preset values follow the D&D 5e (2024) rules exactly.
// ---------------------------------------------------------------------------

import { useCallback, useState } from 'react';
import type { LightToolOptions } from '../map/types';

export interface DmLightPanelProps {
  options: LightToolOptions;
  onChange: (opts: LightToolOptions) => void;
  /** Total light source count — shown for context. */
  lightCount?: number;
  /** Feet per grid cell (from map settings). Defaults to 5. */
  gridCellFeet?: number;
}

interface LightPreset {
  id: string;
  label: string;
  /** Bright light radius in feet. */
  brightFt: number;
  /** Dim light radius in feet (total radius, NOT additional). */
  dimFt: number;
  color: string;
  intensity: number;
  /** Short rules note shown on hover / in subtitle. */
  note: string;
}

// ── D&D 5e (2024) Equipment presets ────────────────────────────────────────
//
// Source: D&D Beyond Basic Rules 2024 — Equipment / Adventuring Gear
//
// Note: "Dim" values here are the TOTAL dim-light radius (bright + additional
// dim), matching how the VTT renders concentric circles. The D&D rules state
// "additional X feet" — we add them together for the outer circle.

const EQUIPMENT_PRESETS: LightPreset[] = [
  {
    id: 'candle',
    label: 'Candle',
    brightFt: 5,
    dimFt: 10,
    color: '#ffdd88',
    intensity: 0.7,
    note: 'Bright 5 ft, dim +5 ft. Burns 1 hour.',
  },
  {
    id: 'lamp',
    label: 'Lamp',
    brightFt: 15,
    dimFt: 45,
    color: '#ffc060',
    intensity: 0.9,
    note: 'Bright 15 ft, dim +30 ft. Burns Oil.',
  },
  {
    id: 'torch',
    label: 'Torch',
    brightFt: 20,
    dimFt: 40,
    color: '#ff8c00',
    intensity: 1.0,
    note: 'Bright 20 ft, dim +20 ft. Burns 1 hour.',
  },
  {
    id: 'hooded_lantern',
    label: 'Hooded Lantern',
    brightFt: 30,
    dimFt: 60,
    color: '#ffc060',
    intensity: 1.0,
    note: 'Bright 30 ft, dim +30 ft. Lowered: dim 5 ft.',
  },
  {
    id: 'bullseye_lantern',
    label: 'Bullseye Lantern',
    brightFt: 60,
    dimFt: 120,
    color: '#ffe0a0',
    intensity: 1.0,
    note: 'Bright 60-ft cone, dim +60 ft. (Cone not simulated.)',
  },
];

// ── D&D 5e (2024) Spell presets ────────────────────────────────────────────

const SPELL_PRESETS: LightPreset[] = [
  {
    id: 'light_cantrip',
    label: 'Light',
    brightFt: 20,
    dimFt: 40,
    color: '#ffffff',
    intensity: 0.9,
    note: 'Cantrip. Bright 20 ft, dim +20 ft.',
  },
  {
    id: 'dancing_lights',
    label: 'Dancing Lights',
    brightFt: 0,
    dimFt: 10,
    color: '#aaddff',
    intensity: 0.5,
    note: 'Cantrip. Dim 10 ft each (no bright).',
  },
  {
    id: 'continual_flame',
    label: 'Continual Flame',
    brightFt: 20,
    dimFt: 40,
    color: '#ff6040',
    intensity: 1.0,
    note: '2nd level. Bright 20 ft, dim +20 ft. Permanent.',
  },
  {
    id: 'daylight',
    label: 'Daylight',
    brightFt: 60,
    dimFt: 120,
    color: '#fffde7',
    intensity: 1.0,
    note: '3rd level. Bright 60 ft, dim +60 ft.',
  },
];

const ALL_PRESETS = [...EQUIPMENT_PRESETS, ...SPELL_PRESETS];

// ── Helpers ────────────────────────────────────────────────────────────────

/** Convert feet to grid cells given a gridCellFeet value. */
function ftToCells(ft: number, cellFt: number): number {
  return cellFt > 0 ? ft / cellFt : ft / 5;
}

/** Convert grid cells to feet given a gridCellFeet value. */
function cellsToFt(cells: number, cellFt: number): number {
  return cells * cellFt;
}

// ── Component ──────────────────────────────────────────────────────────────

export function DmLightPanel({
  options,
  onChange,
  lightCount = 0,
  gridCellFeet = 5,
}: DmLightPanelProps) {
  // Track which category tab is active
  const [activeTab, setActiveTab] = useState<'equipment' | 'spells'>('equipment');

  const applyPreset = useCallback(
    (preset: LightPreset) => {
      onChange({
        brightRadius: ftToCells(preset.brightFt, gridCellFeet),
        dimRadius: ftToCells(preset.dimFt, gridCellFeet),
        color: preset.color,
        intensity: preset.intensity,
      });
    },
    [onChange, gridCellFeet],
  );

  const setField = useCallback(
    <K extends keyof LightToolOptions>(field: K, value: LightToolOptions[K]) =>
      onChange({ ...options, [field]: value }),
    [options, onChange],
  );

  /** Set bright radius from a feet input. */
  const setBrightFt = useCallback(
    (ft: number) => setField('brightRadius', ftToCells(ft, gridCellFeet)),
    [setField, gridCellFeet],
  );

  /** Set dim radius from a feet input. */
  const setDimFt = useCallback(
    (ft: number) => setField('dimRadius', ftToCells(ft, gridCellFeet)),
    [setField, gridCellFeet],
  );

  // Current values in feet for display
  const brightFt = cellsToFt(options.brightRadius, gridCellFeet);
  const dimFt = cellsToFt(options.dimRadius, gridCellFeet);

  // Detect which preset is currently active (approximate match)
  const activePresetId =
    ALL_PRESETS.find(
      (p) =>
        ftToCells(p.brightFt, gridCellFeet) === options.brightRadius &&
        ftToCells(p.dimFt, gridCellFeet) === options.dimRadius &&
        p.color === options.color,
    )?.id ?? null;

  const visiblePresets = activeTab === 'equipment' ? EQUIPMENT_PRESETS : SPELL_PRESETS;

  return (
    <div
      className="absolute right-12 top-1/2 z-20 w-64 -translate-y-1/2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3 shadow-2xl"
      role="dialog"
      aria-label="Light Source Settings"
    >
      {/* Header */}
      <div className="mb-3 flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-widest text-[var(--color-primary)]">
          Light Source
        </span>
        {lightCount > 0 && (
          <span className="rounded bg-[var(--color-bg)] px-1.5 py-0.5 text-[10px] text-[var(--color-text-muted)]">
            {lightCount} placed
          </span>
        )}
      </div>

      {/* Category tabs */}
      <div className="mb-2 flex rounded-md border border-[var(--color-border)] text-[10px]">
        <button
          onClick={() => setActiveTab('equipment')}
          className={`flex-1 px-2 py-1 transition ${
            activeTab === 'equipment'
              ? 'bg-[var(--color-primary)]/15 font-semibold text-[var(--color-primary)]'
              : 'text-[var(--color-text-muted)] hover:bg-[var(--color-surface-alt)]'
          } rounded-l-md`}
        >
          Equipment
        </button>
        <button
          onClick={() => setActiveTab('spells')}
          className={`flex-1 border-l border-[var(--color-border)] px-2 py-1 transition ${
            activeTab === 'spells'
              ? 'bg-[var(--color-primary)]/15 font-semibold text-[var(--color-primary)]'
              : 'text-[var(--color-text-muted)] hover:bg-[var(--color-surface-alt)]'
          } rounded-r-md`}
        >
          Spells
        </button>
      </div>

      {/* Presets */}
      <div className="mb-3 space-y-1">
        {visiblePresets.map((p) => (
          <button
            key={p.id}
            onClick={() => applyPreset(p)}
            className={`flex w-full items-center gap-2 rounded-md border px-2 py-1.5 text-left transition ${
              activePresetId === p.id
                ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/10'
                : 'border-[var(--color-border)] hover:bg-[var(--color-surface-alt)]'
            }`}
            title={p.note}
          >
            {/* Colour swatch */}
            <span
              className="inline-block h-3 w-3 shrink-0 rounded-full border border-white/20"
              style={{ backgroundColor: p.color }}
            />
            <span className="flex flex-1 flex-col">
              <span
                className={`text-[11px] font-medium leading-tight ${
                  activePresetId === p.id
                    ? 'text-[var(--color-primary)]'
                    : 'text-[var(--color-text)]'
                }`}
              >
                {p.label}
              </span>
              <span className="text-[9px] leading-tight text-[var(--color-text-muted)]">
                {p.brightFt > 0 ? `${p.brightFt} ft bright` : 'No bright'}
                {p.dimFt > 0 ? ` / ${p.dimFt} ft dim` : ''}
              </span>
            </span>
          </button>
        ))}
      </div>

      {/* Divider */}
      <div className="mb-3 border-t border-[var(--color-border)]" />

      {/* Custom radii — input in feet */}
      <div className="mb-3 space-y-2">
        <p className="text-[11px] font-medium text-[var(--color-text-muted)]">Custom</p>

        {/* Bright */}
        <div className="flex items-center gap-2">
          <label className="w-10 text-[10px] text-[var(--color-text-muted)]">Bright</label>
          <input
            type="number"
            min={0}
            max={300}
            step={gridCellFeet}
            value={brightFt}
            onChange={(e) => setBrightFt(Math.max(0, parseInt(e.target.value, 10) || 0))}
            className="w-14 rounded border border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-1 text-right text-xs text-[var(--color-text)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
          />
          <span className="text-[9px] text-[var(--color-text-muted)]">ft</span>
          <input
            type="range"
            min={0}
            max={120}
            step={gridCellFeet}
            value={brightFt}
            onChange={(e) => setBrightFt(parseInt(e.target.value, 10))}
            className="flex-1 accent-[var(--color-primary)]"
          />
        </div>

        {/* Dim */}
        <div className="flex items-center gap-2">
          <label className="w-10 text-[10px] text-[var(--color-text-muted)]">Dim</label>
          <input
            type="number"
            min={0}
            max={300}
            step={gridCellFeet}
            value={dimFt}
            onChange={(e) => setDimFt(Math.max(0, parseInt(e.target.value, 10) || 0))}
            className="w-14 rounded border border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-1 text-right text-xs text-[var(--color-text)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
          />
          <span className="text-[9px] text-[var(--color-text-muted)]">ft</span>
          <input
            type="range"
            min={0}
            max={120}
            step={gridCellFeet}
            value={dimFt}
            onChange={(e) => setDimFt(parseInt(e.target.value, 10))}
            className="flex-1 accent-[var(--color-primary)]"
          />
        </div>

        {/* Grid cells readout — secondary info */}
        <p className="text-[9px] text-[var(--color-text-muted)]">
          = {options.brightRadius} / {options.dimRadius} cells ({gridCellFeet} ft/cell)
        </p>
      </div>

      {/* Colour */}
      <div className="mb-3 flex items-center gap-2">
        <label className="text-[11px] text-[var(--color-text-muted)]">Colour</label>
        <input
          type="color"
          value={options.color}
          onChange={(e) => setField('color', e.target.value)}
          className="h-7 w-10 cursor-pointer rounded border border-[var(--color-border)] bg-transparent p-0.5"
          title="Light colour"
        />
        <span className="font-mono text-[10px] text-[var(--color-text-muted)]">
          {options.color}
        </span>
      </div>

      {/* Intensity */}
      <div className="mb-3">
        <label className="mb-1 block text-[11px] text-[var(--color-text-muted)]">
          Intensity — {Math.round(options.intensity * 100)}%
        </label>
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(options.intensity * 100)}
          onChange={(e) => setField('intensity', parseInt(e.target.value, 10) / 100)}
          className="w-full accent-[var(--color-primary)]"
        />
      </div>

      {/* Hint */}
      <p className="rounded bg-[var(--color-bg)] px-2 py-1.5 text-[10px] leading-relaxed text-[var(--color-text-muted)]">
        Click on the map to place a light source.
        <br />
        Right-click a placed light to delete it.
      </p>
    </div>
  );
}
