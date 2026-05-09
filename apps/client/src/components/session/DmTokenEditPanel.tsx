// ---------------------------------------------------------------------------
// DmTokenEditPanel — DM-only floating panel for editing a selected token's
// properties: size (D&D presets + custom), label, visibility, conditions, HP.
// ---------------------------------------------------------------------------

import { useState, useCallback, useEffect, useRef } from 'react';
import type { UpdateTokenInput, TokenHpEntry, TokenAura } from '@nomenomen/shared';
import type { CanvasToken } from '../map/types';
import { CREATURE_SIZE_PRESETS, type CreatureSizeValue } from './DmTokenPanel';
import { hpGradientColor } from './DmCombatHpSetupModal';
import { type NpcStatus, NPC_STATUS_COLORS, getNpcStatus, setNpcStatus } from './types';
import {
  DND_CONDITIONS,
  getActiveConditions,
  hasCondition,
  toggleCondition,
  clearAllConditions,
} from './dndConditions';
import { TokenAuraEditor } from './TokenAuraEditor';

// ── Helpers ────────────────────────────────────────────────────────────────

/** Try to match a token's current width×height to a known D&D size preset. */
function detectSizePreset(w: number, h: number): CreatureSizeValue | 'custom' {
  const match = CREATURE_SIZE_PRESETS.find((p) => p.width === w && p.height === h);
  return match ? match.value : 'custom';
}

// ── Props ──────────────────────────────────────────────────────────────────

export interface DmTokenEditPanelProps {
  /** The currently selected token to edit. `null` means nothing selected. */
  token: CanvasToken | null;
  /** Callback to persist changes via the API. */
  onUpdateToken: (tokenId: string, input: UpdateTokenInput) => void;
  /** Callback to permanently delete the token from the map. */
  onDeleteToken: (tokenId: string) => void;
  /** Whether a mutation is in-flight. */
  isSaving?: boolean;
  /** Called when the DM wants to close/deselect. */
  onClose: () => void;
  /** Current HP overrides for this token (from sessionStore.tokenHpMap). */
  tokenHp?: TokenHpEntry;
  /**
   * Called when the DM updates HP for this token.
   * For player tokens only current may be changed; for NPCs both current & max.
   */
  onUpdateTokenHp?: (tokenId: string, hp: TokenHpEntry) => void;
}

// ── Component ──────────────────────────────────────────────────────────────

