// ---------------------------------------------------------------------------
// ImportedSourcesList — displays already-imported source books for a campaign
// ---------------------------------------------------------------------------

import { useImportedSources, useRemoveSource } from '../../hooks/useContentLibrary';
import { formatDate } from '../../utils/format';

interface ImportedSourcesListProps {
  campaignId: string;
  isDm: boolean;
}

export function ImportedSourcesList({ campaignId, isDm }: ImportedSourcesListProps) {
  const { data, isLoading, error } = useImportedSources(campaignId);
  const removeSource = useRemoveSource(campaignId);

  if (isLoading) {
    return (
      <div className="cl-section">
        <p className="cl-section__label">Imported Sources</p>
        <div className="cl-loading">Loading sources…</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="cl-section">
        <p className="cl-section__label">Imported Sources</p>
        <p className="cl-error">Failed to load imported sources.</p>
      </div>
    );
  }

  const sources = data?.sources ?? [];

  if (sources.length === 0) {
    return (
      <div className="cl-section">
        <p className="cl-section__label">Imported Sources</p>
        <div className="cl-empty">
          <span style={{ fontSize: '1.5rem', opacity: 0.3 }}>◈</span>
          <p>No sources imported yet.</p>
          <p style={{ fontSize: '0.72rem', color: 'var(--color-text-dim)' }}>
            Use the Source Selector below to add content.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="cl-section">
      <p className="cl-section__label">Imported Sources ({sources.length})</p>
      <div className="cl-sources-list">
        {sources.map((src) => {
          const totalCount = src.contentCounts
            ? Object.values(src.contentCounts).reduce((a, b) => a + b, 0)
            : null;

          const countSummary = src.contentCounts
            ? Object.entries(src.contentCounts)
                .filter(([, n]) => n > 0)
                .slice(0, 3)
                .map(([type, n]) => `${n} ${type}s`)
                .join(', ')
            : null;

          return (
            <div key={src.id} className="cl-source-card">
              <div className="cl-source-card__header">
                <div className="cl-source-card__name-row">
                  <span className="cl-source-card__name">{src.sourceName}</span>
                  <span className="cl-source-card__code">{src.source}</span>
                </div>
                {isDm && (
                  <button
                    className="cl-source-card__remove"
                    onClick={() => {
                      if (
                        confirm(
                          `Remove "${src.sourceName}" from this campaign? All imported content from this source will be deleted.`,
                        )
                      ) {
                        removeSource.mutate(src.source);
                      }
                    }}
                    disabled={removeSource.isPending}
                    title="Remove source"
                    aria-label={`Remove ${src.sourceName}`}
                  >
                    ✕
                  </button>
                )}
              </div>

              {totalCount !== null && (
                <p className="cl-source-card__count">
                  {totalCount.toLocaleString()} entries
                  {countSummary ? ` · ${countSummary}` : ''}
                </p>
              )}

              <p className="cl-source-card__date">
                Imported {formatDate(src.importedAt)}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
