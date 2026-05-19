// ---------------------------------------------------------------------------
// OptionalFeaturePicker — Self-contained modal for selecting optional features
// ---------------------------------------------------------------------------
// Handles class-specific optional features such as Eldritch Invocations,
// Battle Master Maneuvers, Metamagic options, Fighting Styles, etc.
// The featureType filter is the primary filter for narrowing results.
// Supports multi-select for features that allow multiple choices.
// ---------------------------------------------------------------------------

import { useState, useEffect, useRef, useCallback } from 'react';
import type { CampaignContentResolved, ContentBrowseQuery } from '@nomenomen/shared';
import { useContentBrowse, useContentDetail } from '../../../hooks/useContentLibrary';

// ── Types ────────────────────────────────────────────────────────────────────

export interface OptionalFeaturePickerProps {
  campaignId: string;
  isOpen: boolean;
  onClose: () => void;
  onSelect: (feature: { id: string; name: string; data: Record<string, unknown> }) => void;
  featureTypeFilter?: string;
  inline?: boolean;
  multiSelect?: boolean;
  onMultiSelect?: (features: Array<{ id: string; name: string; data: Record<string, unknown> }>) => void;
}

// ── Constants ────────────────────────────────────────────────────────────────

const LIMIT = 30;

/** Well-known optional feature type codes and their display labels */
const FEATURE_TYPE_LABELS: Record<string, string> = {
  'EI': 'Eldritch Invocations',
  'MV:B': 'Battle Master Maneuvers',
  'MM': 'Metamagic',
  'FS:F': 'Fighting Style (Fighter)',
  'FS:P': 'Fighting Style (Paladin)',
  'FS:R': 'Fighting Style (Ranger)',
  'FS': 'Fighting Style',
  'AS:V1-UA': 'Arcane Shot',
  'PB': 'Pact Boon',
  'AI': 'Artificer Infusion',
  'OR': 'Onomancy Resonant',
  'RN': 'Rune Knight Rune',
  'AF': 'Alchemist Formula',
  'TC': 'Elemental Discipline',
  'ED': 'Elemental Discipline',
};

const FEATURE_TYPE_COLORS: Record<string, string> = {
  'EI': '#a78bfa',    // purple (warlock)
  'MV:B': '#f97316',  // orange (fighter)
  'MM': '#f43f5e',    // rose (sorcerer)
  'FS': '#60a5fa',    // blue (general)
  'FS:F': '#60a5fa',
  'FS:P': '#60a5fa',
  'FS:R': '#60a5fa',
  'PB': '#a78bfa',    // purple (warlock)
  'AI': '#38bdf8',    // sky (artificer)
  'TC': '#22d3ee',    // cyan (monk)
  'ED': '#22d3ee',
  'RN': '#fb923c',    // orange (rune knight)
};

const DEFAULT_FEATURE_COLOR = '#9ca3af';

// ── Helpers ──────────────────────────────────────────────────────────────────

function getFeatureTypeLabel(code: string): string {
  return FEATURE_TYPE_LABELS[code] ?? code;
}

function getFeatureTypeColor(code: string): string {
  // Try exact match first, then prefix match
  const exact = FEATURE_TYPE_COLORS[code];
  if (exact) return exact;
  const prefix = code.split(':')[0];
  if (prefix) {
    const prefixColor = FEATURE_TYPE_COLORS[prefix];
    if (prefixColor) return prefixColor;
  }
  return DEFAULT_FEATURE_COLOR;
}

function getFeatureTypes(data: Record<string, unknown>): string[] {
  if (Array.isArray(data.featureType)) {
    return data.featureType.filter((ft): ft is string => typeof ft === 'string');
  }
  if (typeof data.featureType === 'string') {
    return [data.featureType];
  }
  return [];
}

