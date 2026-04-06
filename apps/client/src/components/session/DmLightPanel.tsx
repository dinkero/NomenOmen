// ---------------------------------------------------------------------------
// DmLightPanel — DM light source placement tool options panel
//
// Floats beside the toolbar when the 'light' tool is active.
// Controls:
//   • Presets: Torch, Lantern, Darkvision, Magical Light, Candle, Daylight
//   • Bright radius (grid cells)
//   • Dim radius (grid cells)
//   • Colour picker
//   • Intensity slider
// ---------------------------------------------------------------------------

import { useCallback } from 'react';
import type { LightToolOptions } from '../map/types';

export interface DmLightPanelProps {
  options: LightToolOptions;
  onChange: (opts: LightToolOptions) => void;
  /** Total light source count — shown for context. */
  lightCount?: number;
}

interface LightPreset {
  id: string;
  label: string;
  icon: string;
  brightRadius: number;
  dimRadius: number;
  color: string;
  intensity: number;
}

// D&D 5e-inspired presets
const PRESETS: LightPreset[] = [
  {
    id: 'torch',
    label: 'Torch',
    icon: '🔥',
    brightRadius: 4,
    dimRadius: 8,
    color: '#ff8c00',
    intensity: 1.0,
  },
  {
    id: 'lantern',
    label: 'Lantern',
    icon: '🏮',
    brightRadius: 6,
    dimRadius: 12,
    color: '#ffc060',
    intensity: 1.0,
  },
  {
    id: 'candle',
    label: 'Candle',
    icon: '🕯',
    brightRadius: 1,
    dimRadius: 2,
    color: '#ffdd88',
    intensity: 0.7,
  },
  {
    id: 'darkvision',
    label: 'Darkvision',
    icon: '👁',
    brightRadius: 0,
    dimRadius: 12,
    color: '#8080ff',
    intensity: 0.5,
  },
  {
    id: 'magic_light',
    label: 'Magic',
    icon: '✨',
    brightRadius: 10,
    dimRadius: 15,
    color: '#80eeee',
    intensity: 0.9,
  },
  {
    id: 'daylight',
    label: 'Daylight',
    icon: '☀',
    brightRadius: 30,
    dimRadius: 30,
    color: '#fffde7',
    intensity: 1.0,
  },
];

export function DmLightPanel({ options, onChange, lightCount = 0 }: DmLightPanelProps) {
  const applyPreset = useCallback(
    (preset: LightPreset) => {
      onChange({
        brightRadius: preset.brightRadius,
        dimRadius: preset.dimRadius,
        color: preset.color,
        intensity: preset.intensity,
      });
    },
    [onChange],
  );

  const setField = useCallback(
    <K extends keyof LightToolOptions>(field: K, value: LightToolOptions[K]) =>
      onChange({ ...options, [field]: value }),
    [options, onChange],
  );

  // Detect which preset is currently active (approximate match)
  const activePresetId =
    PRESETS.find(
      (p) =>
        p.brightRadius === options.brightRadius &&
        p.dimRadius === options.dimRadius &&
        p.color === options.color,
    )?.id ?? null;

  return (
    <div
      className="absolute right-12 top-1/2 z-20 w-60 -translate-y-1/2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3 shadow-2xl"
      role="dialog"
      aria-label="Light Source Settings"
    >
      {/* Header */}
      <div className="mb-3 flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-widest text-[var(--color-primary)]">
          ☀ Light Source
        </span>
        {lightCount > 0 && (
          <span className="rounded bg-[var(--color-bg)] px-1.5 py-0.5 text-[10px] text-[var(--color-text-muted)]">
            {lightCount} placed
          </span>
        )}
      </div>

      {/* Presets */}
      <div className="mb-3">
        <p className="mb-1.5 text-[11px] text-[var(--color-text-muted)]">Presets</p>
        <div className="grid grid-cols-3 gap-1">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              onClick={() => applyPreset(p)}
              className={`flex flex-col items-center gap-0.5 rounded-md border px-1 py-1.5 text-[10px] transition ${
                activePresetId === p.id
                  ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/10 text-[var(--color-primary)]'
                  : 'border-[var(--color-border)] text-[var(--color-text-muted)] hover:bg-[var(--color-surface-alt)]'
              }`}
              title={`${p.label}: ${p.brightRadius}/${p.dimRadius}ft`}
            >
              <span className="text-sm leading-none">{p.icon}</span>
              <span>{p.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Custom radii */}
      <div className="mb-3 space-y-2">
        <p className="text-[11px] text-[var(--color-text-muted)]">Custom radii (grid cells)</p>
        <div className="flex items-center gap-2">
          <label className="w-20 text-[10px] text-[var(--color-text-muted)]">Bright</label>
          <input
            type="number"
            min={0}
            max={60}
            value={options.brightRadius}
            onChange={(e) =>
              setField('brightRadius', Math.max(0, parseInt(e.target.value, 10) || 0))
            }
            className="w-14 rounded border border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-1 text-right text-xs text-[var(--color-text)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
          />
          <input
            type="range"
            min={0}
            max={20}
            value={options.brightRadius}
            onChange={(e) => setField('brightRadius', parseInt(e.target.value, 10))}
            className="flex-1 accent-[var(--color-primary)]"
          />
        </div>
        <div className="flex items-center gap-2">
          <label className="w-20 text-[10px] text-[var(--color-text-muted)]">Dim</label>
          <input
            type="number"
            min={0}
            max={60}
            value={options.dimRadius}
            onChange={(e) => setField('dimRadius', Math.max(0, parseInt(e.target.value, 10) || 0))}
            className="w-14 rounded border border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-1 text-right text-xs text-[var(--color-text)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
          />
          <input
            type="range"
            min={0}
            max={20}
            value={options.dimRadius}
            onChange={(e) => setField('dimRadius', parseInt(e.target.value, 10))}
            className="flex-1 accent-[var(--color-primary)]"
          />
        </div>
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
      <p className="rounded bg-[var(--color-bg)] px-2 py-1.5 text-[10px] text-[var(--color-text-muted)]">
        Click anywhere on the map to place a light source. Right-click a placed light to delete it.
      </p>
    </div>
  );
}
