// ---------------------------------------------------------------------------
// SubclassPicker — content picker for D&D subclasses, filtered by parent class
// ---------------------------------------------------------------------------

import { useState, useMemo } from 'react';
import type { CampaignContentResolved } from '@nomenomen/shared';
import { ContentPickerBase, PickerSelect, useSourceFilter } from './ContentPickerBase';
import type { PickerSelection } from './ContentPickerBase';

// ── Types ──────────────────────────────────────────────────────────────────

interface SubclassPickerProps {
  campaignId: string;
  className: string; // Filter to this class only
  isOpen: boolean;
  onClose: () => void;
  onSelect: (sub: PickerSelection) => void;
  inline?: boolean;
}

// ── Helpers ────────────────────────────────────────────────────────────────

function getClassName(data: Record<string, unknown>): string {
  // Try common data structures for parent class name
  const cn = data.className;
  if (typeof cn === 'string') return cn;
  const classSource = data.classSource;
  if (typeof classSource === 'string') return classSource;
  return '';
}

function getSubclassLevel(data: Record<string, unknown>): number | null {
  // Try to extract the level at which this subclass starts
  const features = data.subclassFeatures;
  if (!Array.isArray(features) || features.length === 0) return null;
  // First feature usually indicates starting level
  const first = features[0];
  if (typeof first === 'string') {
    const parts = first.split('|');
    const level = parts[parts.length - 1] ?? '';
    const parsed = parseInt(level, 10);
    return isNaN(parsed) ? null : parsed;
  }
  if (typeof first === 'object' && first !== null) {
    const level = (first as Record<string, unknown>).level;
    if (typeof level === 'number') return level;
  }
  return null;
}

function getFeaturesByLevel(data: Record<string, unknown>): { level: number; name: string }[] {
  const features = data.subclassFeatures;
  if (!Array.isArray(features)) return [];

  const results: { level: number; name: string }[] = [];

  for (const entry of features.flat()) {
    if (typeof entry === 'string') {
      // Format: "Feature Name|Class|Subclass|Source|Level"
      const parts = entry.split('|');
      const featureName = parts[0] ?? '';
      const level = parts[parts.length - 1] ?? '';
      const parsed = parseInt(level, 10);
      if (!isNaN(parsed) && featureName) {
        results.push({ level: parsed, name: featureName });
      }
    } else if (typeof entry === 'object' && entry !== null) {
      const scf = (entry as Record<string, unknown>).subclassFeature;
      if (typeof scf === 'string') {
        const parts = scf.split('|');
        const featureName = parts[0] ?? '';
        const level = parts[parts.length - 1] ?? '';
        const parsed = parseInt(level, 10);
        if (!isNaN(parsed) && featureName) {
          results.push({ level: parsed, name: featureName });
        }
      }
    }
  }

  // Sort by level
  return results.sort((a, b) => a.level - b.level);
}

function getShortDescription(data: Record<string, unknown>): string | null {
  const entries = data.entries;
  if (!Array.isArray(entries)) return null;
  // Try to find a plain string entry as a description
  for (const entry of entries) {
    if (typeof entry === 'string' && entry.length > 20) {
      return entry.length > 200 ? entry.slice(0, 197) + '…' : entry;
    }
  }
  return null;
}

// ── Render functions ───────────────────────────────────────────────────────

function renderSubclassItem(item: CampaignContentResolved, _isSelected: boolean) {
  const data = item.resolvedData;
  const className = getClassName(data);

  return (
    <div>
      <div className="flex items-start justify-between gap-2">
        <span className="font-medium truncate">{item.name}</span>
        <span className="shrink-0 rounded bg-[var(--color-surface-alt)] px-1.5 py-0.5 text-[10px] text-[var(--color-text-muted)]">
          {item.source}
        </span>
      </div>
      {className && (
        <div className="mt-0.5 text-xs text-[var(--color-text-muted)]">
          {className}
        </div>
      )}
    </div>
  );
}

function renderSubclassDetail(data: Record<string, unknown>) {
  const className = getClassName(data);
  const desc = getShortDescription(data);
  const features = getFeaturesByLevel(data);

  // Group features by level
  const byLevel = new Map<number, string[]>();
  for (const f of features) {
    const existing = byLevel.get(f.level) ?? [];
    existing.push(f.name);
    byLevel.set(f.level, existing);
  }

  const labelCls = 'text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1';
  const sectionCls = 'space-y-1';

  return (
    <div className="space-y-4 text-sm">
      {/* Parent class */}
      {className && (
        <div className={sectionCls}>
          <p className={labelCls}>Class</p>
          <p>{className}</p>
        </div>
      )}

      {/* Description */}
      {desc && (
        <div className={sectionCls}>
          <p className={labelCls}>Description</p>
          <p className="text-xs leading-relaxed text-[var(--color-text-muted)]">{desc}</p>
        </div>
      )}

      {/* Features by Level */}
      {byLevel.size > 0 && (
        <div className={sectionCls}>
          <p className={labelCls}>Features by Level</p>
          <div className="space-y-2">
            {Array.from(byLevel.entries()).map(([level, names]) => (
              <div key={level}>
                <p className="text-xs font-medium text-[var(--color-primary)]">Level {level}</p>
                <ul className="ml-2 space-y-0.5">
                  {names.map((name, i) => (
                    <li key={i} className="flex items-start gap-1.5 text-xs">
                      <span className="text-[var(--color-text-muted)] mt-0.5 shrink-0">&#9670;</span>
                      {name}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Component ──────────────────────────────────────────────────────────────

export function SubclassPicker({
  campaignId,
  className: parentClassName,
  isOpen,
  onClose,
  onSelect,
  inline,
}: SubclassPickerProps) {
  const [sourceFilter, setSourceFilter] = useState('');
  const sources = useSourceFilter(campaignId);

  const sourceOptions = useMemo(
    () => sources.map((s) => ({ value: s.source, label: s.sourceName })),
    [sources],
  );

  const filters = useMemo(() => {
    const f: Record<string, string | undefined> = {};
    // REQUIRED: filter to parent class
    if (parentClassName) f.className = parentClassName;
    if (sourceFilter) f.source = sourceFilter;
    return f;
  }, [parentClassName, sourceFilter]);

  const filterControls = (
    <>
      <div className="flex items-center gap-1.5">
        <span className="text-xs text-[var(--color-text-muted)]">Class:</span>
        <span className="rounded bg-[var(--color-primary)]/20 border border-[var(--color-primary)]/30 px-2 py-0.5 text-xs font-medium text-[var(--color-primary)]">
          {parentClassName}
        </span>
      </div>
      <PickerSelect
        label="Source"
        value={sourceFilter}
        onChange={setSourceFilter}
        options={sourceOptions}
        placeholder="All sources"
      />
    </>
  );

  return (
    <ContentPickerBase
      campaignId={campaignId}
      contentType="subclass"
      title={`Choose a ${parentClassName} Subclass`}
      isOpen={isOpen}
      onClose={onClose}
      onSelect={onSelect}
      inline={inline}
      filters={filters}
      filterControls={filterControls}
      renderItem={renderSubclassItem}
      renderDetail={renderSubclassDetail}
      initialSearch=""
    />
  );
}
