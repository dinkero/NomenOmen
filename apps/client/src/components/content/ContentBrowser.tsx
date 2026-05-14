// ---------------------------------------------------------------------------
// ContentBrowser — tabbed content browser with search, filters, and pagination
// ---------------------------------------------------------------------------

import { useState } from 'react';
import type { ContentType, CampaignContentResolved } from '@nomenomen/shared';
import { useContentBrowse } from '../../hooks/useContentLibrary';
import { ContentSearchBar } from './ContentSearchBar';
import { ContentDetailPanel } from './ContentDetailPanel';

interface ContentBrowserProps {
  campaignId: string;
  isDm: boolean;
}

// ── Tab definitions ───────────────────────────────────────────────────────────

interface TabDef {
  type: ContentType;
  label: string;
}

const TABS: TabDef[] = [
  { type: 'spell', label: 'Spells' },
  { type: 'monster', label: 'Monsters' },
  { type: 'item', label: 'Items' },
  { type: 'base_item', label: 'Base Items' },
  { type: 'class', label: 'Classes' },
  { type: 'race', label: 'Races' },
  { type: 'background', label: 'Backgrounds' },
  { type: 'feat', label: 'Feats' },
  { type: 'condition', label: 'Conditions' },
  { type: 'optional_feature', label: 'Optional Features' },
];

const LIMIT = 25;

// ── List item renderer ────────────────────────────────────────────────────────

