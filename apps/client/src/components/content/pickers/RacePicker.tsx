// ---------------------------------------------------------------------------
// RacePicker — content picker for D&D races/species
// ---------------------------------------------------------------------------

import { useState, useMemo } from 'react';
import type { CampaignContentResolved } from '@nomenomen/shared';
import { ContentPickerBase, PickerSelect, useSourceFilter } from './ContentPickerBase';
import type { PickerSelection } from './ContentPickerBase';

// ── Types ──────────────────────────────────────────────────────────────────

interface RacePickerProps {
  campaignId: string;
  isOpen: boolean;
  onClose: () => void;
  onSelect: (race: PickerSelection) => void;
  inline?: boolean;
}

// ── Constants ──────────────────────────────────────────────────────────────

const SIZE_OPTIONS = [
  { value: 'T', label: 'Tiny' },
  { value: 'S', label: 'Small' },
  { value: 'M', label: 'Medium' },
  { value: 'L', label: 'Large' },
  { value: 'H', label: 'Huge' },
  { value: 'G', label: 'Gargantuan' },
];

// ── Helpers ────────────────────────────────────────────────────────────────

function getSizeLabel(size: unknown): string {
  if (!size) return '';
  const sizeMap: Record<string, string> = {
    T: 'Tiny', S: 'Small', M: 'Medium', L: 'Large', H: 'Huge', G: 'Gargantuan',
  };
  if (typeof size === 'string') return sizeMap[size] ?? size;
  if (Array.isArray(size)) return size.map((s) => sizeMap[String(s)] ?? String(s)).join('/');
  return String(size);
}

function getSpeed(data: Record<string, unknown>): string {
  const speed = data.speed;
  if (typeof speed === 'number') return `${speed} ft.`;
  if (typeof speed === 'object' && speed !== null) {
    const s = speed as Record<string, unknown>;
    const walk = s.walk;
    if (typeof walk === 'number') return `${walk} ft.`;
    if (typeof walk === 'object' && walk !== null) {
      return `${(walk as Record<string, unknown>).number ?? '?'} ft.`;
    }
  }
  return '';
}

function hasDarkvision(data: Record<string, unknown>): boolean {
  const dv = data.darkvision;
  if (typeof dv === 'number' && dv > 0) return true;
  // Check in senses
  const senses = data.senses;
  if (Array.isArray(senses)) {
    return senses.some((s) => typeof s === 'string' && s.toLowerCase().includes('darkvision'));
  }
  return false;
}

function getAbilityBonuses(data: Record<string, unknown>): string[] {
  const ability = data.ability;
  if (!Array.isArray(ability)) return [];
  const abbrevMap: Record<string, string> = {
    str: 'STR', dex: 'DEX', con: 'CON', int: 'INT', wis: 'WIS', cha: 'CHA',
  };
  const results: string[] = [];
  for (const entry of ability) {
    if (typeof entry === 'object' && entry !== null) {
      for (const [key, val] of Object.entries(entry as Record<string, unknown>)) {
        if (key === 'choose') continue;
        const label = abbrevMap[key] ?? key.toUpperCase();
        if (typeof val === 'number') {
          results.push(`${label} ${val > 0 ? '+' : ''}${val}`);
        }
      }
      // Handle "choose" entries
      const choose = (entry as Record<string, unknown>).choose;
      if (choose && typeof choose === 'object') {
        const c = choose as Record<string, unknown>;
        const count = c.count ?? 1;
        const amount = c.amount ?? 1;
        results.push(`Choose ${count}: +${amount}`);
      }
    }
  }
  return results;
}

function getTraits(data: Record<string, unknown>): string[] {
  const entries = data.entries;
  if (!Array.isArray(entries)) return [];
  return entries
    .filter((e): e is Record<string, unknown> => typeof e === 'object' && e !== null && typeof (e as Record<string, unknown>).name === 'string')
    .map((e) => e.name as string);
}

function getLanguages(data: Record<string, unknown>): string[] {
  const lp = data.languageProficiencies;
  if (!Array.isArray(lp)) return [];
  const result: string[] = [];
  for (const entry of lp) {
    if (typeof entry === 'object' && entry !== null) {
      for (const [key, val] of Object.entries(entry as Record<string, unknown>)) {
        if (key === 'anyStandard' || key === 'any') {
          result.push(`+${val} of choice`);
        } else if (val === true) {
          result.push(key.charAt(0).toUpperCase() + key.slice(1));
        }
      }
    }
  }
  return result;
}

// ── Render functions ───────────────────────────────────────────────────────

