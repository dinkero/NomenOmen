// ---------------------------------------------------------------------------
// ItemPicker — Self-contained modal component for selecting items
// ---------------------------------------------------------------------------
// Provides full modal overlay with search, rarity/type/attunement filters,
// pagination, detail view, and base items tab. Supports multi-select.
// ---------------------------------------------------------------------------

import { useState, useEffect, useRef, useCallback } from 'react';
import type { CampaignContentResolved, ContentBrowseQuery, ContentType } from '@nomenomen/shared';
import { useContentBrowse, useContentDetail } from '../../../hooks/useContentLibrary';
import { ItemStatBlock } from '../ItemStatBlock';

// ── Types ────────────────────────────────────────────────────────────────────

export interface ItemPickerProps {
  campaignId: string;
  isOpen: boolean;
  onClose: () => void;
  onSelect: (item: { id: string; name: string; data: Record<string, unknown> }) => void;
  includeBaseItems?: boolean;
  itemTypeFilter?: string;
  inline?: boolean;
  multiSelect?: boolean;
  onMultiSelect?: (items: Array<{ id: string; name: string; data: Record<string, unknown> }>) => void;
}

// ── Constants ────────────────────────────────────────────────────────────────

const LIMIT = 30;

const ITEM_RARITIES = [
  { value: 'common', label: 'Common' },
  { value: 'uncommon', label: 'Uncommon' },
  { value: 'rare', label: 'Rare' },
  { value: 'very rare', label: 'Very Rare' },
  { value: 'legendary', label: 'Legendary' },
  { value: 'artifact', label: 'Artifact' },
  { value: 'varies', label: 'Varies' },
] as const;

const ITEM_TYPES = [
  { value: 'A', label: 'Ammunition' },
  { value: 'G', label: 'Adventuring Gear' },
  { value: 'HA', label: 'Heavy Armor' },
  { value: 'LA', label: 'Light Armor' },
  { value: 'MA', label: 'Medium Armor' },
  { value: 'M', label: 'Melee Weapon' },
  { value: 'R', label: 'Ranged Weapon' },
  { value: 'S', label: 'Shield' },
  { value: 'P', label: 'Potion' },
  { value: 'RD', label: 'Rod' },
  { value: 'RG', label: 'Ring' },
  { value: 'SC', label: 'Scroll' },
  { value: 'WD', label: 'Wand' },
  { value: 'SCF', label: 'Spellcasting Focus' },
  { value: 'AT', label: "Artisan's Tools" },
  { value: 'INS', label: 'Instrument' },
  { value: 'GS', label: 'Gaming Set' },
  { value: 'T', label: 'Tools' },
  { value: '$', label: 'Treasure' },
  { value: 'OTH', label: 'Other' },
] as const;

const RARITY_COLORS: Record<string, { text: string; bg: string; border: string }> = {
  common:     { text: '#9ca3af', bg: 'rgba(156, 163, 175, 0.15)', border: 'rgba(156, 163, 175, 0.3)' },
  uncommon:   { text: '#4ade80', bg: 'rgba(74, 222, 128, 0.12)', border: 'rgba(74, 222, 128, 0.3)' },
  rare:       { text: '#60a5fa', bg: 'rgba(96, 165, 250, 0.12)', border: 'rgba(96, 165, 250, 0.3)' },
  'very rare': { text: '#c084fc', bg: 'rgba(192, 132, 252, 0.12)', border: 'rgba(192, 132, 252, 0.3)' },
  legendary:  { text: '#fbbf24', bg: 'rgba(251, 191, 36, 0.12)', border: 'rgba(251, 191, 36, 0.3)' },
  artifact:   { text: '#f87171', bg: 'rgba(248, 113, 113, 0.12)', border: 'rgba(248, 113, 113, 0.3)' },
};

const TYPE_MAP: Record<string, string> = {
  A: 'Ammunition', AF: 'Ammunition (Firearm)', AT: "Artisan's Tools",
  EXP: 'Explosive', G: 'Adventuring Gear', GS: 'Gaming Set',
  HA: 'Heavy Armor', INS: 'Instrument', LA: 'Light Armor',
  M: 'Melee Weapon', MA: 'Medium Armor', MNT: 'Mount/Vehicle',
  P: 'Potion', R: 'Ranged Weapon', RD: 'Rod', RG: 'Ring',
  S: 'Shield', SC: 'Scroll', SCF: 'Spellcasting Focus', T: 'Tools',
  TAH: 'Tack and Harness', TG: 'Trade Good', VEH: 'Vehicle (Land)',
  SHP: 'Vehicle (Water)', WD: 'Wand', '$': 'Treasure', OTH: 'Other',
};

const DEFAULT_RARITY_STYLE = { text: '#9ca3af', bg: 'rgba(156, 163, 175, 0.15)', border: 'rgba(156, 163, 175, 0.3)' };

// ── Helpers ──────────────────────────────────────────────────────────────────

function getRarityStyle(rarity: string) {
  return RARITY_COLORS[rarity.toLowerCase()] ?? DEFAULT_RARITY_STYLE;
}

