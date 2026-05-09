// ---------------------------------------------------------------------------
// CustomContentImportPanel — 5etools JSON import UI — Milestone 5
//
// Dark fantasy aesthetic matching the existing app.
// Allows the DM to paste 5etools JSON and import custom content.
// ---------------------------------------------------------------------------

import { useState, useCallback } from 'react';
import { useMutation } from '@tanstack/react-query';
import * as customContentService from '../../services/custom-content.service';
import type { ContentType } from '../../services/custom-content.service';

interface Props {
  campaignId: string;
}

const CONTENT_TYPES: { id: ContentType; label: string; hint: string }[] = [
  { id: 'spell', label: 'Spells', hint: '{ "spell": [...] }' },
  { id: 'monster', label: 'Monsters', hint: '{ "monster": [...] }' },
  { id: 'item', label: 'Items', hint: '{ "item": [...] }' },
  { id: 'class', label: 'Classes', hint: '{ "class": [...] }' },
  { id: 'subclass', label: 'Subclasses', hint: '{ "subclass": [...] }' },
];

function parsePreview(json: string, type: ContentType): { count: number; names: string[] } | null {
  try {
    const data = JSON.parse(json) as Record<string, unknown[]>;
    const arr = data[type === 'subclass' ? 'subclass' : type === 'class' ? 'class' : type === 'monster' ? 'monster' : type === 'item' ? 'item' : 'spell'];
    if (!Array.isArray(arr)) return null;
    const names = arr
      .slice(0, 5)
      .map((e) => (typeof e === 'object' && e !== null ? (e as Record<string, string>).name ?? '?' : '?'));
    return { count: arr.length, names };
  } catch {
    return null;
  }
}

export function CustomContentImportPanel({ campaignId }: Props) {
  const [activeTab, setActiveTab] = useState<ContentType>('spell');
  const [jsonText, setJsonText] = useState('');

  const preview = jsonText.trim() ? parsePreview(jsonText, activeTab) : null;

  const importMutation = useMutation({
    mutationFn: () => {
      const data = JSON.parse(jsonText) as unknown;
      return customContentService.importCustomContent({ type: activeTab, campaignId, data });
    },
  });

  const handleImport = useCallback(() => {
    if (!jsonText.trim()) return;
    importMutation.mutate();
  }, [jsonText, importMutation]);

  const handleTabChange = (tab: ContentType) => {
    setActiveTab(tab);
    importMutation.reset();
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--color-primary)]/20 text-xl">
          ⚗
        </div>
        <div>
          <h2 className="text-sm font-semibold text-[var(--color-text)]">5etools JSON Import</h2>
          <p className="text-xs text-[var(--color-text-muted)]">
            Paste JSON from 5etools to add custom content
          </p>
        </div>
      </div>

      {/* Type tabs */}
      <div className="flex gap-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-1">
        {CONTENT_TYPES.map((ct) => (
          <button
            key={ct.id}
            onClick={() => handleTabChange(ct.id)}
            className={[
              'flex-1 rounded px-2 py-1.5 text-xs font-medium transition-all',
              activeTab === ct.id
                ? 'bg-[var(--color-primary)] text-white shadow-sm'
                : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]',
            ].join(' ')}
          >
            {ct.label}
          </button>
        ))}
      </div>

      {/* Format hint */}
      <p className="text-xs text-[var(--color-text-muted)]">
        Expected format:{' '}
        <code className="rounded bg-[var(--color-surface)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--color-primary)]">
          {CONTENT_TYPES.find((c) => c.id === activeTab)?.hint}
        </code>
      </p>

      {/* JSON textarea */}
      <div className="relative">
        <textarea
          className={[
            'h-56 w-full resize-none rounded-lg border bg-[var(--color-surface)] p-3 font-mono text-xs text-[var(--color-text)]',
            'placeholder:text-[var(--color-text-muted)] focus:outline-none focus:ring-1',
            importMutation.isError
              ? 'border-red-500/60 focus:ring-red-500/40'
              : 'border-[var(--color-border)] focus:border-[var(--color-primary)] focus:ring-[var(--color-primary)]/30',
          ].join(' ')}
          placeholder={`Paste 5etools ${activeTab} JSON here…`}
          value={jsonText}
          onChange={(e) => {
            setJsonText(e.target.value);
            importMutation.reset();
          }}
          spellCheck={false}
        />
        {jsonText && (
          <button
            onClick={() => { setJsonText(''); importMutation.reset(); }}
            className="absolute right-2 top-2 rounded p-1 text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
            title="Clear"
          >
            ✕
          </button>
        )}
      </div>

      {/* Preview */}
      {preview && (
        <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3">
          <p className="mb-1.5 text-xs font-medium text-[var(--color-text-muted)]">
            Preview — {preview.count} {activeTab}(s) detected
          </p>
          <div className="flex flex-wrap gap-1.5">
            {preview.names.map((name) => (
              <span
                key={name}
                className="rounded border border-[var(--color-border)] bg-[var(--color-surface-alt)] px-2 py-0.5 text-xs text-[var(--color-text)]"
              >
                {name}
              </span>
            ))}
            {preview.count > 5 && (
              <span className="rounded border border-[var(--color-border)] bg-[var(--color-surface-alt)] px-2 py-0.5 text-xs text-[var(--color-text-muted)]">
                +{preview.count - 5} more
              </span>
            )}
          </div>
        </div>
      )}

      {/* Error */}
      {importMutation.isError && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3">
          <p className="text-xs text-red-400">
            {importMutation.error instanceof Error
              ? importMutation.error.message
              : 'Import failed. Check your JSON format.'}
          </p>
        </div>
      )}

      {/* Success */}
      {importMutation.isSuccess && importMutation.data && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3">
          <p className="text-xs font-medium text-emerald-400">
            ✓ {importMutation.data.message}
          </p>
          <p className="mt-0.5 text-xs text-emerald-400/70">
            Content synced to all campaign members.
          </p>
        </div>
      )}

      {/* Import button */}
      <button
        onClick={handleImport}
        disabled={!jsonText.trim() || importMutation.isPending}
        className={[
          'flex items-center justify-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-medium transition-all',
          !jsonText.trim() || importMutation.isPending
            ? 'cursor-not-allowed border-[var(--color-border)] text-[var(--color-text-muted)] opacity-50'
            : 'border-[var(--color-primary)] bg-[var(--color-primary)]/10 text-[var(--color-primary)] hover:bg-[var(--color-primary)]/20',
        ].join(' ')}
      >
        {importMutation.isPending ? (
          <>
            <span className="h-3.5 w-3.5 animate-spin rounded-full border border-current border-t-transparent" />
            Importing…
          </>
        ) : (
          <>
            <span>⚗</span>
            Import from 5etools
          </>
        )}
      </button>
    </div>
  );
}
