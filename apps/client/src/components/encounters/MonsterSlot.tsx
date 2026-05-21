// ---------------------------------------------------------------------------
// MonsterSlot — Single monster entry in the Encounter Builder
// Shows name, CR, XP badge, count selector (+/- buttons), and remove button
// ---------------------------------------------------------------------------

import { useCallback } from 'react';
import { crToXp } from '@nomenomen/shared';

// ── Types ───────────────────────────────────────────────────────────────────

export interface EncounterMonster {
  name: string;
  cr: string;
  count: number;
  source?: string;
  monsterId?: string;
}

interface MonsterSlotProps {
  monster: EncounterMonster;
  onUpdate: (updated: EncounterMonster) => void;
  onRemove: () => void;
}

// ── Component ───────────────────────────────────────────────────────────────

export function MonsterSlot({ monster, onUpdate, onRemove }: MonsterSlotProps) {
  const xpPerUnit = crToXp(monster.cr);
  const totalXp = xpPerUnit * monster.count;

  const handleIncrement = useCallback(() => {
    onUpdate({ ...monster, count: monster.count + 1 });
  }, [monster, onUpdate]);

  const handleDecrement = useCallback(() => {
    if (monster.count > 1) {
      onUpdate({ ...monster, count: monster.count - 1 });
    }
  }, [monster, onUpdate]);

  return (
    <div
      className="flex items-center gap-3 rounded-lg border px-3 py-2"
      style={{
        backgroundColor: 'var(--color-surface)',
        borderColor: 'var(--color-border)',
      }}
    >
      {/* Monster info */}
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium" style={{ color: 'var(--color-text)' }}>
          {monster.name}
        </div>
        <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--color-text-muted)' }}>
          <span>CR {monster.cr}</span>
          {monster.source && (
            <>
              <span style={{ color: 'var(--color-text-dim)' }}>·</span>
              <span>{monster.source}</span>
            </>
          )}
        </div>
      </div>

      {/* XP badge */}
      <span
        className="shrink-0 rounded px-2 py-0.5 font-mono text-xs"
        style={{
          backgroundColor: 'var(--color-gold-subtle)',
          color: 'var(--color-gold)',
        }}
      >
        {totalXp.toLocaleString()} XP
      </span>

      {/* Count selector */}
      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={handleDecrement}
          disabled={monster.count <= 1}
          className="flex h-6 w-6 items-center justify-center rounded text-sm transition-colors disabled:opacity-30"
          style={{
            backgroundColor: 'var(--color-surface-alt)',
            color: 'var(--color-text)',
          }}
          aria-label="Decrease count"
        >
          -
        </button>
        <span className="w-6 text-center font-mono text-sm" style={{ color: 'var(--color-text)' }}>
          {monster.count}
        </span>
        <button
          type="button"
          onClick={handleIncrement}
          className="flex h-6 w-6 items-center justify-center rounded text-sm transition-colors"
          style={{
            backgroundColor: 'var(--color-surface-alt)',
            color: 'var(--color-text)',
          }}
          aria-label="Increase count"
        >
          +
        </button>
      </div>

      {/* Remove button */}
      <button
        type="button"
        onClick={onRemove}
        className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-sm transition-colors hover:opacity-80"
        style={{
          backgroundColor: 'rgba(224, 82, 82, 0.15)',
          color: 'var(--color-danger)',
        }}
        aria-label={`Remove ${monster.name}`}
      >
        ×
      </button>
    </div>
  );
}
