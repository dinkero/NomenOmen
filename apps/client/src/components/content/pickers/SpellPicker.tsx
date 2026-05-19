// ---------------------------------------------------------------------------
// SpellPicker — Self-contained modal component for selecting spells
// ---------------------------------------------------------------------------
// Provides full modal overlay with search, filters, pagination, and detail view.
// Supports single and multi-select modes with class and level pre-filtering.
// ---------------------------------------------------------------------------

import { useState, useEffect, useRef, useCallback } from 'react';
import type { CampaignContentResolved, ContentBrowseQuery } from '@nomenomen/shared';
import { SPELL_SCHOOLS, CLASS_NAMES } from '@nomenomen/shared';
import { useContentBrowse, useContentDetail } from '../../../hooks/useContentLibrary';
import { SpellCard } from '../SpellCard';

// ── Types ────────────────────────────────────────────────────────────────────

export interface SpellPickerProps {
  campaignId: string;
  isOpen: boolean;
  onClose: () => void;
  onSelect: (spell: { id: string; name: string; data: Record<string, unknown> }) => void;
  classFilter?: string;
  maxLevel?: number;
  inline?: boolean;
  multiSelect?: boolean;
  onMultiSelect?: (spells: Array<{ id: string; name: string; data: Record<string, unknown> }>) => void;
}

// ── Constants ────────────────────────────────────────────────────────────────

const SPELL_LEVELS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
const SPELL_LEVEL_LABELS: Record<number, string> = {
  0: 'Cantrip',
  1: '1st',
  2: '2nd',
  3: '3rd',
  4: '4th',
  5: '5th',
  6: '6th',
  7: '7th',
  8: '8th',
  9: '9th',
};

const SCHOOL_COLORS: Record<string, string> = {
  abjuration: '#4a90d9',
  conjuration: '#d4a017',
  divination: '#a0aab8',
  enchantment: '#c040a0',
  evocation: '#d04020',
  illusion: '#8040c0',
  necromancy: '#40a050',
  transmutation: '#c08830',
};

const LIMIT = 30;

// ── Helpers ──────────────────────────────────────────────────────────────────

function formatLevel(level: number): string {
  return SPELL_LEVEL_LABELS[level] ?? `${level}th`;
}

function getSchoolColor(school: string): string {
  return SCHOOL_COLORS[school.toLowerCase()] ?? '#808080';
}

// Convert resolvedData to SpellCard format
function toSpellCardData(data: Record<string, unknown>) {
  return {
    name: String(data.name ?? ''),
    level: typeof data.level === 'number' ? data.level : 0,
    school: String(data.school ?? ''),
    castingTime: String(data.castingTime ?? data.time ?? '—'),
    range: String(data.range ?? '—'),
    components: String(data.components ?? ''),
    material: data.material ? String(data.material) : undefined,
    duration: String(data.duration ?? '—'),
    concentration: Boolean(data.concentration),
    ritual: Boolean(data.ritual),
    description: String(data.description ?? data.entries ?? ''),
    higherLevel: data.higherLevel ? String(data.higherLevel) : undefined,
    classes: Array.isArray(data.classes) ? data.classes.map(String) : undefined,
    source: data.source ? String(data.source) : undefined,
  };
}

// ── Component ────────────────────────────────────────────────────────────────

