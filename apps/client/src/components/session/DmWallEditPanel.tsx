// ---------------------------------------------------------------------------
// DmWallEditPanel — per-wall property editor
//
// Appears when the DM clicks on an existing wall/door/window in select mode.
// Allows editing:
//   • Wall type (wall / door / window / invisible)
//   • Door state (closed / open / locked) — only for doors
//   • Blocks vision / blocks movement toggles
//
// Positioned as an absolute overlay near the right toolbar.
// Hides when the DM clicks elsewhere on the map (handled by the parent).
// ---------------------------------------------------------------------------

import { useCallback } from 'react';
import type { Wall, WallType, DoorState } from '@nomenomen/shared';

export interface DmWallEditPanelProps {
  /** The currently selected wall. Panel is hidden when null. */
  wall: Wall | null;
  /** Emitted when the user changes a wall property. */
  onUpdate: (wallId: string, changes: Partial<Wall>) => void;
  /** Emitted when the user clicks Delete. */
  onDelete: (wallId: string) => void;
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

export function DmWallEditPanel({ wall, onUpdate, onDelete }: DmWallEditPanelProps) {
  // All hooks must be called unconditionally — the early return is at the end.

  const setWallType = useCallback(
    (wallType: WallType) => {
      if (!wall) return;
      const defaults: Partial<Wall> =
        wallType === 'window'
          ? { blocksVision: false, blocksMovement: true }
          : wallType === 'invisible'
            ? { blocksVision: false, blocksMovement: false }
            : { blocksVision: true, blocksMovement: true };
      onUpdate(wall.id, {
        wallType,
        doorState: wallType === 'door' ? (wall.doorState ?? 'closed') : null,
        ...defaults,
      });
    },
    [wall, onUpdate],
  );

  const setDoorState = useCallback(
    (doorState: DoorState) => {
      if (!wall) return;
      onUpdate(wall.id, { doorState });
    },
    [wall, onUpdate],
  );

  const toggleBlocks = useCallback(
    (field: 'blocksVision' | 'blocksMovement') => {
      if (!wall) return;
      onUpdate(wall.id, { [field]: !wall[field] });
    },
    [wall, onUpdate],
  );

  const handleDelete = useCallback(() => {
    if (!wall) return;
    onDelete(wall.id);
  }, [wall, onDelete]);

  // Hidden when no wall is selected — must come after all hooks.
  if (!wall) return null;

  const activeType = WALL_TYPES.find((t) => t.value === wall.wallType);

  return (
    <div
      className="absolute right-12 top-1/2 z-20 w-56 -translate-y-1/2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3 shadow-2xl"
      role="dialog"
      aria-label="Edit Wall"
      // Stop pointer events from bubbling to the canvas (which would deselect)
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div className="mb-3 flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-widest text-[var(--color-primary)]">
          ▥ Edit Wall
        </span>
        <button
          onClick={handleDelete}
          title="Delete this wall segment"
          className="rounded px-1.5 py-0.5 text-[10px] text-red-400 transition hover:bg-red-900/30"
        >
          Delete
        </button>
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
                wall.wallType === t.value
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

      {/* Door state — only when door type */}
      {wall.wallType === 'door' && (
        <div className="mb-3">
          <p className="mb-1.5 text-[11px] text-[var(--color-text-muted)]">Door state</p>
          <div className="flex overflow-hidden rounded-md border border-[var(--color-border)]">
            {DOOR_STATES.map((ds) => (
              <button
                key={ds.value}
                onClick={() => setDoorState(ds.value)}
                className={`flex-1 py-1.5 text-xs transition ${
                  wall.doorState === ds.value
                    ? 'bg-[var(--color-primary)] font-semibold text-white'
                    : 'text-[var(--color-text-muted)] hover:bg-[var(--color-surface-alt)]'
                }`}
              >
                {ds.label}
              </button>
            ))}
          </div>
          {wall.doorState === 'open' && (
            <p className="mt-1 text-[10px] text-green-400">Open door — tokens can pass through</p>
          )}
        </div>
      )}

      {/* Vision / Movement toggles */}
      <div className="mb-3 space-y-1.5">
        <p className="text-[11px] text-[var(--color-text-muted)]">Properties</p>
        <label className="flex cursor-pointer items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={wall.blocksVision}
            onChange={() => toggleBlocks('blocksVision')}
            className="accent-[var(--color-primary)]"
          />
          <span
            className={
              wall.blocksVision ? 'text-[var(--color-text)]' : 'text-[var(--color-text-muted)]'
            }
          >
            Blocks vision (line of sight)
          </span>
        </label>
        <label className="flex cursor-pointer items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={wall.blocksMovement}
            onChange={() => toggleBlocks('blocksMovement')}
            className="accent-[var(--color-primary)]"
          />
          <span
            className={
              wall.blocksMovement ? 'text-[var(--color-text)]' : 'text-[var(--color-text-muted)]'
            }
          >
            Blocks movement
          </span>
        </label>
      </div>

      {/* Type hint */}
      {activeType && (
        <p className="rounded bg-[var(--color-bg)] px-2 py-1.5 text-[10px] text-[var(--color-text-muted)]">
          {activeType.hint}
        </p>
      )}
    </div>
  );
}
