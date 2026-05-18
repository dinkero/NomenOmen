// ---------------------------------------------------------------------------
// TokenAuraEditor — Edit aura rings for a selected token
//
// Displays a list of current auras with controls to add/remove.
// Each aura: radius (feet), color, opacity, optional label.
// ---------------------------------------------------------------------------

import { useState, useCallback, useEffect, useRef } from 'react';
import type { TokenAura } from '@nomenomen/shared';

const AURA_RADIUS_PRESETS = [5, 10, 15, 20, 30, 60] as const;
const AURA_COLOR_PRESETS = [
  { label: 'Red',    value: '#ef4444' },
  { label: 'Blue',   value: '#3b82f6' },
  { label: 'Green',  value: '#22c55e' },
  { label: 'Yellow', value: '#eab308' },
  { label: 'Purple', value: '#a855f7' },
  { label: 'White',  value: '#f8fafc' },
  { label: 'Orange', value: '#f97316' },
  { label: 'Cyan',   value: '#06b6d4' },
] as const;

export interface TokenAuraEditorProps {
  auras: TokenAura[];
  onChange: (auras: TokenAura[]) => void;
  disabled?: boolean;
}

function generateId(): string {
  return Math.random().toString(36).slice(2, 10);
}

function AuraRow({
  aura,
  onUpdate,
  onRemove,
  disabled,
}: {
  aura: TokenAura;
  onUpdate: (updated: TokenAura) => void;
  onRemove: () => void;
  disabled?: boolean;
}) {
  // Local state for the label so typing doesn't trigger a server round-trip
  // on every keystroke (which would cause the input to lose focus).
  const [localLabel, setLocalLabel] = useState(aura.label ?? '');
  const inputRef = useRef<HTMLInputElement>(null);

  // Sync from prop when the server sends back updated data and the input
  // is NOT focused (i.e. user isn't actively typing).
  useEffect(() => {
    if (document.activeElement !== inputRef.current) {
      setLocalLabel(aura.label ?? '');
    }
  }, [aura.label]);

  const commitLabel = useCallback(() => {
    const trimmed = localLabel.trim();
    const newLabel = trimmed || undefined;
    if (newLabel !== aura.label) {
      onUpdate({ ...aura, label: newLabel });
    }
  }, [localLabel, aura, onUpdate]);

  return (
    <div className="rounded border border-[var(--color-border)] bg-[var(--color-bg)] p-2 space-y-2">
      {/* Color + label row */}
      <div className="flex items-center gap-2">
        {/* Color swatch */}
        <div className="flex gap-1 flex-wrap">
          {AURA_COLOR_PRESETS.map((c) => (
            <button
              key={c.value}
              type="button"
              disabled={disabled}
              onClick={() => onUpdate({ ...aura, color: c.value })}
              title={c.label}
              className="h-4 w-4 rounded-full border transition hover:scale-110"
              style={{
                background: c.value,
                borderColor: aura.color === c.value ? '#fff' : 'transparent',
                boxShadow: aura.color === c.value ? `0 0 0 1px ${c.value}` : 'none',
              }}
            />
          ))}
        </div>
        <button
          type="button"
          onClick={onRemove}
          disabled={disabled}
          className="ml-auto flex h-5 w-5 shrink-0 items-center justify-center rounded text-xs text-red-400 hover:bg-red-900/20 hover:text-red-300 transition"
          title="Remove aura"
        >
          ✕
        </button>
      </div>

      {/* Radius + opacity */}
      <div className="flex items-center gap-3 text-[10px]">
        <div className="flex items-center gap-1">
          <span className="text-[var(--color-text-muted)]">Radius</span>
          <select
            value={aura.radiusFt}
            disabled={disabled}
            onChange={(e) => onUpdate({ ...aura, radiusFt: Number(e.target.value) })}
            className="rounded border border-[var(--color-border)] bg-[var(--color-surface)] px-1 py-0.5 text-[10px] outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
          >
            {AURA_RADIUS_PRESETS.map((r) => (
              <option key={r} value={r}>{r} ft</option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-1 flex-1">
          <span className="text-[var(--color-text-muted)] shrink-0">Opacity</span>
          <input
            type="range"
            min={5}
            max={60}
            step={5}
            value={Math.round(aura.opacity * 100)}
            disabled={disabled}
            onChange={(e) =>
              onUpdate({ ...aura, opacity: Number(e.target.value) / 100 })
            }
            className="flex-1 h-1 accent-[var(--color-primary)]"
          />
          <span className="text-[var(--color-text-muted)] w-7 text-right">
            {Math.round(aura.opacity * 100)}%
          </span>
        </div>
      </div>

      {/* Optional label — local state, committed on blur / Enter */}
      <input
        ref={inputRef}
        type="text"
        value={localLabel}
        disabled={disabled}
        onChange={(e) => setLocalLabel(e.target.value)}
        onBlur={commitLabel}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            commitLabel();
            (e.target as HTMLInputElement).blur();
          }
        }}
        placeholder="Label (optional)"
        className="w-full rounded border border-[var(--color-border)] bg-[var(--color-surface)] px-1.5 py-0.5 text-[10px] outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
      />
    </div>
  );
}

export function TokenAuraEditor({ auras, onChange, disabled = false }: TokenAuraEditorProps) {
  const handleUpdate = useCallback(
    (index: number, updated: TokenAura) => {
      const next = [...auras];
      next[index] = updated;
      onChange(next);
    },
    [auras, onChange],
  );

  const handleRemove = useCallback(
    (index: number) => {
      onChange(auras.filter((_, i) => i !== index));
    },
    [auras, onChange],
  );

  const handleAdd = useCallback(() => {
    onChange([
      ...auras,
      {
        id: generateId(),
        radiusFt: 10,
        color: '#3b82f6',
        opacity: 0.25,
      },
    ]);
  }, [auras, onChange]);

  return (
    <div className="space-y-2">
      {auras.map((aura, i) => (
        <AuraRow
          key={aura.id}
          aura={aura}
          onUpdate={(updated) => handleUpdate(i, updated)}
          onRemove={() => handleRemove(i)}
          disabled={disabled}
        />
      ))}

      <button
        type="button"
        onClick={handleAdd}
        disabled={disabled || auras.length >= 5}
        className="w-full rounded border border-dashed border-[var(--color-border)] px-2 py-1.5 text-[10px] text-[var(--color-text-muted)] transition hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] disabled:cursor-not-allowed disabled:opacity-40"
      >
        + Add Aura
      </button>

      {auras.length === 0 && (
        <p className="text-center text-[10px] text-[var(--color-text-muted)] italic">
          No auras. Add one above.
        </p>
      )}
    </div>
  );
}
