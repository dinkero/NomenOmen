// ---------------------------------------------------------------------------
// ImportJsonModal — Paste 5etools JSON to quickly add spells, items, attacks,
// features, or resources to a character.
//
// Usage: a small "{ }" button next to each HUD section header opens this modal.
// The user pastes a single JSON object or an array from 5e.tools, previews
// what will be imported, and confirms.
// ---------------------------------------------------------------------------

import { useState, useCallback } from 'react';
import type {
  CreateAttackInput,
  CreateFeatureInput,
  CreateResourceInput,
  AddItemInput,
  AddSpellInput,
} from '../../types';
import {
  parseFiveToolsJson,
  type ImportableType,
  type ParsedImportResult,
} from '../../utils/fivetools-to-character';

// ── Types ─────────────────────────────────────────────────────────────────────

export type ImportTarget = ImportableType;

export interface ImportJsonModalProps {
  target: ImportTarget;
  onClose: () => void;
  onImportSpells?: (items: AddSpellInput[]) => Promise<void> | void;
  onImportItems?: (items: AddItemInput[]) => Promise<void> | void;
  onImportAttacks?: (items: CreateAttackInput[]) => Promise<void> | void;
  onImportFeatures?: (items: CreateFeatureInput[]) => Promise<void> | void;
  onImportResources?: (items: CreateResourceInput[]) => Promise<void> | void;
}

// Labels & hints for each target type
const TARGET_META: Record<ImportTarget, { label: string; hint: string; arrayKey: string }> = {
  spell: {
    label: 'Spells',
    hint: 'Paste a spell object or array from 5e.tools (the "spell" array from a spells JSON file)',
    arrayKey: 'spell',
  },
  item: {
    label: 'Items',
    hint: 'Paste an item object or array from 5e.tools (the "item" or "baseitem" array)',
    arrayKey: 'item',
  },
  attack: {
    label: 'Attacks',
    hint: 'Paste a weapon/item JSON from 5e.tools — weapons will be converted to attack entries',
    arrayKey: 'item',
  },
  feature: {
    label: 'Features',
    hint: 'Paste a feat, optional feature, or class feature JSON from 5e.tools',
    arrayKey: 'feat',
  },
  resource: {
    label: 'Resources',
    hint: 'Paste a class feature JSON — limited-use features will become tracked resources',
    arrayKey: 'feat',
  },
};

// ── Tiny Import Button (placed next to section headers) ───────────────────────

export function ImportJsonButton({
  onClick,
  title,
}: {
  onClick: () => void;
  title?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title ?? 'Import JSON from 5e.tools'}
      className="hud-import-json-btn"
    >
      {'{ }'}
    </button>
  );
}

// ── Main Modal ────────────────────────────────────────────────────────────────