function ContentListItem({
  item,
  contentType,
  selected,
  onClick,
}: {
  item: CampaignContentResolved;
  contentType: ContentType;
  selected: boolean;
  onClick: () => void;
}) {
  const data = item.resolvedData;

  const renderMeta = () => {
    if (contentType === 'spell') {
      const level = data.level as number | undefined;
      const school = data.school as string | undefined;
      const levelStr = level === 0 ? 'Cantrip' : level !== undefined ? `Level ${level}` : null;
      return (
        <span className="text-xs text-[var(--color-text-muted)]">
          {[levelStr, school ? school.charAt(0).toUpperCase() + school.slice(1) : null]
            .filter(Boolean)
            .join(' · ')}
        </span>
      );
    }
    if (contentType === 'monster') {
      const cr = data.cr as string | undefined;
      const type = data.type as string | undefined;
      return (
        <span className="text-xs text-[var(--color-text-muted)]">
          {[cr ? `CR ${cr}` : null, type ? type.charAt(0).toUpperCase() + type.slice(1) : null]
            .filter(Boolean)
            .join(' · ')}
        </span>
      );
    }
    if (contentType === 'item' || contentType === 'base_item') {
      const rarity = data.rarity as string | undefined;
      return rarity && rarity !== 'none' ? (
        <span className="text-xs text-[var(--color-text-muted)] capitalize">{rarity}</span>
      ) : null;
    }
    return null;
  };

  return (
    <button
      onClick={onClick}
      className={`w-full text-left rounded-lg border px-3 py-2.5 transition ${
        selected
          ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/10'
          : 'border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-primary)]/50 hover:bg-[var(--color-surface-alt)]'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="font-medium text-sm truncate">{item.name}</span>
        <span className="shrink-0 rounded text-[10px] bg-[var(--color-surface-alt)] px-1.5 py-0.5 text-[var(--color-text-muted)]">
          {item.source}
        </span>
      </div>
      <div className="mt-0.5 flex items-center gap-1.5 flex-wrap">
        {renderMeta()}
        {item.hasOverride && (
          <span className="inline-block rounded bg-amber-900/30 text-amber-300 px-1 text-[10px]">
            Override
          </span>
        )}
      </div>
    </button>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export function ContentBrowser({ campaignId, isDm }: ContentBrowserProps) {
  const [activeTab, setActiveTab] = useState<ContentType>('spell');
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<Record<string, string | number | boolean | undefined>>({});
  const [page, setPage] = useState(1);
  const [selectedContentId, setSelectedContentId] = useState<string | null>(null);

  const handleTabChange = (type: ContentType) => {
    setActiveTab(type);
    setSearch('');
    setFilters({});
    setPage(1);
    setSelectedContentId(null);
  };

  const handleSearchChange = (value: string) => {
    setSearch(value);
    setPage(1);
  };

  const handleFilterChange = (key: string, value: string | number | boolean | undefined) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setPage(1);
  };

  const query = useContentBrowse(campaignId, activeTab, {
    search: search || undefined,
    page,
    limit: LIMIT,
    // Spell filters
    level: typeof filters.level === 'number' ? filters.level : undefined,
    school: typeof filters.school === 'string' ? filters.school : undefined,
    concentration: filters.concentration === true ? true : undefined,
    ritual: filters.ritual === true ? true : undefined,
    // Monster filters
    crMin: typeof filters.crMin === 'string' ? filters.crMin : undefined,
    crMax: typeof filters.crMax === 'string' ? filters.crMax : undefined,
    monsterType: typeof filters.monsterType === 'string' ? filters.monsterType : undefined,
    // Item filters
    rarity: typeof filters.rarity === 'string' ? filters.rarity : undefined,
    requiresAttunement: filters.requiresAttunement === true ? true : undefined,
  });

  const items = query.data?.items ?? [];
  const total = query.data?.total ?? 0;
  const hasMore = query.data?.hasMore ?? false;
  const totalPages = Math.ceil(total / LIMIT);

  return (
    <div className="space-y-4">
      {/* Tab bar */}
      <div className="flex flex-wrap gap-1 border-b border-[var(--color-border)] pb-2">
        {TABS.map((tab) => (
          <button
            key={tab.type}
            onClick={() => handleTabChange(tab.type)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
              activeTab === tab.type
                ? 'bg-[var(--color-primary)] text-white'
                : 'text-[var(--color-text-muted)] hover:bg-[var(--color-surface-alt)] hover:text-[var(--color-text)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="flex gap-4">
        {/* Filters sidebar */}
        <aside className="w-48 shrink-0 space-y-3">
          <ContentSearchBar
            contentType={activeTab}
            search={search}
            onSearchChange={handleSearchChange}
            filters={filters}
            onFilterChange={handleFilterChange}
          />

          {(search || Object.values(filters).some((v) => v !== undefined)) && (
            <button
              onClick={() => {
                setSearch('');
                setFilters({});
                setPage(1);
              }}
              className="w-full rounded-md border border-[var(--color-border)] px-3 py-1.5 text-xs hover:bg-[var(--color-surface-alt)] transition"
            >
              Reset Filters
            </button>
          )}
        </aside>

        {/* List */}
        <div className="flex-1 min-w-0 space-y-3">
          {/* Results header */}
          <div className="flex items-center justify-between">
            <p className="text-sm text-[var(--color-text-muted)]">
              {query.isLoading
                ? 'Loading…'
                : `${total.toLocaleString()} result${total !== 1 ? 's' : ''}`}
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
                <span className="text-xs">
                  {page} / {totalPages}
                </span>
                <button
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page >= totalPages}
                  className="px-2 py-1 rounded border border-[var(--color-border)] hover:bg-[var(--color-surface-alt)] disabled:opacity-50"
                >
                  ›
                </button>
              </div>
            )}
          </div>

          {/* Content list */}
          {query.isLoading ? (
            <div className="flex items-center justify-center py-12 text-[var(--color-text-muted)]">
              Loading content…
            </div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center gap-2">
              <span style={{ fontSize: '2rem', opacity: 0.2 }}>◈</span>
              <p className="text-sm text-[var(--color-text-muted)]">
                {search || Object.values(filters).some((v) => v !== undefined)
                  ? 'No content matches your filters.'
                  : 'No content imported yet. Import source books to get started.'}
              </p>
            </div>
          ) : (
            <div className="space-y-1.5">
              {items.map((item) => (
                <ContentListItem
                  key={item.id}
                  item={item}
                  contentType={activeTab}
                  selected={selectedContentId === item.id}
                  onClick={() =>
                    setSelectedContentId(selectedContentId === item.id ? null : item.id)
                  }
                />
              ))}
            </div>
          )}

          {/* Load more */}
          {hasMore && !query.isLoading && (
            <div className="flex justify-center pt-2">
              <button
                onClick={() => setPage((p) => p + 1)}
                className="rounded-md border border-[var(--color-border)] px-4 py-2 text-sm hover:bg-[var(--color-surface-alt)] transition"
              >
                Load More
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Detail panel */}
      {selectedContentId && (
        <ContentDetailPanel
          campaignId={campaignId}
          contentType={activeTab}
          contentId={selectedContentId}
          isDm={isDm}
          onClose={() => setSelectedContentId(null)}
        />
      )}
    </div>
  );
}