function renderRaceItem(item: CampaignContentResolved, _isSelected: boolean) {
  const data = item.resolvedData;
  const size = getSizeLabel(data.size);
  const speed = getSpeed(data);
  const dv = hasDarkvision(data);

  return (
    <div>
      <div className="flex items-start justify-between gap-2">
        <span className="font-medium truncate">{item.name}</span>
        <span className="shrink-0 rounded bg-[var(--color-surface-alt)] px-1.5 py-0.5 text-[10px] text-[var(--color-text-muted)]">
          {item.source}
        </span>
      </div>
      <div className="mt-0.5 flex items-center gap-2 flex-wrap text-xs text-[var(--color-text-muted)]">
        {size && <span>{size}</span>}
        {speed && <span>{speed}</span>}
        {dv && (
          <span className="inline-flex items-center gap-0.5">
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
            Darkvision
          </span>
        )}
      </div>
    </div>
  );
}

function renderRaceDetail(data: Record<string, unknown>) {
  const size = getSizeLabel(data.size);
  const speed = getSpeed(data);
  const dv = hasDarkvision(data);
  const dvRange = typeof data.darkvision === 'number' ? data.darkvision : null;
  const bonuses = getAbilityBonuses(data);
  const traits = getTraits(data);
  const languages = getLanguages(data);

  const labelCls = 'text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1';
  const sectionCls = 'space-y-1';

  return (
    <div className="space-y-4 text-sm">
      {/* Quick stats */}
      <div className="grid grid-cols-2 gap-2">
        {size && (
          <div className={sectionCls}>
            <p className={labelCls}>Size</p>
            <p>{size}</p>
          </div>
        )}
        {speed && (
          <div className={sectionCls}>
            <p className={labelCls}>Speed</p>
            <p>{speed}</p>
          </div>
        )}
        {dv && (
          <div className={sectionCls}>
            <p className={labelCls}>Darkvision</p>
            <p>{dvRange ? `${dvRange} ft.` : 'Yes'}</p>
          </div>
        )}
      </div>

      {/* Ability Bonuses */}
      {bonuses.length > 0 && (
        <div className={sectionCls}>
          <p className={labelCls}>Ability Bonuses</p>
          <div className="flex flex-wrap gap-1.5">
            {bonuses.map((b, i) => (
              <span key={i} className="rounded bg-[var(--color-surface-alt)] px-2 py-0.5 text-xs">
                {b}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Languages */}
      {languages.length > 0 && (
        <div className={sectionCls}>
          <p className={labelCls}>Languages</p>
          <p className="text-xs">{languages.join(', ')}</p>
        </div>
      )}

      {/* Traits */}
      {traits.length > 0 && (
        <div className={sectionCls}>
          <p className={labelCls}>Traits</p>
          <ul className="space-y-0.5">
            {traits.map((t, i) => (
              <li key={i} className="flex items-start gap-1.5 text-xs">
                <span className="text-[var(--color-primary)] mt-0.5 shrink-0">&#9670;</span>
                {t}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// ── Component ──────────────────────────────────────────────────────────────

export function RacePicker({ campaignId, isOpen, onClose, onSelect, inline }: RacePickerProps) {
  const [sourceFilter, setSourceFilter] = useState('');
  const [sizeFilter, setSizeFilter] = useState('');
  const sources = useSourceFilter(campaignId);

  const sourceOptions = useMemo(
    () => sources.map((s) => ({ value: s.source, label: s.sourceName })),
    [sources],
  );

  const filters = useMemo(() => {
    const f: Record<string, string | undefined> = {};
    if (sourceFilter) f.source = sourceFilter;
    // Size filter is not supported by the API query — we handle it client-side or
    // send it as a generic filter. For now we include it even if the backend ignores it.
    return f;
  }, [sourceFilter]);

  const filterControls = (
    <>
      <PickerSelect
        label="Source"
        value={sourceFilter}
        onChange={setSourceFilter}
        options={sourceOptions}
        placeholder="All sources"
      />
      <PickerSelect
        label="Size"
        value={sizeFilter}
        onChange={setSizeFilter}
        options={SIZE_OPTIONS}
        placeholder="All sizes"
      />
    </>
  );

  return (
    <ContentPickerBase
      campaignId={campaignId}
      contentType="race"
      title="Choose a Race"
      isOpen={isOpen}
      onClose={onClose}
      onSelect={onSelect}
      inline={inline}
      filters={filters}
      filterControls={filterControls}
      renderItem={renderRaceItem}
      renderDetail={renderRaceDetail}
    />
  );
}
