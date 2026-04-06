// ---------------------------------------------------------------------------
// DmWallPanel — DM wall drawing tool options panel
//
// Floats beside the toolbar when the 'wall' tool is active.
// Controls:
//   • Wall type: wall / door / window / invisible
//   • Door state: closed / open / locked (only shown when type = door)
//   • Blocks vision / blocks movement toggles
// ---------------------------------------------------------------------------

import { useCallback } from 'react';
import type { WallType, DoorState } from '@nomenomen/shared';
import type { WallToolOptions } from '../map/types';

export interface DmWallPanelProps {
  options: WallToolOptions;
  onChange: (opts: WallToolOptions) => void;
  /** Total wall segment count — shown for context. */
  wallCount?: number;
}

const WALL_TYPES: { value: WallType; label: string; icon: string; hint: string }[] = [
  { value: 'wall', label: 'Wall', icon: '▮', hint: 'Solid wall — blocks vision and movement' },
  { value: 'door', label: 'Door', icon: '🚪', hint: 'Door — can be opened/closed/locked' },
  { value: 'window', label: 'Window', icon: '▯', hint: 'Window — blocks movement, allows vision' },
  {
    value: 'invisible',
    label: 'Invisible',
    icon: '░',
    hint: 'Invisible barrier — DM-only hint line',
  },
];

const DOOR_STATES: { value: DoorState; label: string }[] = [
  { value: 'closed', label: 'Closed' },
  { value: 'open', label: 'Open' },
  { value: 'locked', label: 'Locked' },
];

export function DmWallPanel({ options, onChange, wallCount = 0 }: DmWallPanelProps) {
  const setWallType = useCallback(
    (wallType: WallType) => {
      // Auto-set sensible defaults per type
      const defaults: Partial<WallToolOptions> =
        wallType === 'window'
          ? { blocksVision: false, blocksMovement: true }
          : wallType === 'invisible'
            ? { blocksVision: false, blocksMovement: false }
            : { blocksVision: true, blocksMovement: true };
      onChange({ ...options, wallType, ...defaults });
    },
    [options, onChange],
  );

  const setDoorState = useCallback(
    (doorState: DoorState) => onChange({ ...options, doorState }),
    [options, onChange],
  );

  const toggle = useCallback(
    (field: 'blocksVision' | 'blocksMovement') =>
      onChange({ ...options, [field]: !options[field] }),
    [options, onChange],
  );

  const activeType = WALL_TYPES.find((t) => t.value === options.wallType);

  return (
    <div
      className="absolute right-12 top-1/2 z-20 w-56 -translate-y-1/2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3 shadow-2xl"
      role="dialog"
      aria-label="Wall Settings"
    >
      {/* Header */}
      <div className="mb-3 flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-widest text-[var(--color-primary)]">
          ▥ Wall Tool
        </span>
        {wallCount > 0 && (
          <span className="rounded bg-[var(--color-bg)] px-1.5 py-0.5 text-[10px] text-[var(--color-text-muted)]">
            {wallCount} segment{wallCount !== 1 ? 's' : ''}
          </span>
        )}
      </div>

      {/* Wall type */}
      <div className="mb-3">
        <p className="mb-1.5 text-[11px] text-[var(--color-text-muted)]">Wall type</p>
        <div className="grid grid-cols-2 gap-1">
          {WALL_TYPES.map((t) => (
            <button
              key={t.value}
              onClick={() => setWallType(t.value)}
              title={t.hint}
              className={`flex items-center gap-1.5 rounded-md border px-2 py-1.5 text-xs transition ${
                options.wallType === t.value
                  ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/10 text-[var(--color-primary)]'
                  : 'border-[var(--color-border)] text-[var(--color-text-muted)] hover:bg-[var(--color-surface-alt)]'
              }`}
            >
              <span>{t.icon}</span>
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Door state — only when door type selected */}
      {options.wallType === 'door' && (
        <div className="mb-3">
          <p className="mb-1.5 text-[11px] text-[var(--color-text-muted)]">Default door state</p>
          <div className="flex rounded-md border border-[var(--color-border)] overflow-hidden">
            {DOOR_STATES.map((ds) => (
              <button
                key={ds.value}
                onClick={() => setDoorState(ds.value)}
                className={`flex-1 py-1.5 text-xs transition ${
                  options.doorState === ds.value
                    ? 'bg-[var(--color-primary)] text-white font-semibold'
                    : 'text-[var(--color-text-muted)] hover:bg-[var(--color-surface-alt)]'
                }`}
              >
                {ds.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Vision / Movement toggles */}
      <div className="mb-3 space-y-1.5">
        <p className="text-[11px] text-[var(--color-text-muted)]">Properties</p>
        <label className="flex cursor-pointer items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={options.blocksVision}
            onChange={() => toggle('blocksVision')}
            className="accent-[var(--color-primary)]"
          />
          <span
            className={
              options.blocksVision ? 'text-[var(--color-text)]' : 'text-[var(--color-text-muted)]'
            }
          >
            Blocks vision (line of sight)
          </span>
        </label>
        <label className="flex cursor-pointer items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={options.blocksMovement}
            onChange={() => toggle('blocksMovement')}
            className="accent-[var(--color-primary)]"
          />
          <span
            className={
              options.blocksMovement ? 'text-[var(--color-text)]' : 'text-[var(--color-text-muted)]'
            }
          >
            Blocks movement
          </span>
        </label>
      </div>

      {/* Hint */}
      {activeType && (
        <p className="rounded bg-[var(--color-bg)] px-2 py-1.5 text-[10px] text-[var(--color-text-muted)]">
          {activeType.hint}. Click to chain segments; right-click or Escape to end.
        </p>
      )}
    </div>
  );
}
