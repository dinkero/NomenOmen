// ---------------------------------------------------------------------------
// BackgroundPicker — content picker for D&D backgrounds
// ---------------------------------------------------------------------------

import { useState, useMemo } from 'react';
import type { CampaignContentResolved } from '@nomenomen/shared';
import { ContentPickerBase, PickerSelect, useSourceFilter } from './ContentPickerBase';
import type { PickerSelection } from './ContentPickerBase';

// ── Types ──────────────────────────────────────────────────────────────────

interface BackgroundPickerProps {
  campaignId: string;
  isOpen: boolean;
  onClose: () => void;
  onSelect: (bg: PickerSelection) => void;
  inline?: boolean;
}

// ── Helpers ────────────────────────────────────────────────────────────────

function getSkillProficiencies(data: Record<string, unknown>): string[] {
  const sp = data.skillProficiencies;
  if (!Array.isArray(sp)) return [];

  const results: string[] = [];
  for (const entry of sp) {
    if (typeof entry === 'object' && entry !== null) {
      for (const [key, val] of Object.entries(entry as Record<string, unknown>)) {
        if (key === 'choose') {
          // Handle "choose" entries
          const c = val as Record<string, unknown>;
          const count = c.count ?? 1;
          const from = c.from as string[] | undefined;
          if (from && Array.isArray(from)) {
            results.push(`Choose ${count}: ${from.map(s => capitalize(s)).join(', ')}`);
          } else {
            results.push(`Choose ${count}`);
          }
        } else if (val === true) {
          results.push(capitalize(key));
        }
      }
    }
  }
  return results;
}

function getToolProficiencies(data: Record<string, unknown>): string[] {
  const tp = data.toolProficiencies;
  if (!Array.isArray(tp)) return [];

  const results: string[] = [];
  for (const entry of tp) {
    if (typeof entry === 'object' && entry !== null) {
      for (const [key, val] of Object.entries(entry as Record<string, unknown>)) {
        if (key === 'choose') continue;
        if (val === true) {
          results.push(capitalize(key));
        }
      }
    }
  }
  return results;
}

function getLanguages(data: Record<string, unknown>): string[] {
  const lp = data.languageProficiencies;
  if (!Array.isArray(lp)) return [];

  const results: string[] = [];
  for (const entry of lp) {
    if (typeof entry === 'object' && entry !== null) {
      for (const [key, val] of Object.entries(entry as Record<string, unknown>)) {
        if (key === 'anyStandard' || key === 'any') {
          const count = typeof val === 'number' ? val : 1;
          results.push(`${count} of your choice`);
        } else if (val === true) {
          results.push(capitalize(key));
        }
      }
    }
  }
  return results;
}

function getEquipment(data: Record<string, unknown>): string[] {
  const entries = data.entries;
  if (!Array.isArray(entries)) return [];

  // Look for equipment entries
  for (const entry of entries) {
    if (typeof entry === 'object' && entry !== null) {
      const e = entry as Record<string, unknown>;
      if (e.type === 'list' && e.name?.toString().toLowerCase().includes('equipment')) {
        const items = e.items;
        if (Array.isArray(items)) {
          return items.map((i) => {
            if (typeof i === 'string') return i;
            if (typeof i === 'object' && i !== null) {
              const ie = i as Record<string, unknown>;
              return ie.entry?.toString() ?? ie.name?.toString() ?? JSON.stringify(i);
            }
            return String(i);
          });
        }
      }
    }
  }

  // Also check startingEquipment
  const startEquip = data.startingEquipment;
  if (startEquip && typeof startEquip === 'object') {
    const se = startEquip as Record<string, unknown>;
    const goldAlternative = se.goldAlternative;
    if (typeof goldAlternative === 'string') {
      return [goldAlternative];
    }
    // Try to extract from "default" array
    const defaults = se.default;
    if (Array.isArray(defaults)) {
      return defaults.slice(0, 5).map((d) => String(d));
    }
  }

  return [];
}

function getFeature(data: Record<string, unknown>): { name: string; description: string } | null {
  const entries = data.entries;
  if (!Array.isArray(entries)) return null;

  for (const entry of entries) {
    if (typeof entry === 'object' && entry !== null) {
      const e = entry as Record<string, unknown>;
      if (e.type === 'entries' && e.name && typeof e.name === 'string') {
        const name = e.name;
        const subEntries = e.entries;
        if (Array.isArray(subEntries)) {
          const desc = subEntries
            .filter((se): se is string => typeof se === 'string')
            .join(' ');
          if (desc) {
            return {
              name,
              description: desc.length > 300 ? desc.slice(0, 297) + '…' : desc,
            };
          }
        }
      }
    }
  }

  return null;
}

