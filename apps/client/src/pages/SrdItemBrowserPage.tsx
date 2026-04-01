// ---------------------------------------------------------------------------
// SrdItemBrowserPage — browse and search SRD items — Milestone 2
// ---------------------------------------------------------------------------

import { useState } from 'react';
import { Link } from 'react-router';
import type { SrdItem } from '../types';
import { useSrdItems } from '../hooks/useSrd';

const ITEM_TYPES = [
  'weapon',
  'armor',
  'adventuring_gear',
  'tool',
  'mount_vehicle',
  'magic_item',
  'wondrous_item',
  'potion',
  'ring',
  'rod',
  'scroll',
  'staff',
  'wand',
];

const RARITIES = [
  'common',
  'uncommon',
  'rare',
  'very rare',
  'legendary',
  'artifact',
];

const RARITY_COLORS: Record<string, string> = {
  common: 'text-gray-400',
  uncommon: 'text-green-400',
  rare: 'text-blue-400',
  'very rare': 'text-purple-400',
  legendary: 'text-orange-400',
  artifact: 'text-red-400',
};

export function SrdItemBrowserPage() {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [rarityFilter, setRarityFilter] = useState('');
  const [page, setPage] = useState(1);
  const [selectedItem, setSelectedItem] = useState<SrdItem | null>(null);

  const limit = 20;

  const query = useSrdItems({
    search: search || undefined,
    type: typeFilter || undefined,
    rarity: rarityFilter || undefined,
    page,
    limit,
  });

  const items = query.data?.items ?? [];
  const total = query.data?.total ?? 0;
  const totalPages = Math.ceil(total / limit);

  const resetFilters = () => {
    setSearch('');
    setTypeFilter('');
    setRarityFilter('');
    setPage(1);
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Item Browser</h1>
          <p className="text-sm text-[var(--color-text-muted)]">
            Browse D&amp;D 5e SRD items
          </p>
        </div>
        <Link
          to="/"
          className="text-sm text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
        >
          ← Dashboard
        </Link>
      </div>

      <div className="flex gap-4">
        {/* Filters sidebar */}
        <aside className="w-52 shrink-0 space-y-3">
          <div>
            <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1 uppercase tracking-wide">
              Search
            </label>
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Item name…"
              className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--color-primary)]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1 uppercase tracking-wide">
              Type
            </label>
            <select
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1.5 text-sm outline-none focus:border-[var(--color-primary)]"
            >
              <option value="">All types</option>
              {ITEM_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1 uppercase tracking-wide">
              Rarity
            </label>
            <select
              value={rarityFilter}
              onChange={(e) => {
                setRarityFilter(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1.5 text-sm outline-none focus:border-[var(--color-primary)]"
            >
              <option value="">All rarities</option>
              {RARITIES.map((r) => (
                <option key={r} value={r} className="capitalize">
                  {r}
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={resetFilters}
            className="w-full rounded-md border border-[var(--color-border)] px-3 py-1.5 text-xs hover:bg-[var(--color-surface-alt)] transition"
          >
            Reset Filters
          </button>
        </aside>

        {/* Main content */}
        <div className="flex-1 min-w-0 space-y-3">
          {/* Results header */}
          <div className="flex items-center justify-between">
            <p className="text-sm text-[var(--color-text-muted)]">
              {query.isLoading
                ? 'Loading…'
                : `${total} item${total !== 1 ? 's' : ''} found`}
            </p>
            {totalPages > 1 && (
              <div className="flex items-center gap-2 text-sm">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="px-2 py-1 rounded border border-[var(--color-border)] hover:bg-[var(--color-surface-alt)] disabled:opacity-50"
                >
                  ‹
                </button>
                <span>
                  {page} / {totalPages}
                </span>
                <button
                  onClick={() =>
                    setPage((p) => Math.min(totalPages, p + 1))
                  }
                  disabled={page >= totalPages}
                  className="px-2 py-1 rounded border border-[var(--color-border)] hover:bg-[var(--color-surface-alt)] disabled:opacity-50"
                >
                  ›
                </button>
              </div>
            )}
          </div>

          {/* Item grid */}
          {query.isLoading ? (
            <div className="flex items-center justify-center py-12">
              <div className="text-[var(--color-text-muted)]">Loading items…</div>
            </div>
          ) : items.length === 0 ? (
            <div className="flex items-center justify-center py-12">
              <div className="text-[var(--color-text-muted)]">
                No items match your filters.
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((item) => (
                <ItemCard
                  key={item.id}
                  item={item}
                  selected={selectedItem?.id === item.id}
                  onClick={() =>
                    setSelectedItem(
                      selectedItem?.id === item.id ? null : item,
                    )
                  }
                />
              ))}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex justify-center gap-1 pt-2">
              <button
                onClick={() => setPage(1)}
                disabled={page === 1}
                className="px-2 py-1 rounded border border-[var(--color-border)] text-xs hover:bg-[var(--color-surface-alt)] disabled:opacity-50"
              >
                «
              </button>
              {Array.from({ length: Math.min(7, totalPages) }, (_, i) => {
                const p =
                  Math.max(1, Math.min(totalPages - 6, page - 3)) + i;
                return (
                  <button
                    key={p}
                    onClick={() => setPage(p)}
                    className={`w-8 h-8 rounded text-xs ${
                      p === page
                        ? 'bg-[var(--color-primary)] text-white'
                        : 'border border-[var(--color-border)] hover:bg-[var(--color-surface-alt)]'
                    }`}
                  >
                    {p}
                  </button>
                );
              })}
              <button
                onClick={() => setPage(totalPages)}
                disabled={page === totalPages}
                className="px-2 py-1 rounded border border-[var(--color-border)] text-xs hover:bg-[var(--color-surface-alt)] disabled:opacity-50"
              >
                »
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Item detail modal */}
      {selectedItem && (
        <ItemDetailModal
          item={selectedItem}
          onClose={() => setSelectedItem(null)}
        />
      )}
    </div>
  );
}

// ── Item card ─────────────────────────────────────────────────────────────────

function ItemCard({
  item,
  selected,
  onClick,
}: {
  item: SrdItem;
  selected: boolean;
  onClick: () => void;
}) {
  const rarityColor =
    RARITY_COLORS[item.rarity.toLowerCase()] ?? 'text-[var(--color-text-muted)]';

  return (
    <button
      onClick={onClick}
      className={`text-left rounded-lg border p-3 transition w-full ${
        selected
          ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/10'
          : 'border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-primary)]/50 hover:bg-[var(--color-surface-alt)]'
      }`}
    >
      <div className="flex items-start justify-between gap-1">
        <span className="font-medium text-sm">{item.name}</span>
        {item.isMagic && (
          <span className="shrink-0 rounded text-[10px] bg-purple-900/30 text-purple-300 px-1">
            Magic
          </span>
        )}
      </div>
      <div className="mt-1 flex items-center gap-1.5 flex-wrap">
        <span className="text-[10px] text-[var(--color-text-muted)] capitalize">
          {item.type.replace(/_/g, ' ')}
        </span>
        <span className={`text-[10px] capitalize ${rarityColor}`}>
          · {item.rarity}
        </span>
        {item.requiresAttunement && (
          <span className="text-[10px] text-yellow-400">· Attunement</span>
        )}
      </div>
      {item.damage && (
        <div className="mt-1 text-xs text-[var(--color-text-muted)]">
          {item.damage}
          {item.damageType ? ` ${item.damageType}` : ''}
        </div>
      )}
    </button>
  );
}

// ── Item detail modal ─────────────────────────────────────────────────────────

function ItemDetailModal({
  item,
  onClose,
}: {
  item: SrdItem;
  onClose: () => void;
}) {
  const rarityColor =
    RARITY_COLORS[item.rarity.toLowerCase()] ?? 'text-[var(--color-text-muted)]';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        className="relative max-w-2xl w-full max-h-[80vh] overflow-y-auto rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-[var(--color-text-muted)] hover:text-[var(--color-text)] text-lg"
        >
          ✕
        </button>

        {/* Header */}
        <div className="mb-4">
          <h2 className="text-xl font-bold">{item.name}</h2>
          <p className="text-sm mt-0.5">
            <span className="text-[var(--color-text-muted)] capitalize">
              {item.type.replace(/_/g, ' ')}
            </span>
            <span className={`ml-2 capitalize ${rarityColor}`}>
              · {item.rarity}
            </span>
            {item.isMagic && (
              <span className="ml-2 text-purple-300">· Magic Item</span>
            )}
          </p>
        </div>

        {/* Stats grid */}
        <div className="grid grid-cols-2 gap-x-4 gap-y-1 mb-4 text-sm">
          {item.damage && (
            <div>
              <span className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
                Damage
              </span>
              <p>
                {item.damage}
                {item.damageType ? ` ${item.damageType}` : ''}
              </p>
            </div>
          )}
          {item.weight !== null && (
            <div>
              <span className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
                Weight
              </span>
              <p>{item.weight} lb.</p>
            </div>
          )}
          {item.cost && (
            <div>
              <span className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
                Cost
              </span>
              <p>{item.cost}</p>
            </div>
          )}
          {item.requiresAttunement && (
            <div>
              <span className="text-xs font-semibold uppercase tracking-wide text-yellow-400">
                Attunement
              </span>
              <p className="text-sm">
                {item.attunementRequirement ?? 'Required'}
              </p>
            </div>
          )}
        </div>

        {/* Description */}
        {item.description && (
          <div className="text-sm whitespace-pre-line leading-relaxed">
            {item.description}
          </div>
        )}

        {/* Properties */}
        {Object.keys(item.properties).length > 0 && (
          <div className="mt-3 pt-3 border-t border-[var(--color-border)]">
            <span className="text-xs uppercase tracking-wide text-[var(--color-text-muted)] font-semibold">
              Properties
            </span>
            <div className="mt-1 flex flex-wrap gap-1">
              {Object.keys(item.properties).map((p) => (
                <span
                  key={p}
                  className="rounded bg-[var(--color-surface)] border border-[var(--color-border)] px-2 py-0.5 text-xs capitalize"
                >
                  {p}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
