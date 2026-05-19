// ---------------------------------------------------------------------------
// ContentPickerBase — shared picker infrastructure for all content pickers
// ---------------------------------------------------------------------------

import { useCallback, useEffect, useRef, useState } from 'react';
import { useContentBrowse, useContentDetail, useImportedSources } from '../../../hooks/useContentLibrary';
import type { ContentType, CampaignContentResolved, ContentBrowseQuery } from '@nomenomen/shared';

// ── Types ──────────────────────────────────────────────────────────────────

export interface PickerSelection {
  id: string;
  name: string;
  data: Record<string, unknown>;
}

export interface ContentPickerBaseProps {
  campaignId: string;
  contentType: ContentType;
  title: string;
  isOpen: boolean;
  onClose: () => void;
  onSelect: (item: PickerSelection) => void;
  inline?: boolean;
  filters?: Record<string, string | number | boolean | undefined>;
  filterControls?: React.ReactNode;
  renderItem?: (item: CampaignContentResolved, isSelected: boolean) => React.ReactNode;
  renderDetail?: (data: Record<string, unknown>) => React.ReactNode;
  initialSearch?: string;
  multiSelect?: boolean;
}

// ── Source filter hook (shared across pickers) ──────────────────────────────

export function useSourceFilter(campaignId: string) {
  const { data } = useImportedSources(campaignId);
  const sources = data?.sources ?? [];
  return sources;
}

// ── Constants ──────────────────────────────────────────────────────────────

const LIMIT = 20;

// ── Component ──────────────────────────────────────────────────────────────