function getPrerequisiteText(data: Record<string, unknown>): string | null {
  if (typeof data.prerequisite === 'string') return data.prerequisite;
  if (Array.isArray(data.prerequisite)) {
    return data.prerequisite
      .map((p) => {
        if (typeof p === 'string') return p;
        if (typeof p === 'object' && p !== null) {
          const parts: string[] = [];
          const prereq = p as Record<string, unknown>;
          if (prereq.level) {
            if (typeof prereq.level === 'object' && prereq.level !== null) {
              const lvl = prereq.level as Record<string, unknown>;
              parts.push(`${lvl.class ?? ''} level ${lvl.level ?? ''}`.trim());
            } else {
              parts.push(`Level ${prereq.level}`);
            }
          }
          if (prereq.pact) parts.push(`Pact of the ${prereq.pact}`);
          if (prereq.patron) parts.push(`${prereq.patron} patron`);
          if (prereq.spell) {
            const spells = Array.isArray(prereq.spell) ? prereq.spell : [prereq.spell];
            parts.push(spells.map((s) => (typeof s === 'object' && s !== null ? (s as Record<string, unknown>).name ?? '' : String(s))).join(', '));
          }
          if (prereq.feature) {
            const features = Array.isArray(prereq.feature) ? prereq.feature : [prereq.feature];
            parts.push(features.map(String).join(', '));
          }
          return parts.join(', ') || null;
        }
        return String(p);
      })
      .filter(Boolean)
      .join('; ');
  }
  return null;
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
          if (e.name && e.entries) {
            const subEntries = Array.isArray(e.entries)
              ? (e.entries as unknown[]).map((sub) => (typeof sub === 'string' ? sub : '')).join(' ')
              : String(e.entries);
            return `${e.name}. ${subEntries}`;
          }
          if (Array.isArray(e.entries)) {
            return (e.entries as unknown[]).map((sub) => (typeof sub === 'string' ? sub : '')).join(' ');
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

export function OptionalFeaturePicker({
  campaignId,
  isOpen,
  onClose,
  onSelect,
  featureTypeFilter,
  inline = false,
  multiSelect = false,
  onMultiSelect,
}: OptionalFeaturePickerProps) {
  // Search & filter state
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [activeFeatureType, setActiveFeatureType] = useState<string | undefined>(featureTypeFilter);
  const [page, setPage] = useState(1);

  // Selection state
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [multiSelected, setMultiSelected] = useState<Map<string, { id: string; name: string; data: Record<string, unknown> }>>(new Map());

  // Track known feature types from results
  const [knownFeatureTypes, setKnownFeatureTypes] = useState<string[]>([]);

  // Refs
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Reset on open
  useEffect(() => {
    if (isOpen) {
      setSearch('');
      setDebouncedSearch('');
      setActiveFeatureType(featureTypeFilter);
      setPage(1);
      setSelectedId(null);
      setMultiSelected(new Map());
    }
  }, [isOpen, featureTypeFilter]);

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
  };

  const { data, isLoading } = useContentBrowse(campaignId, 'optional_feature', query);
  const allItems = data?.items ?? [];
  const total = data?.total ?? 0;
  const hasMore = data?.hasMore ?? false;

  // Collect known feature types from results
  useEffect(() => {
    if (allItems.length > 0) {
      setKnownFeatureTypes((prev) => {
        const combined = new Set(prev);
        for (const item of allItems) {
          const types = getFeatureTypes(item.resolvedData);
          for (const t of types) combined.add(t);
        }
        return Array.from(combined).sort();
      });
    }
  }, [allItems]);

  // Client-side filter by feature type (since server may not support this filter)
  const filteredItems = activeFeatureType
    ? allItems.filter((item) => {
        const types = getFeatureTypes(item.resolvedData);
        return types.includes(activeFeatureType);
      })
    : allItems;

  const filteredTotal = activeFeatureType ? filteredItems.length : total;
  const totalPages = Math.ceil(
    (activeFeatureType ? filteredItems.length : total) / LIMIT,
  ) || 1;

  // Detail query
  const { data: detailData, isLoading: detailLoading } = useContentDetail(
    campaignId,
    'optional_feature',
    selectedId ?? '',
  );
  const detailFeature = selectedId && detailData?.content ? detailData.content : null;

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
    } else if (selectedId && detailFeature) {
      onSelect({ id: detailFeature.id, name: detailFeature.name, data: detailFeature.resolvedData });
      onClose();
    }
  }, [multiSelect, onMultiSelect, multiSelected, selectedId, detailFeature, onSelect, onClose]);

  const handleQuickSelect = useCallback((item: CampaignContentResolved) => {
    if (!multiSelect) {
      onSelect({ id: item.id, name: item.name, data: item.resolvedData });
      onClose();
    }
  }, [multiSelect, onSelect, onClose]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Escape') onClose();
  }, [onClose]);

  if (!isOpen) return null;

  const inputCls = 'w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--color-primary)] transition';
  const labelCls = 'block text-xs font-medium text-[var(--color-text-muted)] mb-1 uppercase tracking-wide';
  const btnPrimary = 'px-4 py-2 rounded-md bg-[var(--color-primary)] text-white font-medium text-sm hover:brightness-110 transition disabled:opacity-50 disabled:cursor-not-allowed';
  const btnSecondary = 'px-4 py-2 rounded-md border border-[var(--color-border)] text-sm hover:bg-[var(--color-surface-alt)] transition';

  // Determine which feature types to show in sidebar
  const sidebarTypes = featureTypeFilter
    ? [featureTypeFilter]
    : knownFeatureTypes;

  const content = (
    <div
      className={`flex flex-col ${inline ? 'h-full' : 'max-h-[85vh]'}`}
      onKeyDown={handleKeyDown}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--color-border)]">
        <div>
          <h2 className="text-lg font-semibold">Select Optional Feature</h2>
          {activeFeatureType && (
            <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
              {getFeatureTypeLabel(activeFeatureType)}
            </p>
          )}
        </div>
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
              placeholder="Feature name..."
              className={inputCls}
              autoFocus
            />
          </div>

          {/* Feature type filter */}
          {sidebarTypes.length > 0 && !featureTypeFilter && (
            <div>
              <label className={labelCls}>Feature Type</label>
              <div className="space-y-1 max-h-48 overflow-y-auto">
                <button
                  onClick={() => {
                    setActiveFeatureType(undefined);
                    setPage(1);
                  }}
                  className={`w-full text-left rounded px-2 py-1.5 text-xs transition ${
                    !activeFeatureType
                      ? 'bg-[var(--color-primary)]/15 text-[var(--color-primary)]'
                      : 'hover:bg-[var(--color-surface-alt)] text-[var(--color-text-muted)]'
                  }`}
                >
                  All Types
                </button>
                {sidebarTypes.map((ft) => (
                  <button
                    key={ft}
                    onClick={() => {
                      setActiveFeatureType(ft);
                      setPage(1);
                    }}
                    className={`w-full text-left rounded px-2 py-1.5 text-xs transition flex items-center gap-2 ${
                      activeFeatureType === ft
                        ? 'bg-[var(--color-primary)]/15 text-[var(--color-primary)]'
                        : 'hover:bg-[var(--color-surface-alt)] text-[var(--color-text-muted)]'
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ background: getFeatureTypeColor(ft) }}
                    />
                    <span className="truncate">{getFeatureTypeLabel(ft)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Reset */}
          {(search || (activeFeatureType && activeFeatureType !== featureTypeFilter)) && (
            <button
              onClick={() => {
                setSearch('');
                setDebouncedSearch('');
                setActiveFeatureType(featureTypeFilter);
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
              {isLoading ? 'Loading...' : `${filteredTotal.toLocaleString()} feature${filteredTotal !== 1 ? 's' : ''}`}
              {multiSelect && multiSelected.size > 0 && (
                <span className="ml-2 text-[var(--color-primary)]">
                  ({multiSelected.size} selected)
                </span>
              )}
            </p>
            {totalPages > 1 && !activeFeatureType && (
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
                Loading features...
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center gap-2">
                <span className="text-3xl opacity-20">◈</span>
                <p className="text-sm text-[var(--color-text-muted)]">
                  No optional features match your filters.
                </p>
              </div>
            ) : (
              filteredItems.map((item) => {
                const featureTypes = getFeatureTypes(item.resolvedData);
                const prereq = getPrerequisiteText(item.resolvedData);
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
                        <span className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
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
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                      {featureTypes.map((ft) => (
                        <span
                          key={ft}
                          className="inline-block rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider"
                          style={{
                            color: getFeatureTypeColor(ft),
                            background: `${getFeatureTypeColor(ft)}18`,
                            border: `1px solid ${getFeatureTypeColor(ft)}30`,
                          }}
                        >
                          {ft}
                        </span>
                      ))}
                      {prereq && (
                        <span className="text-[10px] text-[var(--color-text-muted)] ml-1 truncate">
                          Prereq: {prereq}
                        </span>
                      )}
                      <span className="ml-auto text-[10px] opacity-50 shrink-0">{item.source}</span>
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
            ) : detailFeature ? (
              <div className="p-4 space-y-4">
                {/* Title */}
                <div>
                  <h3 className="text-lg font-bold" style={{ fontFamily: "'Libre Baskerville', Georgia, serif" }}>
                    {detailFeature.name}
                  </h3>
                  <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                    {getFeatureTypes(detailFeature.resolvedData).map((ft) => (
                      <span
                        key={ft}
                        className="inline-block rounded px-2 py-0.5 text-xs font-semibold"
                        style={{
                          color: getFeatureTypeColor(ft),
                          background: `${getFeatureTypeColor(ft)}18`,
                          border: `1px solid ${getFeatureTypeColor(ft)}30`,
                        }}
                      >
                        {getFeatureTypeLabel(ft)}
                      </span>
                    ))}
                  </div>
                  <p className="text-xs text-[var(--color-text-muted)] mt-1 italic">
                    {detailFeature.source}
                  </p>
                </div>

                {/* Prerequisites */}
                {getPrerequisiteText(detailFeature.resolvedData) && (
                  <div className="rounded border border-amber-500/30 bg-amber-900/10 p-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-amber-400 mb-1">
                      Prerequisites
                    </p>
                    <p className="text-sm">
                      {getPrerequisiteText(detailFeature.resolvedData)}
                    </p>
                  </div>
                )}

                {/* Description */}
                <div className="space-y-2">
                  {getDescriptionText(detailFeature.resolvedData)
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
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      />
      <div className="relative w-full max-w-5xl bg-[var(--color-bg)] rounded-lg shadow-2xl border border-[var(--color-border)] overflow-hidden">
        {content}
      </div>
    </div>
  );
}
