// ---------------------------------------------------------------------------
// SourceBookSelector — browse & import available 5etools source books
// ---------------------------------------------------------------------------

import { useState } from 'react';
import {
  useAvailableSources,
  useImportedSources,
  useImportSources,
} from '../../hooks/useContentLibrary';
import type { AvailableSource } from '@nomenomen/shared';

interface SourceBookSelectorProps {
  campaignId: string;
}

const GROUP_LABELS: Record<AvailableSource['sourceGroup'], string> = {
  core: 'Core Rules',
  supplement: 'Supplements',
  adventure: 'Adventures',
  other: 'Other',
};

const GROUP_ORDER: AvailableSource['sourceGroup'][] = ['core', 'supplement', 'adventure', 'other'];

export function SourceBookSelector({ campaignId }: SourceBookSelectorProps) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [expanded, setExpanded] = useState<Set<AvailableSource['sourceGroup']>>(
    new Set(['core', 'supplement']),
  );

  const availableQuery = useAvailableSources(campaignId);
  const importedQuery = useImportedSources(campaignId);
  const importMutation = useImportSources(campaignId);

  const importedSourceIds = new Set(importedQuery.data?.sources.map((s) => s.source) ?? []);

  const availableByGroup = (availableQuery.data?.sources ?? []).reduce<
    Record<AvailableSource['sourceGroup'], AvailableSource[]>
  >(
    (acc, src) => {
      const g = src.sourceGroup ?? 'other';
      if (!acc[g]) acc[g] = [];
      acc[g].push(src);
      return acc;
    },
    { core: [], supplement: [], adventure: [], other: [] },
  );

  const toggleSource = (source: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(source)) {
        next.delete(source);
      } else {
        next.add(source);
      }
      return next;
    });
  };

  const toggleGroup = (group: AvailableSource['sourceGroup']) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(group)) {
        next.delete(group);
      } else {
        next.add(group);
      }
      return next;
    });
  };

  const handleImport = () => {
    if (selected.size === 0) return;
    importMutation.mutate(Array.from(selected), {
      onSuccess: () => setSelected(new Set()),
    });
  };

  if (availableQuery.isLoading || importedQuery.isLoading) {
    return (
      <div className="cl-section">
        <p className="cl-section__label">Add Source Books</p>
        <div className="cl-loading">Loading available sources…</div>
      </div>
    );
  }

  if (availableQuery.error) {
    return (
      <div className="cl-section">
        <p className="cl-section__label">Add Source Books</p>
        <p className="cl-error">Failed to load available sources.</p>
      </div>
    );
  }

  const totalAvailable = availableQuery.data?.sources.length ?? 0;

  if (totalAvailable === 0) {
    return (
      <div className="cl-section">
        <p className="cl-section__label">Add Source Books</p>
        <div className="cl-empty">
          <span style={{ fontSize: '1.5rem', opacity: 0.3 }}>⬡</span>
          <p>No 5etools data files found.</p>
          <p style={{ fontSize: '0.72rem', color: 'var(--color-text-dim)' }}>
            Place 5etools JSON files on the server to enable imports.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="cl-section">
      <p className="cl-section__label">Add Source Books</p>

      {importMutation.isSuccess && (
        <div className="cl-notice cl-notice--success">
          ✓ Sources imported successfully.
        </div>
      )}
      {importMutation.isError && (
        <div className="cl-notice cl-notice--error">
          ✕ Import failed. Please try again.
        </div>
      )}

      <div className="cl-source-groups">
        {GROUP_ORDER.filter((g) => availableByGroup[g].length > 0).map((group) => {
          const sources = availableByGroup[group];
          const isExpanded = expanded.has(group);

          return (
            <div key={group} className="cl-source-group">
              <button
                className="cl-source-group__header"
                onClick={() => toggleGroup(group)}
                aria-expanded={isExpanded}
              >
                <span className="cl-source-group__arrow">{isExpanded ? '▾' : '▸'}</span>
                <span className="cl-source-group__label">{GROUP_LABELS[group]}</span>
                <span className="cl-source-group__count">({sources.length})</span>
              </button>

              {isExpanded && (
                <div className="cl-source-group__items">
                  {sources.map((src) => {
                    const isImported = importedSourceIds.has(src.source);
                    const isChecked = selected.has(src.source);
                    const totalCount = Object.values(src.availableCounts).reduce(
                      (a, b) => a + b,
                      0,
                    );

                    return (
                      <label
                        key={src.source}
                        className={`cl-source-item${isImported ? ' cl-source-item--imported' : ''}`}
                      >
                        <input
                          type="checkbox"
                          checked={isImported || isChecked}
                          disabled={isImported || importMutation.isPending}
                          onChange={() => !isImported && toggleSource(src.source)}
                        />
                        <div className="cl-source-item__info">
                          <span className="cl-source-item__name">{src.sourceName}</span>
                          <span className="cl-source-item__meta">
                            {src.source}
                            {src.edition ? ` · ${src.edition}` : ''}
                            {totalCount > 0 ? ` · ${totalCount.toLocaleString()} entries` : ''}
                          </span>
                        </div>
                        {isImported && (
                          <span className="cl-source-item__badge">Imported</span>
                        )}
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="cl-source-actions">
        <button
          className="btn-fantasy"
          onClick={handleImport}
          disabled={selected.size === 0 || importMutation.isPending}
          style={{ fontSize: '0.82rem', padding: '0.6rem 1.25rem' }}
        >
          {importMutation.isPending ? (
            <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <span
                style={{
                  width: 11,
                  height: 11,
                  borderRadius: '50%',
                  border: '1.5px solid currentColor',
                  borderTopColor: 'transparent',
                  display: 'inline-block',
                  animation: 'rune-spin 0.8s linear infinite',
                }}
              />
              Importing…
            </span>
          ) : (
            `Import Selected (${selected.size})`
          )}
        </button>
        {selected.size > 0 && !importMutation.isPending && (
          <button
            className="btn-fantasy-ghost"
            onClick={() => setSelected(new Set())}
            style={{ fontSize: '0.78rem', padding: '0.55rem 1rem' }}
          >
            Clear
          </button>
        )}
      </div>
    </div>
  );
}