function expandType(t: string): string {
  return TYPE_MAP[t] ?? t.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

// ── Component ────────────────────────────────────────────────────────────────

export function ItemPicker({
  campaignId,
  isOpen,
  onClose,
  onSelect,
  includeBaseItems = false,
  itemTypeFilter,
  inline = false,
  multiSelect = false,
  onMultiSelect,
}: ItemPickerProps) {
  // Tab: 'item' or 'base_item'
  const [activeTab, setActiveTab] = useState<ContentType>('item');

  // Search & filter state
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [rarityFilter, setRarityFilter] = useState<string | undefined>(undefined);
  const [typeFilter, setTypeFilter] = useState<string | undefined>(itemTypeFilter);
  const [attunementFilter, setAttunementFilter] = useState<boolean | undefined>(undefined);
  const [page, setPage] = useState(1);

  // Selection state
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [multiSelected, setMultiSelected] = useState<Map<string, { id: string; name: string; data: Record<string, unknown> }>>(new Map());

  // Refs
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Reset on open
  useEffect(() => {
    if (isOpen) {
      setActiveTab('item');
      setSearch('');
      setDebouncedSearch('');
      setRarityFilter(undefined);
      setTypeFilter(itemTypeFilter);
      setAttunementFilter(undefined);
      setPage(1);
      setSelectedId(null);
      setMultiSelected(new Map());
    }
  }, [isOpen, itemTypeFilter]);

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
    rarity: rarityFilter,
    itemType: typeFilter,
    requiresAttunement: attunementFilter,
  };

  const { data, isLoading } = useContentBrowse(campaignId, activeTab, query);
  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const hasMore = data?.hasMore ?? false;
  const totalPages = Math.ceil(total / LIMIT) || 1;

  // Detail query
  const { data: detailData, isLoading: detailLoading } = useContentDetail(
    campaignId,
    activeTab,
    selectedId ?? '',
  );
  const detailItem = selectedId && detailData?.content ? detailData.content : null;

  // Handlers
  const handleTabChange = (tab: ContentType) => {
    setActiveTab(tab);
    setPage(1);
    setSelectedId(null);
    setMultiSelected(new Map());
  };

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
    } else if (selectedId && detailItem) {
      onSelect({ id: detailItem.id, name: detailItem.name, data: detailItem.resolvedData });
      onClose();
    }
  }, [multiSelect, onMultiSelect, multiSelected, selectedId, detailItem, onSelect, onClose]);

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
        <div className="flex items-center gap-4">
          <h2 className="text-lg font-semibold">Select Item</h2>
          {includeBaseItems && (
            <div className="flex gap-1">
              <button
                onClick={() => handleTabChange('item')}
                className={`px-3 py-1 rounded-md text-xs font-medium transition ${
                  activeTab === 'item'
                    ? 'bg-[var(--color-primary)] text-white'
                    : 'text-[var(--color-text-muted)] hover:bg-[var(--color-surface-alt)]'
                }`}
              >
                Magic Items
              </button>
              <button
                onClick={() => handleTabChange('base_item')}
                className={`px-3 py-1 rounded-md text-xs font-medium transition ${
                  activeTab === 'base_item'
                    ? 'bg-[var(--color-primary)] text-white'
                    : 'text-[var(--color-text-muted)] hover:bg-[var(--color-surface-alt)]'
                }`}
              >
                Base Items
              </button>
            </div>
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
              placeholder="Item name..."
              className={inputCls}
              autoFocus
            />
          </div>

          {/* Rarity filter */}
          <div>
            <label className={labelCls}>Rarity</label>
            <select
              value={rarityFilter ?? ''}
              onChange={(e) => {
                setRarityFilter(e.target.value || undefined);
                setPage(1);
              }}
              className={selectCls}
            >
              <option value="">All rarities</option>
              {ITEM_RARITIES.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>

          {/* Item type filter */}
          <div>
            <label className={labelCls}>Item Type</label>
            <select
              value={typeFilter ?? ''}
              onChange={(e) => {
                setTypeFilter(e.target.value || undefined);
                setPage(1);
              }}
              className={selectCls}
            >
              <option value="">All types</option>
              {ITEM_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          {/* Attunement checkbox */}
          <div className="space-y-2">
            <label className={labelCls}>Filters</label>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={attunementFilter === true}
                onChange={(e) => {
                  setAttunementFilter(e.target.checked ? true : undefined);
                  setPage(1);
                }}
                className="rounded"
              />
              Requires attunement
            </label>
          </div>

          {/* Reset */}
          {(search || rarityFilter || typeFilter || attunementFilter) && (
            <button
              onClick={() => {
                setSearch('');
                setDebouncedSearch('');
                setRarityFilter(undefined);
                setTypeFilter(itemTypeFilter);
                setAttunementFilter(undefined);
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
              {isLoading ? 'Loading...' : `${total.toLocaleString()} item${total !== 1 ? 's' : ''}`}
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
          <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
            {isLoading ? (
              <div className="flex items-center justify-center py-12 text-[var(--color-text-muted)]">
                Loading items...
              </div>
            ) : items.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center gap-2">
                <span className="text-3xl opacity-20">◆</span>
                <p className="text-sm text-[var(--color-text-muted)]">
                  No items match your filters.
                </p>
              </div>
            ) : (
              items.map((item) => {
                const d = item.resolvedData;
                const rarity = String(d.rarity ?? 'none').toLowerCase();
                const rarityStyle = getRarityStyle(rarity);
                const typeAbbr = String(d.type ?? '');
                const typeName = typeAbbr ? expandType(typeAbbr) : '';
                const attunement = Boolean(d.requiresAttunement);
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
                      {rarity !== 'none' && (
                        <span
                          className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider"
                          style={{
                            color: rarityStyle.text,
                            background: rarityStyle.bg,
                            border: `1px solid ${rarityStyle.border}`,
                          }}
                        >
                          {rarity}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-xs text-[var(--color-text-muted)]">
                      {typeName && <span>{typeName}</span>}
                      {attunement && (
                        <span className="px-1 py-0.5 rounded bg-purple-900/30 text-purple-300 text-[10px]">
                          Attunement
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
            ) : detailItem ? (
              <div className="p-4">
                <ItemStatBlock data={detailItem.resolvedData} name={detailItem.name} />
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
