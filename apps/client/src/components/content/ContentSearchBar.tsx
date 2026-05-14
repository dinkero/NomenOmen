// ---------------------------------------------------------------------------
// ContentSearchBar — search + filter bar for content browsing
// ---------------------------------------------------------------------------

import { useEffect, useRef, useState } from 'react';
import { SPELL_SCHOOLS } from '@nomenomen/shared';
import type { ContentType } from '@nomenomen/shared';

const SPELL_LEVELS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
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

const ITEM_RARITIES = [
  'Common',
  'Uncommon',
  'Rare',
  'Very Rare',
  'Legendary',
  'Artifact',
  'Varies',
  'Unknown',
] as const;

const MONSTER_TYPES = [
  'Aberration',
  'Beast',
  'Celestial',
  'Construct',
  'Dragon',
  'Elemental',
  'Fey',
  'Fiend',
  'Giant',
  'Humanoid',
  'Monstrosity',
  'Ooze',
  'Plant',
  'Undead',
] as const;

interface ContentSearchBarProps {
  contentType: ContentType;
  search: string;
  onSearchChange: (search: string) => void;
  filters: Record<string, string | number | boolean | undefined>;
  onFilterChange: (key: string, value: string | number | boolean | undefined) => void;
}

export function ContentSearchBar({
  contentType,
  search,
  onSearchChange,
  filters,
  onFilterChange,
}: ContentSearchBarProps) {
  const [localSearch, setLocalSearch] = useState(search);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Keep local search in sync if external search is reset
  useEffect(() => {
    setLocalSearch(search);
  }, [search]);

  const handleSearchInput = (value: string) => {
    setLocalSearch(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      onSearchChange(value);
    }, 300);
  };

  const inputCls =
    'w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--color-primary)]';
  const selectCls =
    'w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1.5 text-sm outline-none focus:border-[var(--color-primary)]';
  const labelCls =
    'block text-xs font-medium text-[var(--color-text-muted)] mb-1 uppercase tracking-wide';

  return (
    <div className="space-y-3">
      {/* Name search */}
      <div>
        <label className={labelCls}>Search</label>
        <input
          type="text"
          value={localSearch}
          onChange={(e) => handleSearchInput(e.target.value)}
          placeholder={`${contentType === 'spell' ? 'Spell' : contentType === 'monster' ? 'Monster' : 'Item'} name…`}
          className={inputCls}
        />
      </div>

      {/* Spell-specific filters */}
      {contentType === 'spell' && (
        <>
          <div>
            <label className={labelCls}>Level</label>
            <select
              value={String(filters.level ?? '')}
              onChange={(e) =>
                onFilterChange(
                  'level',
                  e.target.value === '' ? undefined : Number(e.target.value),
                )
              }
              className={selectCls}
            >
              <option value="">All levels</option>
              {SPELL_LEVELS.map((l) => (
                <option key={l} value={l}>
                  {SPELL_LEVEL_LABELS[l]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelCls}>School</label>
            <select
              value={(filters.school as string) ?? ''}
              onChange={(e) => onFilterChange('school', e.target.value || undefined)}
              className={selectCls}
            >
              <option value="">All schools</option>
              {SPELL_SCHOOLS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className={labelCls}>Filters</label>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={filters.concentration === true}
                onChange={(e) =>
                  onFilterChange('concentration', e.target.checked ? true : undefined)
                }
              />
              Concentration only
            </label>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={filters.ritual === true}
                onChange={(e) => onFilterChange('ritual', e.target.checked ? true : undefined)}
              />
              Ritual only
            </label>
          </div>
        </>
      )}

      {/* Monster-specific filters */}
      {contentType === 'monster' && (
        <>
          <div className="flex gap-2">
            <div className="flex-1">
              <label className={labelCls}>CR Min</label>
              <input
                type="text"
                value={(filters.crMin as string) ?? ''}
                onChange={(e) => onFilterChange('crMin', e.target.value || undefined)}
                placeholder="0"
                className={inputCls}
              />
            </div>
            <div className="flex-1">
              <label className={labelCls}>CR Max</label>
              <input
                type="text"
                value={(filters.crMax as string) ?? ''}
                onChange={(e) => onFilterChange('crMax', e.target.value || undefined)}
                placeholder="30"
                className={inputCls}
              />
            </div>
          </div>

          <div>
            <label className={labelCls}>Type</label>
            <select
              value={(filters.monsterType as string) ?? ''}
              onChange={(e) => onFilterChange('monsterType', e.target.value || undefined)}
              className={selectCls}
            >
              <option value="">All types</option>
              {MONSTER_TYPES.map((t) => (
                <option key={t} value={t.toLowerCase()}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        </>
      )}

      {/* Item-specific filters */}
      {(contentType === 'item' || contentType === 'base_item') && (
        <>
          <div>
            <label className={labelCls}>Rarity</label>
            <select
              value={(filters.rarity as string) ?? ''}
              onChange={(e) => onFilterChange('rarity', e.target.value || undefined)}
              className={selectCls}
            >
              <option value="">All rarities</option>
              {ITEM_RARITIES.map((r) => (
                <option key={r} value={r.toLowerCase()}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className={labelCls}>Filters</label>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={filters.requiresAttunement === true}
                onChange={(e) =>
                  onFilterChange('requiresAttunement', e.target.checked ? true : undefined)
                }
              />
              Requires attunement
            </label>
          </div>
        </>
      )}
    </div>
  );
}