export function ContentPickerBase({
  campaignId,
  contentType,
  title,
  isOpen,
  onClose,
  onSelect,
  inline = false,
  filters = {},
  filterControls,
  renderItem,
  renderDetail,
  initialSearch = '',
  multiSelect = false,
}: ContentPickerBaseProps) {
  const [search, setSearch] = useState(initialSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(initialSearch);
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [selectedItems, setSelectedItems] = useState<Map<string, PickerSelection>>(new Map());
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // Reset state when picker opens
  useEffect(() => {
    if (isOpen) {
      setSearch(initialSearch);
      setDebouncedSearch(initialSearch);
      setPage(1);
      setSelectedId(null);
      setDetailId(null);
      setSelectedItems(new Map());
    }
  }, [isOpen, initialSearch]);

  // Debounced search
  const handleSearchChange = useCallback((value: string) => {
    setSearch(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setDebouncedSearch(value);
      setPage(1);
    }, 300);
  }, []);

  // Build query
  const query: ContentBrowseQuery = {
    search: debouncedSearch || undefined,
    page,
    limit: LIMIT,
    ...filters,
  };

  const browseQuery = useContentBrowse(campaignId, contentType, query);
  const detailQuery = useContentDetail(
    campaignId,
    contentType,
    detailId ?? '',
  );

  const items = browseQuery.data?.items ?? [];
  const total = browseQuery.data?.total ?? 0;
  const hasMore = browseQuery.data?.hasMore ?? false;
  const totalPages = Math.ceil(total / LIMIT);

  // Handle item click
  const handleItemClick = (item: CampaignContentResolved) => {
    if (multiSelect) {
      setSelectedItems((prev) => {
        const next = new Map(prev);
        if (next.has(item.id)) {
          next.delete(item.id);
        } else {
          next.set(item.id, { id: item.id, name: item.name, data: item.resolvedData });
        }
        return next;
      });
    } else {
      setSelectedId(selectedId === item.id ? null : item.id);
    }
    setDetailId(item.id);
  };

  // Handle confirm selection
  const handleConfirm = () => {
    if (multiSelect) {
      // Multi-select: call onSelect for each selected item
      for (const item of selectedItems.values()) {
        onSelect(item);
      }
    } else if (selectedId) {
      const item = items.find((i) => i.id === selectedId);
      if (item) {
        onSelect({ id: item.id, name: item.name, data: item.resolvedData });
      }
    }
    onClose();
  };

  // Close on Escape
  useEffect(() => {
    if (!isOpen || inline) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, inline, onClose]);

  if (!isOpen) return null;

  const isSelected = (id: string) =>
    multiSelect ? selectedItems.has(id) : selectedId === id;

  const hasSelection = multiSelect ? selectedItems.size > 0 : selectedId !== null;

  // ── Render ────────────────────────────────────────────────────────────────

  const content = (
    <div className={`flex flex-col ${inline ? 'h-full' : 'h-[85vh] max-h-[700px]'}`}>
      {/* Header */}
      <div className="shrink-0 flex items-center justify-between border-b border-[var(--color-border)] px-5 py-3.5">
        <h2 className="text-base font-semibold tracking-wide">{title}</h2>
        {!inline && (
          <button
            onClick={onClose}
            className="rounded p-1 text-[var(--color-text-muted)] hover:bg-[var(--color-surface-alt)] hover:text-[var(--color-text)] transition"
            aria-label="Close"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        )}
      </div>

      {/* Body */}
      <div className="flex flex-1 min-h-0">
        {/* Left panel: search + filters + list */}
        <div className={`flex flex-col ${detailId ? 'w-1/2 border-r border-[var(--color-border)]' : 'w-full'}`}>
          {/* Search bar */}
          <div className="shrink-0 px-4 pt-3 pb-2 space-y-2">
            <div className="relative">
              <svg
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
                width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
              >
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input
                type="text"
                value={search}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="Search…"
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] pl-8 pr-3 py-1.5 text-sm outline-none focus:border-[var(--color-primary)] placeholder:text-[var(--color-text-muted)]"
                autoFocus
              />
            </div>

            {/* Filter controls (rendered by each picker) */}
            {filterControls && (
              <div className="flex flex-wrap gap-2">
                {filterControls}
              </div>
            )}
          </div>

          {/* Results header */}
          <div className="shrink-0 flex items-center justify-between px-4 pb-1.5">
            <span className="text-xs text-[var(--color-text-muted)]">
              {browseQuery.isLoading
                ? 'Loading…'
                : `${total.toLocaleString()} result${total !== 1 ? 's' : ''}`}
            </span>
            {totalPages > 1 && (
              <div className="flex items-center gap-1.5 text-xs">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="px-1.5 py-0.5 rounded border border-[var(--color-border)] hover:bg-[var(--color-surface-alt)] disabled:opacity-40 transition"
                >
                  ‹
                </button>
                <span className="text-[var(--color-text-muted)]">{page}/{totalPages}</span>
                <button
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page >= totalPages}
                  className="px-1.5 py-0.5 rounded border border-[var(--color-border)] hover:bg-[var(--color-surface-alt)] disabled:opacity-40 transition"
                >
                  ›
                </button>
              </div>
            )}
          </div>

          {/* Item list */}
          <div ref={listRef} className="flex-1 overflow-y-auto px-3 pb-2 space-y-1">
            {browseQuery.isLoading ? (
              <div className="flex items-center justify-center py-10 text-sm text-[var(--color-text-muted)]">
                <span className="inline-block w-4 h-4 mr-2 rounded-full border-2 border-current border-t-transparent animate-spin" />
                Loading…
              </div>
            ) : browseQuery.isError ? (
              <div className="flex flex-col items-center justify-center py-10 text-center text-sm text-red-400">
                <span className="text-lg mb-1 opacity-50">!</span>
                Failed to load content. Try again.
              </div>
            ) : items.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-center gap-1.5">
                <span className="text-xl opacity-20">&#9826;</span>
                <p className="text-sm text-[var(--color-text-muted)]">
                  {debouncedSearch ? 'No matches found.' : 'No content available.'}
                </p>
              </div>
            ) : (
              items.map((item) => (
                <button
                  key={item.id}
                  onClick={() => handleItemClick(item)}
                  className={`w-full text-left rounded-lg border px-3 py-2 transition text-sm ${
                    isSelected(item.id)
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/10'
                      : 'border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-primary)]/50 hover:bg-[var(--color-surface-alt)]'
                  }`}
                >
                  {renderItem ? (
                    renderItem(item, isSelected(item.id))
                  ) : (
                    <DefaultListItem item={item} />
                  )}
                </button>
              ))
            )}
          </div>
        </div>

        {/* Right panel: detail */}
        {detailId && (
          <div className="w-1/2 flex flex-col overflow-y-auto">
            <div className="shrink-0 flex items-center justify-between px-4 py-2 border-b border-[var(--color-border)]">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                Details
              </span>
              <button
                onClick={() => setDetailId(null)}
                className="rounded p-0.5 text-[var(--color-text-muted)] hover:text-[var(--color-text)] transition"
                aria-label="Close details"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-3">
              {detailQuery.isLoading ? (
                <div className="flex items-center justify-center py-10 text-sm text-[var(--color-text-muted)]">
                  <span className="inline-block w-4 h-4 mr-2 rounded-full border-2 border-current border-t-transparent animate-spin" />
                  Loading details…
                </div>
              ) : detailQuery.isError ? (
                <p className="text-sm text-red-400">Failed to load details.</p>
              ) : detailQuery.data ? (
                renderDetail ? (
                  renderDetail(detailQuery.data.content.resolvedData)
                ) : (
                  <DefaultDetail data={detailQuery.data.content.resolvedData} name={detailQuery.data.content.name} />
                )
              ) : null}
            </div>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="shrink-0 flex items-center justify-end gap-2 border-t border-[var(--color-border)] px-5 py-3">
        <button
          onClick={onClose}
          className="rounded-md border border-[var(--color-border)] px-4 py-1.5 text-sm hover:bg-[var(--color-surface-alt)] transition"
        >
          Cancel
        </button>
        <button
          onClick={handleConfirm}
          disabled={!hasSelection}
          className="rounded-md bg-[var(--color-primary)] px-4 py-1.5 text-sm font-medium text-white transition hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {multiSelect && selectedItems.size > 0
            ? `Select (${selectedItems.size})`
            : 'Select'}
        </button>
      </div>
    </div>
  );

  // Inline mode: just render the content in a container
  if (inline) {
    return (
      <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] overflow-hidden">
        {content}
      </div>
    );
  }

  // Modal mode: fixed overlay
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />

      {/* Modal */}
      <div className="relative w-full max-w-4xl rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {content}
      </div>
    </div>
  );
}

// ── Default renderers ──────────────────────────────────────────────────────

function DefaultListItem({ item }: { item: CampaignContentResolved }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="font-medium truncate">{item.name}</span>
      <span className="shrink-0 rounded bg-[var(--color-surface-alt)] px-1.5 py-0.5 text-[10px] text-[var(--color-text-muted)]">
        {item.source}
      </span>
    </div>
  );
}

function DefaultDetail({ data, name }: { data: Record<string, unknown>; name: string }) {
  return (
    <div className="space-y-2">
      <h3 className="text-base font-semibold">{name}</h3>
      <pre className="text-xs text-[var(--color-text-muted)] whitespace-pre-wrap break-words">
        {JSON.stringify(data, null, 2)}
      </pre>
    </div>
  );
}

// ── Shared UI helpers for picker filter controls ────────────────────────────

export function PickerSelect({
  label,
  value,
  onChange,
  options,
  placeholder = 'All',
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  placeholder?: string;
}) {
  return (
    <div className="flex items-center gap-1.5">
      <label className="text-xs text-[var(--color-text-muted)] whitespace-nowrap">{label}:</label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="rounded border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1 text-xs outline-none focus:border-[var(--color-primary)]"
      >
        <option value="">{placeholder}</option>
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}