export function SpellPicker({
  campaignId,
  isOpen,
  onClose,
  onSelect,
  classFilter,
  maxLevel,
  inline = false,
  multiSelect = false,
  onMultiSelect,
}: SpellPickerProps) {
  // Search & filter state
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [levelFilter, setLevelFilter] = useState<number | undefined>(undefined);
  const [schoolFilter, setSchoolFilter] = useState<string | undefined>(undefined);
  const [classNameFilter, setClassNameFilter] = useState<string | undefined>(classFilter);
  const [concentrationFilter, setConcentrationFilter] = useState<boolean | undefined>(undefined);
  const [ritualFilter, setRitualFilter] = useState<boolean | undefined>(undefined);
  const [page, setPage] = useState(1);

  // Selection state
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [multiSelected, setMultiSelected] = useState<Map<string, { id: string; name: string; data: Record<string, unknown> }>>(new Map());

  // Refs
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // Reset on open
  useEffect(() => {
    if (isOpen) {
      setSearch('');
      setDebouncedSearch('');
      setLevelFilter(undefined);
      setSchoolFilter(undefined);
      setClassNameFilter(classFilter);
      setConcentrationFilter(undefined);
      setRitualFilter(undefined);
      setPage(1);
      setSelectedId(null);
      setMultiSelected(new Map());
    }
  }, [isOpen, classFilter]);

  // Debounce search
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [search]);

  // Build query
  const query: ContentBrowseQuery = {
    search: debouncedSearch || undefined,
    page,
    limit: LIMIT,
    level: levelFilter,
    school: schoolFilter,
    className: classNameFilter,
    concentration: concentrationFilter,
    ritual: ritualFilter,
  };

  const { data, isLoading } = useContentBrowse(campaignId, 'spell', query);
  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const hasMore = data?.hasMore ?? false;
  const totalPages = Math.ceil(total / LIMIT) || 1;

  // Filter by maxLevel client-side (in case server doesn't support it)
  const filteredItems = maxLevel !== undefined
    ? items.filter((item) => {
        const level = item.resolvedData.level;
        return typeof level === 'number' && level <= maxLevel;
      })
    : items;

  // Detail query
  const { data: detailData, isLoading: detailLoading } = useContentDetail(
    campaignId,
    'spell',
    selectedId ?? '',
  );
  const detailSpell = selectedId && detailData?.content ? detailData.content : null;

  // Handlers
  const handleSelect = useCallback((item: CampaignContentResolved) => {
    if (multiSelect) {
      setMultiSelected((prev) => {
        const next = new Map(prev);
        if (next.has(item.id)) {
          next.delete(item.id);
        } else {
          next.set(item.id, { id: item.id, name: item.name, data: item.resolvedData });
        }
        return next;
      });
    } else {
      setSelectedId(item.id);
    }
  }, [multiSelect]);

  const handleConfirm = useCallback(() => {
    if (multiSelect && onMultiSelect) {
      onMultiSelect(Array.from(multiSelected.values()));
      onClose();
    } else if (selectedId && detailSpell) {
      onSelect({ id: detailSpell.id, name: detailSpell.name, data: detailSpell.resolvedData });
      onClose();
    }
  }, [multiSelect, onMultiSelect, multiSelected, selectedId, detailSpell, onSelect, onClose]);

  const handleQuickSelect = useCallback((item: CampaignContentResolved) => {
    if (!multiSelect) {
      onSelect({ id: item.id, name: item.name, data: item.resolvedData });
      onClose();
    }
  }, [multiSelect, onSelect, onClose]);

  // Keyboard handling
  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClose();
    }
  }, [onClose]);

  if (!isOpen) return null;

  const inputCls = 'w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--color-primary)] transition';
  const selectCls = 'w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1.5 text-sm outline-none focus:border-[var(--color-primary)]';
  const labelCls = 'block text-xs font-medium text-[var(--color-text-muted)] mb-1 uppercase tracking-wide';
  const btnPrimary = 'px-4 py-2 rounded-md bg-[var(--color-primary)] text-white font-medium text-sm hover:brightness-110 transition disabled:opacity-50 disabled:cursor-not-allowed';
  const btnSecondary = 'px-4 py-2 rounded-md border border-[var(--color-border)] text-sm hover:bg-[var(--color-surface-alt)] transition';

  // Available levels (respect maxLevel)
  const availableLevels = maxLevel !== undefined
    ? SPELL_LEVELS.filter((l) => l <= maxLevel)
    : SPELL_LEVELS;

  const content = (
    <div
      className={`flex flex-col ${inline ? 'h-full' : 'max-h-[85vh]'}`}
      onKeyDown={handleKeyDown}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--color-border)]">
        <h2 className="text-lg font-semibold">Select Spell</h2>
        <button
          onClick={onClose}
          className="p-1 rounded hover:bg-[var(--color-surface-alt)] transition"
          aria-label="Close"
        >
          <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
            <path d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" />
          </svg>
        </button>
      </div>

      {/* Body */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Filters sidebar */}
        <aside className="w-52 shrink-0 border-r border-[var(--color-border)] p-4 space-y-4 overflow-y-auto">
          {/* Search */}
          <div>
            <label className={labelCls}>Search</label>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Spell name..."
              className={inputCls}
              autoFocus
            />
          </div>

          {/* Class filter */}
          <div>
            <label className={labelCls}>Class</label>
            <select
              value={classNameFilter ?? ''}
              onChange={(e) => {
                setClassNameFilter(e.target.value || undefined);
                setPage(1);
              }}
              className={selectCls}
            >
              <option value="">All classes</option>
              {CLASS_NAMES.map((c) => (
                <option key={c} value={c.toLowerCase()}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {/* Level filter */}
          <div>
            <label className={labelCls}>Level</label>
            <select
              value={levelFilter ?? ''}
              onChange={(e) => {
                setLevelFilter(e.target.value === '' ? undefined : Number(e.target.value));
                setPage(1);
              }}
              className={selectCls}
            >
              <option value="">All levels</option>
              {availableLevels.map((l) => (
                <option key={l} value={l}>
                  {SPELL_LEVEL_LABELS[l]}
                </option>
              ))}
            </select>
          </div>

          {/* School filter */}
          <div>
            <label className={labelCls}>School</label>
            <select
              value={schoolFilter ?? ''}
              onChange={(e) => {
                setSchoolFilter(e.target.value || undefined);
                setPage(1);
              }}
              className={selectCls}
            >
              <option value="">All schools</option>
              {SPELL_SCHOOLS.map((s) => (
                <option key={s} value={s.toLowerCase()}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          {/* Checkboxes */}
          <div className="space-y-2">
            <label className={labelCls}>Filters</label>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={concentrationFilter === true}
                onChange={(e) => {
                  setConcentrationFilter(e.target.checked ? true : undefined);
                  setPage(1);
                }}
                className="rounded"
              />
              Concentration only
            </label>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={ritualFilter === true}
                onChange={(e) => {
                  setRitualFilter(e.target.checked ? true : undefined);
                  setPage(1);
                }}
                className="rounded"
              />
              Ritual only
            </label>
          </div>

          {/* Reset */}
          {(search || levelFilter !== undefined || schoolFilter || classNameFilter || concentrationFilter || ritualFilter) && (
            <button
              onClick={() => {
                setSearch('');
                setDebouncedSearch('');
                setLevelFilter(undefined);
                setSchoolFilter(undefined);
                setClassNameFilter(classFilter);
                setConcentrationFilter(undefined);
                setRitualFilter(undefined);
                setPage(1);
              }}
              className="w-full text-xs py-1.5 rounded border border-[var(--color-border)] hover:bg-[var(--color-surface-alt)] transition"
            >
              Reset Filters
            </button>
          )}
        </aside>

        {/* List */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Results header */}
          <div className="flex items-center justify-between px-4 py-2 border-b border-[var(--color-border)] bg-[var(--color-surface-alt)]/50">
            <p className="text-sm text-[var(--color-text-muted)]">
              {isLoading ? 'Loading...' : `${total.toLocaleString()} spell${total !== 1 ? 's' : ''}`}
              {multiSelect && multiSelected.size > 0 && (
                <span className="ml-2 text-[var(--color-primary)]">
                  ({multiSelected.size} selected)
                </span>
              )}
            </p>
            {totalPages > 1 && (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="px-2 py-1 rounded border border-[var(--color-border)] hover:bg-[var(--color-surface-alt)] disabled:opacity-50 text-sm"
                >
                  ‹
                </button>
                <span className="text-xs">{page} / {totalPages}</span>
                <button
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={!hasMore && page >= totalPages}
                  className="px-2 py-1 rounded border border-[var(--color-border)] hover:bg-[var(--color-surface-alt)] disabled:opacity-50 text-sm"
                >
                  ›
                </button>
              </div>
            )}
          </div>

          {/* Scrollable list */}
          <div ref={listRef} className="flex-1 overflow-y-auto p-3 space-y-1.5">
            {isLoading ? (
              <div className="flex items-center justify-center py-12 text-[var(--color-text-muted)]">
                Loading spells...
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center gap-2">
                <span className="text-3xl opacity-20">✨</span>
                <p className="text-sm text-[var(--color-text-muted)]">
                  No spells match your filters.
                </p>
              </div>
            ) : (
              filteredItems.map((item) => {
                const d = item.resolvedData;
                const level = typeof d.level === 'number' ? d.level : 0;
                const school = String(d.school ?? '');
                const isSelected = multiSelect ? multiSelected.has(item.id) : selectedId === item.id;

                return (
                  <button
                    key={item.id}
                    onClick={() => handleSelect(item)}
                    onDoubleClick={() => handleQuickSelect(item)}
                    className={`w-full text-left rounded-lg border px-3 py-2.5 transition ${
                      isSelected
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/10'
                        : 'border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-primary)]/50 hover:bg-[var(--color-surface-alt)]'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      {multiSelect && (
                        <span className={`w-4 h-4 rounded border flex items-center justify-center ${
                          isSelected ? 'bg-[var(--color-primary)] border-[var(--color-primary)]' : 'border-[var(--color-border)]'
                        }`}>
                          {isSelected && (
                            <svg width="10" height="10" viewBox="0 0 10 10" fill="white">
                              <path d="M8.5 2.5L4 7L1.5 4.5" stroke="white" strokeWidth="2" fill="none" />
                            </svg>
                          )}
                        </span>
                      )}
                      <span className="font-medium text-sm truncate flex-1">{item.name}</span>
                      <span
                        className="text-xs px-1.5 py-0.5 rounded"
                        style={{ background: `${getSchoolColor(school)}20`, color: getSchoolColor(school) }}
                      >
                        {formatLevel(level)}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-xs text-[var(--color-text-muted)]">
                      <span style={{ color: getSchoolColor(school) }}>
                        {school.charAt(0).toUpperCase() + school.slice(1)}
                      </span>
                      {!!d.concentration && (
                        <span className="px-1 py-0.5 rounded bg-purple-900/30 text-purple-300 text-[10px]">
                          C
                        </span>
                      )}
                      {!!d.ritual && (
                        <span className="px-1 py-0.5 rounded bg-amber-900/30 text-amber-300 text-[10px]">
                          R
                        </span>
                      )}
                      <span className="ml-auto opacity-60">{item.source}</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Detail panel */}
        {selectedId && !multiSelect && (
          <aside className="w-80 shrink-0 border-l border-[var(--color-border)] overflow-y-auto bg-[var(--color-surface-alt)]/30">
            {detailLoading ? (
              <div className="flex items-center justify-center py-12 text-[var(--color-text-muted)]">
                Loading...
              </div>
            ) : detailSpell ? (
              <div className="p-4">
                <SpellCard spell={toSpellCardData(detailSpell.resolvedData)} />
              </div>
            ) : null}
          </aside>
        )}
      </div>

      {/* Footer */}
      <div className="flex items-center justify-end gap-3 px-5 py-4 border-t border-[var(--color-border)]">
        <button onClick={onClose} className={btnSecondary}>
          Cancel
        </button>
        <button
          onClick={handleConfirm}
          disabled={multiSelect ? multiSelected.size === 0 : !selectedId}
          className={btnPrimary}
        >
          {multiSelect ? `Select (${multiSelected.size})` : 'Select'}
        </button>
      </div>
    </div>
  );

  if (inline) {
    return (
      <div className="h-full bg-[var(--color-bg)] rounded-lg border border-[var(--color-border)] overflow-hidden">
        {content}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Overlay */}
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      />
      {/* Panel */}
      <div className="relative w-full max-w-5xl bg-[var(--color-bg)] rounded-lg shadow-2xl border border-[var(--color-border)] overflow-hidden">
        {content}
      </div>
    </div>
  );
}