export function ImportJsonModal({
  target,
  onClose,
  onImportSpells,
  onImportItems,
  onImportAttacks,
  onImportFeatures,
  onImportResources,
}: ImportJsonModalProps) {
  const [raw, setRaw] = useState('');
  const [parsed, setParsed] = useState<ParsedImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [done, setDone] = useState(false);

  const meta = TARGET_META[target];

  const handleParse = useCallback(() => {
    setError(null);
    setParsed(null);

    const trimmed = raw.trim();
    if (!trimmed) {
      setError('Paste some JSON first');
      return;
    }

    try {
      let data: unknown = JSON.parse(trimmed);

      // If the user pasted an entire 5etools file (has a top-level key like "spell", "item", etc.)
      if (data && typeof data === 'object' && !Array.isArray(data)) {
        const obj = data as Record<string, unknown>;
        // Try known top-level keys
        for (const key of ['spell', 'item', 'baseitem', 'feat', 'optionalfeature', 'monster']) {
          if (Array.isArray(obj[key])) {
            data = obj[key];
            break;
          }
        }
      }

      // Wrap single object in array
      if (data && typeof data === 'object' && !Array.isArray(data)) {
        data = [data];
      }

      if (!Array.isArray(data)) {
        setError('Expected a JSON object or array');
        return;
      }

      const result = parseFiveToolsJson(data, target);
      if (result.items.length === 0) {
        setError(`No valid ${meta.label.toLowerCase()} found in the pasted JSON`);
        return;
      }

      setParsed(result);
    } catch (e) {
      setError(e instanceof SyntaxError ? `Invalid JSON: ${e.message}` : String(e));
    }
  }, [raw, target, meta.label]);

  const handleImport = useCallback(async () => {
    if (!parsed || parsed.items.length === 0) return;
    setImporting(true);
    try {
      switch (target) {
        case 'spell':
          await onImportSpells?.(parsed.items as AddSpellInput[]);
          break;
        case 'item':
          await onImportItems?.(parsed.items as AddItemInput[]);
          break;
        case 'attack':
          await onImportAttacks?.(parsed.items as CreateAttackInput[]);
          break;
        case 'feature':
          await onImportFeatures?.(parsed.items as CreateFeatureInput[]);
          break;
        case 'resource':
          await onImportResources?.(parsed.items as CreateResourceInput[]);
          break;
      }
      setDone(true);
    } catch (e) {
      setError(String(e));
    } finally {
      setImporting(false);
    }
  }, [parsed, target, onImportSpells, onImportItems, onImportAttacks, onImportFeatures, onImportResources]);

  return (
    <div className="hud-import-overlay" onClick={onClose}>
      <div
        className="hud-import-modal"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="hud-import-header">
          <span className="hud-import-title">Import {meta.label}</span>
          <button type="button" onClick={onClose} className="hud-import-close">
            ✕
          </button>
        </div>

        {/* Hint */}
        <p className="hud-import-hint">{meta.hint}</p>
        <p className="hud-import-hint" style={{ opacity: 0.6 }}>
          Go to <strong>5e.tools</strong>, find the entity, and copy its JSON.
        </p>

        {done ? (
          <div className="hud-import-done">
            <p>Imported {parsed?.items.length ?? 0} {meta.label.toLowerCase()} successfully.</p>
            <button
              type="button"
              onClick={onClose}
              className="hud-btn hud-btn--primary hud-btn--sm"
            >
              Done
            </button>
          </div>
        ) : (
          <>
            {/* Textarea */}
            <textarea
              value={raw}
              onChange={(e) => {
                setRaw(e.target.value);
                setParsed(null);
                setError(null);
              }}
              placeholder={`Paste 5e.tools JSON here…`}
              className="hud-import-textarea"
              rows={8}
              spellCheck={false}
            />

            {/* Error */}
            {error && <p className="hud-import-error">{error}</p>}

            {/* Parse / Preview */}
            {!parsed && (
              <button
                type="button"
                disabled={!raw.trim()}
                onClick={handleParse}
                className="hud-btn hud-btn--primary hud-btn--sm hud-import-action"
              >
                Preview
              </button>
            )}

            {/* Parsed preview */}
            {parsed && (
              <div className="hud-import-preview">
                <p className="hud-import-preview-count">
                  Found <strong>{parsed.items.length}</strong> {meta.label.toLowerCase()}
                  {parsed.skipped > 0 && (
                    <span className="hud-import-skipped"> ({parsed.skipped} skipped)</span>
                  )}
                </p>
                <ul className="hud-import-preview-list">
                  {parsed.names.slice(0, 10).map((name, i) => (
                    <li key={i}>{name}</li>
                  ))}
                  {parsed.names.length > 10 && (
                    <li className="hud-import-more">…and {parsed.names.length - 10} more</li>
                  )}
                </ul>
                <button
                  type="button"
                  disabled={importing}
                  onClick={handleImport}
                  className="hud-btn hud-btn--primary hud-btn--sm hud-import-action"
                >
                  {importing ? 'Importing…' : `Import ${parsed.items.length} ${meta.label.toLowerCase()}`}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
