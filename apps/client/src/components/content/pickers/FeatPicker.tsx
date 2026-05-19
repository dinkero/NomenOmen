// ---------------------------------------------------------------------------
// FeatPicker — Self-contained modal component for selecting feats
// ---------------------------------------------------------------------------
// Provides full modal overlay with search, source filter, pagination, and
// detail view. Shows feat prerequisites and descriptions.
// ---------------------------------------------------------------------------

import { useState, useEffect, useRef, useCallback } from 'react';
import type { CampaignContentResolved, ContentBrowseQuery } from '@nomenomen/shared';
import { useContentBrowse, useContentDetail } from '../../../hooks/useContentLibrary';

// ── Types ────────────────────────────────────────────────────────────────────

export interface FeatPickerProps {
  campaignId: string;
  isOpen: boolean;
  onClose: () => void;
  onSelect: (feat: { id: string; name: string; data: Record<string, unknown> }) => void;
  characterLevel?: number;
  inline?: boolean;
}

// ── Constants ────────────────────────────────────────────────────────────────

const LIMIT = 30;

// ── Helpers ──────────────────────────────────────────────────────────────────

function getPrerequisiteText(data: Record<string, unknown>): string | null {
  if (data.prerequisite) {
    if (typeof data.prerequisite === 'string') return data.prerequisite;
    if (Array.isArray(data.prerequisite)) {
      return data.prerequisite
        .map((p) => {
          if (typeof p === 'string') return p;
          if (typeof p === 'object' && p !== null) {
            // 5etools format: { ability: {...}, level: {...}, etc. }
            const parts: string[] = [];
            const prereq = p as Record<string, unknown>;
            if (prereq.level) parts.push(`Level ${prereq.level}`);
            if (prereq.ability) {
              const abilities = prereq.ability as Record<string, number>;
              for (const [key, val] of Object.entries(abilities)) {
                parts.push(`${key.toUpperCase()} ${val}+`);
              }
            }
            if (prereq.race) {
              const races = prereq.race as Array<{ name: string }>;
              parts.push(races.map((r) => r.name).join(' or '));
            }
            if (prereq.spellcasting) parts.push('Spellcasting');
            if (prereq.proficiency) parts.push('Proficiency');
            return parts.join(', ') || JSON.stringify(p);
          }
          return String(p);
        })
        .join('; ');
    }
  }
  return null;
}

function getAbilityIncreaseText(data: Record<string, unknown>): string | null {
  const asi = data.ability as
    | Array<Record<string, number | Record<string, number>>>
    | undefined;
  if (!asi || !Array.isArray(asi) || asi.length === 0) return null;

  return asi
    .map((entry) => {
      const parts: string[] = [];
      for (const [key, val] of Object.entries(entry)) {
        if (key === 'choose') continue;
        if (typeof val === 'number') {
          parts.push(`${key.toUpperCase()} +${val}`);
        }
      }
      if (entry.choose && typeof entry.choose === 'object') {
        const choose = entry.choose as Record<string, unknown>;
        const count = choose.count ?? 1;
        const amount = choose.amount ?? 1;
        parts.push(`Choose ${count}: +${amount}`);
      }
      return parts.join(', ');
    })
    .filter(Boolean)
    .join('; ');
}

function getDescriptionText(data: Record<string, unknown>): string {
  if (typeof data.description === 'string') return data.description;
  if (Array.isArray(data.entries)) {
    return data.entries
      .map((entry) => {
        if (typeof entry === 'string') return entry;
        if (typeof entry === 'object' && entry !== null) {
          const e = entry as Record<string, unknown>;
          if (e.type === 'list' && Array.isArray(e.items)) {
            return e.items.map((i: unknown) => `• ${typeof i === 'string' ? i : JSON.stringify(i)}`).join('\n');
          }
          if (typeof e.entries === 'string') return e.entries;
          if (Array.isArray(e.entries)) {
            return (e.entries as unknown[]).map((sub) => (typeof sub === 'string' ? sub : '')).join(' ');
          }
          if (e.name && e.entries) {
            const subEntries = Array.isArray(e.entries)
              ? (e.entries as unknown[]).map((sub) => (typeof sub === 'string' ? sub : '')).join(' ')
              : String(e.entries);
            return `${e.name}. ${subEntries}`;
          }
        }
        return '';
      })
      .filter(Boolean)
      .join('\n\n');
  }
  return '';
}

