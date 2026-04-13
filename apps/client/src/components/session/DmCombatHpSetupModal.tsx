// ---------------------------------------------------------------------------
// DmCombatHpSetupModal — DM-only modal shown before starting combat.
// Allows the DM to set max and current HP for each token on the map.
// Player tokens: only current HP can be overridden (max comes from character).
// NPC / object tokens: both max and current HP can be set.
// ---------------------------------------------------------------------------

import { useState, useCallback, useEffect } from 'react';
import type { CanvasToken } from '../map/types';
import type { TokenHpEntry } from '@nomenomen/shared';

interface TokenHpRow {
  tokenId: string;
  label: string;
  tokenType: string;
  color: string | null;
  imageUrl: string | null;
  isPlayer: boolean;
  hpCurrent: number;
  hpMax: number;
}

interface DmCombatHpSetupModalProps {
  tokens: CanvasToken[];
  /** Existing HP overrides already set for the session */
  existingHpMap: Record<string, TokenHpEntry>;
  onConfirm: (hpMap: Record<string, TokenHpEntry>) => void;
  onCancel: () => void;
}

const TOKEN_TYPE_COLORS: Record<string, string> = {
  character: '#5b8dd9',
  npc: '#e07b3a',
  object: '#888888',
};

export function DmCombatHpSetupModal({
  tokens,
  existingHpMap,
  onConfirm,
  onCancel,
}: DmCombatHpSetupModalProps) {
  // Build initial row state from tokens + any existing HP overrides
  const [rows, setRows] = useState<TokenHpRow[]>(() =>
    tokens
      .filter((t) => t.tokenType !== 'object')
      .map((t) => {
        const existing = existingHpMap[t.id];
        return {
          tokenId: t.id,
          label: t.label,
          tokenType: t.tokenType,
          color: t.color,
          imageUrl: t.imageUrl,
          isPlayer: t.tokenType === 'character',
          hpCurrent: existing?.current ?? t.hp?.current ?? 10,
          hpMax: existing?.max ?? t.hp?.max ?? 10,
        };
      }),
  );

  // Re-seed when token list changes (e.g. a new token dropped mid-modal)
  useEffect(() => {
    setRows(
      tokens
        .filter((t) => t.tokenType !== 'object')
        .map((t) => {
          const existing = existingHpMap[t.id];
          return {
            tokenId: t.id,
            label: t.label,
            tokenType: t.tokenType,
            color: t.color,
            imageUrl: t.imageUrl,
            isPlayer: t.tokenType === 'character',
            hpCurrent: existing?.current ?? t.hp?.current ?? 10,
            hpMax: existing?.max ?? t.hp?.max ?? 10,
          };
        }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tokens.length]);

  const updateRow = useCallback((tokenId: string, field: 'hpCurrent' | 'hpMax', raw: string) => {
    const value = Math.max(0, parseInt(raw, 10) || 0);
    setRows((prev) =>
      prev.map((r) => {
        if (r.tokenId !== tokenId) return r;
        if (field === 'hpMax') {
          // When max decreases below current, clamp current too
          return { ...r, hpMax: value, hpCurrent: Math.min(r.hpCurrent, value) };
        }
        return { ...r, [field]: Math.min(value, r.hpMax) };
      }),
    );
  }, []);

  const handleConfirm = useCallback(() => {
    const hpMap: Record<string, TokenHpEntry> = {};
    for (const row of rows) {
      hpMap[row.tokenId] = { current: row.hpCurrent, max: row.hpMax };
    }
    onConfirm(hpMap);
  }, [rows, onConfirm]);

  const players = rows.filter((r) => r.isPlayer);
  const npcs = rows.filter((r) => !r.isPlayer);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      style={{ background: 'rgba(0,0,0,0.7)' }}
    >
      <div
        className="relative flex max-h-[85vh] w-[520px] flex-col rounded-xl border border-[var(--color-border)] shadow-2xl"
        style={{ background: 'var(--color-surface)' }}
      >
        {/* ── Header ─────────────────────────────────────────────────── */}
        <div className="flex items-center gap-3 border-b border-[var(--color-border)] px-5 py-3">
          <svg
            viewBox="0 0 16 16"
            fill="none"
            className="h-4 w-4 shrink-0"
            style={{ color: '#e05252' }}
          >
            <path
              d="M8 1L10.5 6H15L11 9.5L12.5 15L8 12L3.5 15L5 9.5L1 6H5.5L8 1Z"
              fill="currentColor"
              opacity="0.4"
            />
            <path
              d="M8 3L10 7H14L10.5 9.5L12 14L8 11.5L4 14L5.5 9.5L2 7H6L8 3Z"
              fill="currentColor"
            />
          </svg>
          <div>
            <p
              className="text-xs font-semibold uppercase tracking-widest"
              style={{ color: 'var(--color-text-muted)', fontFamily: 'var(--font-ui)' }}
            >
              Combat Setup
            </p>
            <p className="text-sm font-bold" style={{ color: 'var(--color-text)' }}>
              Set HP for all combatants
            </p>
          </div>
        </div>

        {/* ── Body ──────────────────────────────────────────────────── */}
        <div className="flex-1 overflow-y-auto px-5 py-3 space-y-4">
          {rows.length === 0 && (
            <p
              className="text-center italic py-6"
              style={{ color: 'var(--color-text-muted)', fontSize: 13 }}
            >
              No tokens on the map. Drop tokens first, then start combat.
            </p>
          )}

          {/* Players section */}
          {players.length > 0 && (
            <section>
              <p
                className="mb-1.5 text-[10px] font-semibold uppercase tracking-widest"
                style={{ color: 'var(--color-text-muted)', fontFamily: 'var(--font-ui)' }}
              >
                Players — current HP only (max is locked to character sheet)
              </p>
              <div className="space-y-1">
                {players.map((row) => (
                  <TokenHpRowEditor
                    key={row.tokenId}
                    row={row}
                    onUpdate={updateRow}
                    canEditMax={false}
                  />
                ))}
              </div>
            </section>
          )}

          {/* NPCs section */}
          {npcs.length > 0 && (
            <section>
              <p
                className="mb-1.5 text-[10px] font-semibold uppercase tracking-widest"
                style={{ color: 'var(--color-text-muted)', fontFamily: 'var(--font-ui)' }}
              >
                Monsters / NPCs
              </p>
              <div className="space-y-1">
                {npcs.map((row) => (
                  <TokenHpRowEditor
                    key={row.tokenId}
                    row={row}
                    onUpdate={updateRow}
                    canEditMax={true}
                  />
                ))}
              </div>
            </section>
          )}
        </div>

        {/* ── Footer ──────────────────────────────────────────────────── */}
        <div className="flex items-center justify-end gap-2 border-t border-[var(--color-border)] px-5 py-3">
          <button
            onClick={onCancel}
            className="rounded border border-[var(--color-border)] px-4 py-1.5 text-xs font-medium transition hover:bg-[var(--color-surface-alt)]"
            style={{ color: 'var(--color-text-muted)' }}
          >
            Cancel
          </button>
          <button
            onClick={handleConfirm}
            className="rounded px-5 py-1.5 text-xs font-bold text-white transition hover:opacity-90"
            style={{ background: '#e05252' }}
          >
            ⚔ Start Combat
          </button>
        </div>
      </div>
    </div>
  );
}

// ── TokenHpRowEditor ────────────────────────────────────────────────────────

interface TokenHpRowEditorProps {
  row: TokenHpRow;
  onUpdate: (tokenId: string, field: 'hpCurrent' | 'hpMax', raw: string) => void;
  canEditMax: boolean;
}

function TokenHpRowEditor({ row, onUpdate, canEditMax }: TokenHpRowEditorProps) {
  const pct = row.hpMax > 0 ? Math.max(0, Math.min(1, row.hpCurrent / row.hpMax)) : 0;
  const barColor = hpGradientColor(pct);

  return (
    <div
      className="flex items-center gap-3 rounded-lg px-3 py-2"
      style={{ background: 'var(--color-bg)', border: '1px solid var(--color-border)' }}
    >
      {/* Avatar */}
      <div
        className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full text-xs font-bold text-white"
        style={{
          background: row.color ?? TOKEN_TYPE_COLORS[row.tokenType] ?? '#888',
          boxShadow: `0 0 0 2px ${row.color ?? TOKEN_TYPE_COLORS[row.tokenType] ?? '#888'}44`,
        }}
      >
        {row.imageUrl ? (
          <img src={row.imageUrl} alt={row.label} className="h-full w-full object-cover" />
        ) : (
          row.label.charAt(0).toUpperCase()
        )}
      </div>

      {/* Name + bar */}
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-semibold" style={{ color: 'var(--color-text)' }}>
          {row.label}
          <span
            className="ml-1.5 text-[9px] uppercase tracking-wide"
            style={{ color: 'var(--color-text-muted)' }}
          >
            {row.isPlayer ? 'player' : 'npc'}
          </span>
        </p>
        {/* HP bar preview */}
        <div
          className="mt-1 h-1.5 w-full overflow-hidden rounded-full"
          style={{ background: 'var(--color-border)' }}
        >
          <div
            className="h-full rounded-full transition-all duration-150"
            style={{ width: `${pct * 100}%`, background: barColor }}
          />
        </div>
      </div>

      {/* HP inputs */}
      <div className="flex items-center gap-1 shrink-0">
        <input
          type="number"
          min={0}
          max={row.hpMax}
          value={row.hpCurrent}
          onChange={(e) => onUpdate(row.tokenId, 'hpCurrent', e.target.value)}
          className="w-12 rounded border border-[var(--color-border)] bg-[var(--color-surface)] px-1.5 py-0.5 text-center text-xs outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
          title="Current HP"
        />
        <span className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>
          /
        </span>
        <input
          type="number"
          min={0}
          max={999}
          value={row.hpMax}
          onChange={(e) => onUpdate(row.tokenId, 'hpMax', e.target.value)}
          disabled={!canEditMax}
          className="w-12 rounded border border-[var(--color-border)] bg-[var(--color-surface)] px-1.5 py-0.5 text-center text-xs outline-none focus:ring-1 focus:ring-[var(--color-primary)] disabled:cursor-not-allowed disabled:opacity-40"
          title={canEditMax ? 'Max HP' : 'Max HP (locked to character sheet)'}
        />
        <span className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>
          HP
        </span>
      </div>
    </div>
  );
}

// ── HP gradient helper ─────────────────────────────────────────────────────

/**
 * Returns a CSS colour string interpolated from red (0%) → yellow (50%) → green (100%).
 */
export function hpGradientColor(pct: number): string {
  const t = Math.max(0, Math.min(1, pct));
  let r: number, g: number;
  if (t < 0.5) {
    // red → yellow
    r = 220;
    g = Math.round(t * 2 * 180);
  } else {
    // yellow → green
    r = Math.round((1 - (t - 0.5) * 2) * 220);
    g = 180;
  }
  return `rgb(${r},${g},40)`;
}