function capitalize(str: string): string {
  if (!str) return str;
  return str.charAt(0).toUpperCase() + str.slice(1);
}

// ── Render functions ───────────────────────────────────────────────────────

function renderBackgroundItem(item: CampaignContentResolved, _isSelected: boolean) {
  const data = item.resolvedData;
  const skills = getSkillProficiencies(data);
  const skillPreview = skills.slice(0, 2).join(', ');

  return (
    <div>
      <div className="flex items-start justify-between gap-2">
        <span className="font-medium truncate">{item.name}</span>
        <span className="shrink-0 rounded bg-[var(--color-surface-alt)] px-1.5 py-0.5 text-[10px] text-[var(--color-text-muted)]">
          {item.source}
        </span>
      </div>
      {skillPreview && (
        <div className="mt-0.5 text-xs text-[var(--color-text-muted)] truncate">
          {skillPreview}
        </div>
      )}
    </div>
  );
}

function renderBackgroundDetail(data: Record<string, unknown>) {
  const skills = getSkillProficiencies(data);
  const tools = getToolProficiencies(data);
  const languages = getLanguages(data);
  const equipment = getEquipment(data);
  const feature = getFeature(data);

  const labelCls = 'text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1';
  const sectionCls = 'space-y-1';

  return (
    <div className="space-y-4 text-sm">
      {/* Skill Proficiencies */}
      {skills.length > 0 && (
        <div className={sectionCls}>
          <p className={labelCls}>Skill Proficiencies</p>
          <div className="flex flex-wrap gap-1.5">
            {skills.map((s, i) => (
              <span key={i} className="rounded bg-[var(--color-surface-alt)] px-2 py-0.5 text-xs">
                {s}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Tool Proficiencies */}
      {tools.length > 0 && (
        <div className={sectionCls}>
          <p className={labelCls}>Tool Proficiencies</p>
          <p className="text-xs">{tools.join(', ')}</p>
        </div>
      )}

      {/* Languages */}
      {languages.length > 0 && (
        <div className={sectionCls}>
          <p className={labelCls}>Languages</p>
          <p className="text-xs">{languages.join(', ')}</p>
        </div>
      )}

      {/* Equipment */}
      {equipment.length > 0 && (
        <div className={sectionCls}>
          <p className={labelCls}>Equipment</p>
          <ul className="space-y-0.5">
            {equipment.slice(0, 6).map((e, i) => (
              <li key={i} className="flex items-start gap-1.5 text-xs">
                <span className="text-[var(--color-text-muted)] mt-0.5 shrink-0">&#9670;</span>
                {e}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Feature */}
      {feature && (
        <div className={sectionCls}>
          <p className={labelCls}>Feature: {feature.name}</p>
          <p className="text-xs leading-relaxed text-[var(--color-text-muted)]">
            {feature.description}
          </p>
        </div>
      )}
    </div>
  );
}

// ── Component ──────────────────────────────────────────────────────────────

export function BackgroundPicker({ campaignId, isOpen, onClose, onSelect, inline }: BackgroundPickerProps) {
  const [sourceFilter, setSourceFilter] = useState('');
  const sources = useSourceFilter(campaignId);

  const sourceOptions = useMemo(
    () => sources.map((s) => ({ value: s.source, label: s.sourceName })),
    [sources],
  );

  const filters = useMemo(() => {
    const f: Record<string, string | undefined> = {};
    if (sourceFilter) f.source = sourceFilter;
    return f;
  }, [sourceFilter]);

  const filterControls = (
    <PickerSelect
      label="Source"
      value={sourceFilter}
      onChange={setSourceFilter}
      options={sourceOptions}
      placeholder="All sources"
    />
  );

  return (
    <ContentPickerBase
      campaignId={campaignId}
      contentType="background"
      title="Choose a Background"
      isOpen={isOpen}
      onClose={onClose}
      onSelect={onSelect}
      inline={inline}
      filters={filters}
      filterControls={filterControls}
      renderItem={renderBackgroundItem}
      renderDetail={renderBackgroundDetail}
    />
  );
}