// ── Component ────────────────────────────────────────────────────────────────

export function FeatPicker({
  campaignId,
  isOpen,
  onClose,
  onSelect,
  characterLevel: _characterLevel,
  inline = false,
}: FeatPickerProps) {
  // Search & filter state
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState<string | undefined>(undefined);
  const [page, setPage] = useState(1);

  // Selection state
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Refs
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Track available sources from results
  const [knownSources, setKnownSources] = useState<string[]>([]);

  // Reset on open
  useEffect(() => {
    if (isOpen) {
      setSearch('');
      setDebouncedSearch('');
      setSourceFilter(undefined);
      setPage(1);
      setSelectedId(null);
    }
  }, [isOpen]);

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
    source: sourceFilter,
    page,
    limit: LIMIT,
  };

  const { data, isLoading } = useContentBrowse(campaignId, 'feat', query);
  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const hasMore = data?.hasMore ?? false;
  const totalPages = Math.ceil(total / LIMIT) || 1;

  // Collect sources
  useEffect(() => {
    if (items.length > 0) {
      setKnownSources((prev) => {
        const combined = new Set([...prev, ...items.map((i) => i.source)]);
        return Array.from(combined).sort();
      });
    }
  }, [items]);

  // Detail query
  const { data: detailData, isLoading: detailLoading } = useContentDetail(
    campaignId,
    'feat',
    selectedId ?? '',
  );
  const detailFeat = selectedId && detailData?.content ? detailData.content : null;

  // Handlers
  const handleConfirm = useCallback(() => {
    if (selectedId && detailFeat) {
      onSelect({ id: detailFeat.id, name: detailFeat.name, data: detailFeat.resolvedData });
      onClose();
    }
  }, [selectedId, detailFeat, onSelect, onClose]);

  const handleQuickSelect = useCallback((item: CampaignContentResolved) => {
    onSelect({ id: item.id, name: item.name, data: item.resolvedData });
    onClose();
  }, [onSelect, onClose]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Escape') onClose();
  }, [onClose]);

  if (!isOpen) return null;

  const inputCls = 'w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--color-primary)] transition';
  const selectCls = 'w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1.5 text-sm outline-none focus:border-[var(--color-primary)]';
  const labelCls = 'block text-xs font-medium text-[var(--color-text-muted)] mb-1 uppercase tracking-wide';
  const btnPrimary = 'px-4 py-2 rounded-md bg-[var(--color-primary)] text-white font-medium text-sm hover:brightness-110 transition disabled:opacity-50 disabled:cursor-not-allowed';
  const btnSecondary = 'px-4 py-2 rounded-md border border-[var(--color-border)] text-sm hover:bg-[var(--color-surface-alt)] transition';

  const content = (
    <div
      className={`flex flex-col ${inline ? 'h-full' : 'max-h-[85vh]'}`}
      onKeyDown={handleKeyDown}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--color-border)]">
        <h2 className="text-lg font-semibold">Select Feat</h2>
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
        <aside className="w-48 shrink-0 border-r border-[var(--color-border)] p-4 space-y-4 overflow-y-auto">
          {/* Search */}
          <div>
            <label className={labelCls}>Search</label>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Feat name..."
              className={inputCls}
              autoFocus
            />
          </div>

          {/* Source filter */}
          {knownSources.length > 1 && (
            <div>
              <label className={labelCls}>Source</label>
              <select
                value={sourceFilter ?? ''}
                onChange={(e) => {
                  setSourceFilter(e.target.value || undefined);
                  setPage(1);
                }}
                className={selectCls}
              >
                <option value="">All sources</option>
                {knownSources.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Reset */}
          {(search || sourceFilter) && (
            <button
              onClick={() => {
                setSearch('');
                setDebouncedSearch('');
                setSourceFilter(undefined);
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
              {isLoading ? 'Loading...' : `${total.toLocaleString()} feat${total !== 1 ? 's' : ''}`}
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
          <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
            {isLoading ? (
              <div className="flex items-center justify-center py-12 text-[var(--color-text-muted)]">
                Loading feats...
              </div>
            ) : items.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center gap-2">
                <span className="text-3xl opacity-20">⚔</span>
                <p className="text-sm text-[var(--color-text-muted)]">
                  No feats match your filters.
                </p>
              </div>
            ) : (
              items.map((item) => {
                const prereq = getPrerequisiteText(item.resolvedData);
                const isSelected = selectedId === item.id;

                return (
                  <button
                    key={item.id}
                    onClick={() => setSelectedId(item.id)}
                    onDoubleClick={() => handleQuickSelect(item)}
                    className={`w-full text-left rounded-lg border px-3 py-2.5 transition ${
                      isSelected
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/10'
                        : 'border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-primary)]/50 hover:bg-[var(--color-surface-alt)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-sm truncate">{item.name}</span>
                      <span className="shrink-0 rounded text-[10px] bg-[var(--color-surface-alt)] px-1.5 py-0.5 text-[var(--color-text-muted)]">
                        {item.source}
                      </span>
                    </div>
                    {prereq && (
                      <p className="mt-0.5 text-xs text-[var(--color-text-muted)] truncate">
                        Prerequisite: {prereq}
                      </p>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Detail panel */}
        {selectedId && (
          <aside className="w-80 shrink-0 border-l border-[var(--color-border)] overflow-y-auto bg-[var(--color-surface-alt)]/30">
            {detailLoading ? (
              <div className="flex items-center justify-center py-12 text-[var(--color-text-muted)]">
                Loading...
              </div>
            ) : detailFeat ? (
              <div className="p-4 space-y-4">
                {/* Title */}
                <div>
                  <h3 className="text-lg font-bold" style={{ fontFamily: "'Libre Baskerville', Georgia, serif" }}>
                    {detailFeat.name}
                  </h3>
                  <p className="text-xs text-[var(--color-text-muted)] mt-0.5 italic">
                    {detailFeat.source}
                  </p>
                </div>

                {/* Prerequisites */}
                {getPrerequisiteText(detailFeat.resolvedData) && (
                  <div className="rounded border border-amber-500/30 bg-amber-900/10 p-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-amber-400 mb-1">
                      Prerequisites
                    </p>
                    <p className="text-sm">
                      {getPrerequisiteText(detailFeat.resolvedData)}
                    </p>
                  </div>
                )}

                {/* Ability Score Increase */}
                {getAbilityIncreaseText(detailFeat.resolvedData) && (
                  <div className="rounded border border-blue-500/30 bg-blue-900/10 p-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-blue-400 mb-1">
                      Ability Score Increase
                    </p>
                    <p className="text-sm">
                      {getAbilityIncreaseText(detailFeat.resolvedData)}
                    </p>
                  </div>
                )}

                {/* Description */}
                <div className="space-y-2">
                  {getDescriptionText(detailFeat.resolvedData)
                    .split('\n\n')
                    .filter(Boolean)
                    .map((para, i) => (
                      <p key={i} className="text-sm leading-relaxed whitespace-pre-wrap">
                        {para}
                      </p>
                    ))}
                </div>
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
          disabled={!selectedId}
          className={btnPrimary}
        >
          Select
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
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      />
      <div className="relative w-full max-w-4xl bg-[var(--color-bg)] rounded-lg shadow-2xl border border-[var(--color-border)] overflow-hidden">
        {content}
      </div>
    </div>
  );
}