export function DmTokenEditPanel({
  token,
  onUpdateToken,
  onDeleteToken,
  isSaving = false,
  onClose,
  tokenHp,
  onUpdateTokenHp,
}: DmTokenEditPanelProps) {
  // ── Local form state — seeded from the selected token ──────────────────

  const [label, setLabel] = useState('');
  const [width, setWidth] = useState(1);
  const [height, setHeight] = useState(1);
  const [visible, setVisible] = useState(true);
  const [sizePreset, setSizePreset] = useState<CreatureSizeValue | 'custom'>('medium');
  // Two-step delete confirmation — requires a second click within 3 s
  const [confirmDelete, setConfirmDelete] = useState(false);
  const confirmTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // HP local state
  const [hpCurrent, setHpCurrent] = useState(0);
  const [hpMax, setHpMax] = useState(0);
  const isPlayer = token?.tokenType === 'character';
  const isNpc = token?.tokenType === 'npc';

  // NPC status (friendly / neutral / enemy) — stored in token.conditions
  const [npcStatus, setNpcStatusState] = useState<NpcStatus>('enemy');

  // Conditions section open/collapsed
  const [conditionsExpanded, setConditionsExpanded] = useState(false);
  // Auras section open/collapsed
  const [aurasExpanded, setAurasExpanded] = useState(false);

  // Track which token we're editing to re-seed when selection changes
  const prevTokenId = useRef<string | null>(null);

  useEffect(() => {
    if (!token) return;
    if (token.id !== prevTokenId.current) {
      setLabel(token.label);
      setWidth(token.width);
      setHeight(token.height);
      setVisible(token.visible);
      setSizePreset(detectSizePreset(token.width, token.height));
      // Seed NPC status from conditions
      if (token.tokenType === 'npc') {
        setNpcStatusState(getNpcStatus((token.conditions as string[]) ?? []));
      }
      // Auto-expand conditions if token already has some
      const activeConds = getActiveConditions((token.conditions as string[]) ?? []);
      if (activeConds.length > 0) setConditionsExpanded(true);
      prevTokenId.current = token.id;
    }
  }, [token]);

  // Sync HP when tokenHp prop changes (e.g. another client updates HP)
  useEffect(() => {
    if (tokenHp) {
      setHpCurrent(tokenHp.current);
      setHpMax(tokenHp.max);
    } else if (token) {
      // Fall back to token's built-in hp or sensible default
      setHpCurrent(token.hp?.current ?? 10);
      setHpMax(token.hp?.max ?? 10);
    }
  }, [tokenHp, token?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Handlers — must be declared before any early return (Rules of Hooks) ──

  const handlePresetChange = useCallback((value: CreatureSizeValue | 'custom') => {
    setSizePreset(value);
    if (value !== 'custom') {
      const preset = CREATURE_SIZE_PRESETS.find((p) => p.value === value);
      if (preset) {
        setWidth(preset.width);
        setHeight(preset.height);
      }
    }
  }, []);

  const handleSave = useCallback(() => {
    if (!token) return;

    const changes: UpdateTokenInput = {};
    if (label !== token.label) changes.label = label;
    if (width !== token.width) changes.width = width;
    if (height !== token.height) changes.height = height;
    if (visible !== token.visible) changes.visible = visible;

    if (Object.keys(changes).length === 0) return;
    onUpdateToken(token.id, changes);
  }, [token, label, width, height, visible, onUpdateToken]);

  const handleHpCurrentChange = useCallback(
    (raw: string) => {
      if (!token) return;
      const value = Math.max(0, Math.min(hpMax, parseInt(raw, 10) || 0));
      setHpCurrent(value);
      onUpdateTokenHp?.(token.id, { current: value, max: hpMax });
    },
    [token, hpMax, onUpdateTokenHp],
  );

  const handleHpMaxChange = useCallback(
    (raw: string) => {
      if (!token) return;
      const value = Math.max(0, parseInt(raw, 10) || 0);
      const clampedCurrent = Math.min(hpCurrent, value);
      setHpMax(value);
      setHpCurrent(clampedCurrent);
      onUpdateTokenHp?.(token.id, { current: clampedCurrent, max: value });
    },
    [token, hpCurrent, onUpdateTokenHp],
  );

  const handleQuickSize = useCallback(
    (preset: CreatureSizeValue) => {
      if (!token) return;
      const p = CREATURE_SIZE_PRESETS.find((s) => s.value === preset);
      if (!p) return;
      setSizePreset(preset);
      setWidth(p.width);
      setHeight(p.height);
      // Immediately persist
      onUpdateToken(token.id, { width: p.width, height: p.height });
    },
    [token, onUpdateToken],
  );

  const handleToggleVisibility = useCallback(() => {
    if (!token) return;
    const newVisible = !visible;
    setVisible(newVisible);
    // Immediately persist
    onUpdateToken(token.id, { visible: newVisible });
  }, [token, visible, onUpdateToken]);

  const handleNpcStatusChange = useCallback(
    (status: NpcStatus) => {
      if (!token) return;
      setNpcStatusState(status);
      const currentConditions = (token.conditions as string[]) ?? [];
      const updatedConditions = setNpcStatus(currentConditions, status);
      // Immediately persist
      onUpdateToken(token.id, { conditions: updatedConditions });
    },
    [token, onUpdateToken],
  );

  const handleToggleCondition = useCallback(
    (conditionId: string) => {
      if (!token) return;
      const currentConditions = (token.conditions as string[]) ?? [];
      const updated = toggleCondition(currentConditions, conditionId);
      onUpdateToken(token.id, { conditions: updated });
    },
    [token, onUpdateToken],
  );

  const handleClearAllConditions = useCallback(() => {
    if (!token) return;
    const currentConditions = (token.conditions as string[]) ?? [];
    const updated = clearAllConditions(currentConditions);
    onUpdateToken(token.id, { conditions: updated });
  }, [token, onUpdateToken]);

  const handleAurasChange = useCallback(
    (newAuras: TokenAura[]) => {
      if (!token) return;
      onUpdateToken(token.id, { auras: newAuras });
    },
    [token, onUpdateToken],
  );

  const handleDeleteClick = useCallback(() => {
    if (!token) return;
    if (!confirmDelete) {
      // First click: enter confirmation mode, auto-cancel after 3 s
      setConfirmDelete(true);
      if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
      confirmTimerRef.current = setTimeout(() => {
        setConfirmDelete(false);
        confirmTimerRef.current = null;
      }, 3000);
    } else {
      // Second click: execute delete
      if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
      setConfirmDelete(false);
      onDeleteToken(token.id);
      onClose();
    }
  }, [token, confirmDelete, onDeleteToken, onClose]);

  // ── Derived ──────────────────────────────────────────────────────────────
  // Early return AFTER all hooks — satisfies React Rules of Hooks.

  if (!token) return null;

  const hasChanges =
    label !== token.label ||
    width !== token.width ||
    height !== token.height ||
    visible !== token.visible;

  // Derive current persisted NPC status from token conditions for display
  const persistedNpcStatus = isNpc ? getNpcStatus((token.conditions as string[]) ?? []) : null;

  const hpPercent = hpMax > 0 ? Math.max(0, Math.min(1, hpCurrent / hpMax)) : 0;
  const hpBarColor = hpGradientColor(hpPercent);

  const tokenConditions = (token.conditions as string[]) ?? [];
  const activeConditionIds = getActiveConditions(tokenConditions);
  const activeCount = activeConditionIds.length;

  // ── Render ───────────────────────────────────────────────────────────────

  return (
    <div className="absolute right-[348px] top-3 z-30 w-[272px] rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] shadow-xl">
      {/* ── Header ────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between border-b border-[var(--color-border)] px-3 py-2">
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
            Edit Token
          </p>
          <p className="truncate text-xs font-medium text-[var(--color-text)]">{token.label}</p>
        </div>
        <button
          onClick={onClose}
          className="ml-2 flex h-5 w-5 shrink-0 items-center justify-center rounded text-xs text-[var(--color-text-muted)] hover:bg-[var(--color-surface-alt)] hover:text-[var(--color-text)]"
          title="Close"
        >
          ✕
        </button>
      </div>

      <div className="space-y-3 p-3">
        {/* ── Token info ───────────────────────────────────────────────── */}
        <div className="flex flex-wrap gap-2 text-[10px] text-[var(--color-text-muted)]">
          <span className="rounded bg-[var(--color-bg)] px-1.5 py-0.5">{token.tokenType}</span>
          <span className="rounded bg-[var(--color-bg)] px-1.5 py-0.5">
            pos ({token.x},{token.y})
          </span>
          <span className="rounded bg-[var(--color-bg)] px-1.5 py-0.5">
            {token.width}×{token.height}
          </span>
          {!token.visible && (
            <span className="rounded bg-yellow-900/40 px-1.5 py-0.5 text-yellow-200">hidden</span>
          )}
          {activeCount > 0 && (
            <span
              className="rounded px-1.5 py-0.5 font-semibold"
              style={{ background: 'rgba(239,68,68,0.15)', color: '#f87171' }}
            >
              {activeCount} condition{activeCount !== 1 ? 's' : ''}
            </span>
          )}
        </div>

        {/* ── Label (name) ─────────────────────────────────────────────── */}
        <div>
          <label className="mb-0.5 block text-[10px] font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
            Name
          </label>
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            className="w-full rounded border border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-1 text-xs outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
            placeholder="Token name"
          />
        </div>

        {/* ── Size preset ──────────────────────────────────────────────── */}
        <div>
          <label className="mb-0.5 block text-[10px] font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
            Size
          </label>
          {/* Quick-size buttons */}
          <div className="mb-1.5 flex flex-wrap gap-1">
            {CREATURE_SIZE_PRESETS.map((p) => {
              const isActive = sizePreset === p.value && width === p.width && height === p.height;
              return (
                <button
                  key={p.value}
                  onClick={() => handleQuickSize(p.value)}
                  disabled={isSaving}
                  className={`rounded border px-1.5 py-0.5 text-[10px] font-medium transition ${
                    isActive
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/20 text-[var(--color-primary)]'
                      : 'border-[var(--color-border)] text-[var(--color-text-muted)] hover:bg-[var(--color-surface-alt)] hover:text-[var(--color-text)]'
                  }`}
                  title={`${p.label} — ${p.width}×${p.height}`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          {/* Custom width/height inputs */}
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1">
              <label className="text-[10px] text-[var(--color-text-muted)]">W</label>
              <input
                type="number"
                min={1}
                max={10}
                value={width}
                onChange={(e) => {
                  const v = Math.max(1, Math.min(10, Number(e.target.value)));
                  setWidth(v);
                  setSizePreset(detectSizePreset(v, height));
                }}
                className="w-12 rounded border border-[var(--color-border)] bg-[var(--color-bg)] px-1.5 py-0.5 text-center text-xs outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
              />
            </div>
            <span className="text-[10px] text-[var(--color-text-muted)]">×</span>
            <div className="flex items-center gap-1">
              <label className="text-[10px] text-[var(--color-text-muted)]">H</label>
              <input
                type="number"
                min={1}
                max={10}
                value={height}
                onChange={(e) => {
                  const v = Math.max(1, Math.min(10, Number(e.target.value)));
                  setHeight(v);
                  setSizePreset(detectSizePreset(width, v));
                }}
                className="w-12 rounded border border-[var(--color-border)] bg-[var(--color-bg)] px-1.5 py-0.5 text-center text-xs outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
              />
            </div>
            <span className="text-[10px] text-[var(--color-text-muted)]">cells</span>
          </div>
        </div>

        {/* ── Visibility toggle ────────────────────────────────────────── */}
        <div className="flex items-center justify-between">
          <label className="text-[10px] font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
            Visible to players
          </label>
          <button
            onClick={handleToggleVisibility}
            disabled={isSaving}
            className={`relative h-5 w-9 rounded-full transition ${
              visible ? 'bg-[var(--color-primary)]' : 'bg-[var(--color-border)]'
            }`}
            title={visible ? 'Click to hide from players' : 'Click to show to players'}
          >
            <span
              className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${
                visible ? 'left-[18px]' : 'left-0.5'
              }`}
            />
          </button>
        </div>

        {/* ── NPC Status (friendly / neutral / enemy) ──────────────────── */}
        {isNpc && (
          <div>
            <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
              Disposition
            </label>
            <div className="flex gap-1.5">
              {(['friendly', 'neutral', 'enemy'] as NpcStatus[]).map((status) => {
                const isActive = (persistedNpcStatus ?? npcStatus) === status;
                const color = NPC_STATUS_COLORS[status];
                const lbl = status.charAt(0).toUpperCase() + status.slice(1);
                return (
                  <button
                    key={status}
                    onClick={() => handleNpcStatusChange(status)}
                    disabled={isSaving}
                    className="flex-1 rounded border px-1.5 py-1 text-[10px] font-semibold transition"
                    style={{
                      borderColor: isActive ? color : 'var(--color-border)',
                      background: isActive ? `${color}22` : 'transparent',
                      color: isActive ? color : 'var(--color-text-muted)',
                    }}
                    title={`Mark as ${lbl}`}
                  >
                    {lbl}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* ── D&D Conditions ───────────────────────────────────────────── */}
        <div>
          {/* Collapsible header */}
          <button
            onClick={() => setConditionsExpanded((v) => !v)}
            className="flex w-full items-center justify-between rounded px-1 py-0.5 hover:bg-[var(--color-surface-alt)] transition"
          >
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
                Conditions
              </span>
              {activeCount > 0 && (
                <span
                  className="flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[9px] font-bold"
                  style={{ background: '#ef444440', color: '#f87171' }}
                >
                  {activeCount}
                </span>
              )}
            </div>
            <span
              className="text-[10px] transition-transform duration-150"
              style={{
                color: 'var(--color-text-muted)',
                display: 'inline-block',
                transform: conditionsExpanded ? 'rotate(180deg)' : 'rotate(0deg)',
              }}
            >
              ▾
            </span>
          </button>

          {/* Active condition pills preview (always visible when any active) */}
          {!conditionsExpanded && activeCount > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {DND_CONDITIONS.filter((c) => hasCondition(tokenConditions, c.id)).map((cond) => (
                <span
                  key={cond.id}
                  className="flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                  style={{
                    background: `${cond.color}22`,
                    border: `1px solid ${cond.color}55`,
                    color: cond.color,
                  }}
                >
                  <span>{cond.icon}</span>
                  <span>{cond.label}</span>
                </span>
              ))}
            </div>
          )}

          {/* Expanded condition grid */}
          {conditionsExpanded && (
            <div className="mt-2 space-y-1.5">
              {/* Clear all button */}
              {activeCount > 0 && (
                <button
                  onClick={handleClearAllConditions}
                  disabled={isSaving}
                  className="mb-1 w-full rounded border border-[var(--color-border)] px-2 py-1 text-[10px] font-medium text-[var(--color-text-muted)] transition hover:border-red-700/50 hover:bg-red-900/10 hover:text-red-400"
                >
                  ✕ Clear all conditions
                </button>
              )}

              {/* Group by severity */}
              {[3, 2, 1].map((severity) => {
                const group = DND_CONDITIONS.filter((c) => c.severity === severity);
                const groupLabel =
                  severity === 3 ? 'Severe' : severity === 2 ? 'Moderate' : 'Minor';
                return (
                  <div key={severity}>
                    <p className="mb-1 text-[9px] font-bold uppercase tracking-widest"
                       style={{ color: 'var(--color-text-muted)', opacity: 0.6 }}>
                      {groupLabel}
                    </p>
                    <div className="grid grid-cols-2 gap-1">
                      {group.map((cond) => {
                        const active = hasCondition(tokenConditions, cond.id);
                        return (
                          <button
                            key={cond.id}
                            onClick={() => handleToggleCondition(cond.id)}
                            disabled={isSaving}
                            title={cond.description}
                            className="flex items-center gap-1.5 rounded px-2 py-1.5 text-left text-[10px] font-medium transition"
                            style={{
                              background: active ? `${cond.color}22` : 'transparent',
                              border: active
                                ? `1px solid ${cond.color}88`
                                : '1px solid var(--color-border)',
                              color: active ? cond.color : 'var(--color-text-muted)',
                            }}
                          >
                            <span className="text-sm leading-none">{cond.icon}</span>
                            <span className="leading-tight">{cond.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ── Auras ────────────────────────────────────────────────────── */}
        <div>
          <button
            onClick={() => setAurasExpanded((v) => !v)}
            className="flex w-full items-center justify-between rounded px-1 py-0.5 hover:bg-[var(--color-surface-alt)] transition"
          >
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
                Auras
              </span>
              {(token.auras?.length ?? 0) > 0 && (
                <span
                  className="flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[9px] font-bold"
                  style={{ background: '#3b82f640', color: '#3b82f6' }}
                >
                  {token.auras!.length}
                </span>
              )}
            </div>
            <span
              className="text-[10px] transition-transform duration-150"
              style={{
                color: 'var(--color-text-muted)',
                display: 'inline-block',
                transform: aurasExpanded ? 'rotate(180deg)' : 'rotate(0deg)',
              }}
            >
              ▾
            </span>
          </button>

          {aurasExpanded && (
            <div className="mt-2">
              <TokenAuraEditor
                auras={token.auras ?? []}
                onChange={handleAurasChange}
                disabled={isSaving}
              />
            </div>
          )}
        </div>

        {/* ── HP editor — NPC only; player HP is managed via the character HUD ── */}
        {isPlayer ? (
          <div
            className="rounded-md px-3 py-2 text-[11px] italic"
            style={{
              background: 'rgba(124,92,191,0.08)',
              border: '1px solid rgba(124,92,191,0.2)',
              color: 'var(--color-text-muted)',
              fontFamily: 'var(--font-body)',
            }}
          >
            Player HP is managed by the player from their character HUD.
          </div>
        ) : (
          <div>
            <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
              Hit Points
            </label>
            {/* HP bar preview */}
            <div
              className="mb-2 h-2 w-full overflow-hidden rounded-full"
              style={{ background: 'var(--color-border)' }}
            >
              <div
                className="h-full rounded-full transition-all duration-150"
                style={{ width: `${hpPercent * 100}%`, background: hpBarColor }}
              />
            </div>
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1">
                <label className="text-[10px] text-[var(--color-text-muted)]">Current</label>
                <input
                  type="number"
                  min={0}
                  max={hpMax}
                  value={hpCurrent}
                  onChange={(e) => handleHpCurrentChange(e.target.value)}
                  className="w-14 rounded border border-[var(--color-border)] bg-[var(--color-bg)] px-1.5 py-0.5 text-center text-xs outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
                />
              </div>
              <span className="text-[10px] text-[var(--color-text-muted)]">/</span>
              <div className="flex items-center gap-1">
                <label className="text-[10px] text-[var(--color-text-muted)]">Max</label>
                <input
                  type="number"
                  min={0}
                  max={999}
                  value={hpMax}
                  onChange={(e) => handleHpMaxChange(e.target.value)}
                  className="w-14 rounded border border-[var(--color-border)] bg-[var(--color-bg)] px-1.5 py-0.5 text-center text-xs outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
                />
              </div>
              <span className="text-[10px] text-[var(--color-text-muted)]">HP</span>
            </div>
          </div>
        )}

        {/* ── Save button (for label changes that aren't instant) ──────── */}
        {hasChanges && (
          <button
            onClick={handleSave}
            disabled={isSaving || !label.trim()}
            className="w-full rounded bg-[var(--color-primary)] px-3 py-1.5 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
          >
            {isSaving ? 'Saving…' : '💾 Save Changes'}
          </button>
        )}

        {/* ── Delete token button (two-step confirmation) ─────────────── */}
        <div className="border-t border-[var(--color-border)] pt-2">
          <button
            onClick={handleDeleteClick}
            disabled={isSaving}
            className={`w-full rounded border px-3 py-1.5 text-xs font-semibold transition ${
              confirmDelete
                ? 'border-red-500 bg-red-900/30 text-red-300 hover:bg-red-900/50'
                : 'border-red-700/50 text-red-400 hover:bg-red-900/20'
            } disabled:cursor-not-allowed disabled:opacity-50`}
            title={
              confirmDelete ? 'Click again to confirm deletion' : 'Delete this token from the map'
            }
          >
            {confirmDelete ? '⚠ Confirm Delete' : '🗑 Delete Token'}
          </button>
          {confirmDelete && (
            <p className="mt-0.5 text-center text-[9px] text-red-400/70">
              Click again to permanently remove
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
