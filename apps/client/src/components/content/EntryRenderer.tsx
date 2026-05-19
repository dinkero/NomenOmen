// ---------------------------------------------------------------------------
// EntryRenderer — Recursive React renderer for 5etools structured entry data
// ---------------------------------------------------------------------------
// Converts the recursive 5etools entries[] format into rich, styled HTML.
// Mirrors the logic of entriesToText() in packages/shared, but outputs
// interactive React elements with Tailwind styling and theme CSS variables.
// ---------------------------------------------------------------------------

import { type ReactNode } from 'react';
import { TagRenderer } from './TagRenderer';

// ── Props ───────────────────────────────────────────────────────────────────

export interface EntryRendererProps {
  entries: unknown[];
  depth?: number;
  className?: string;
  onTagClick?: (tag: string, name: string) => void;
}

// ── Helpers ─────────────────────────────────────────────────────────────────

/** Render a string entry as a <p> with inline TagRenderer */
function TextBlock({
  text,
  onTagClick,
  keyProp,
}: {
  text: string;
  onTagClick?: (tag: string, name: string) => void;
  keyProp?: string | number;
}) {
  return (
    <p key={keyProp} className="leading-relaxed" style={{ color: 'var(--color-text)' }}>
      <TagRenderer text={text} onTagClick={onTagClick} />
    </p>
  );
}

/** Choose header element based on recursion depth */
function SectionHeader({ name, depth }: { name: string; depth: number }) {
  const baseClass = 'font-semibold tracking-wide';
  const style = { color: 'var(--color-gold)', fontFamily: 'var(--font-display)' };

  if (depth <= 0) {
    return <h3 className={`${baseClass} mb-1 text-lg`} style={style}>{name}</h3>;
  }
  if (depth === 1) {
    return <h4 className={`${baseClass} mb-1 text-base`} style={style}>{name}</h4>;
  }
  return <h5 className={`${baseClass} mb-0.5 text-sm`} style={style}>{name}</h5>;
}

/** Render a table cell value (handles cell roll objects) */
function renderCell(
  cell: unknown,
  onTagClick?: (tag: string, name: string) => void,
): ReactNode {
  if (typeof cell === 'string') {
    return <TagRenderer text={cell} onTagClick={onTagClick} />;
  }
  if (typeof cell === 'number' || typeof cell === 'boolean') {
    return String(cell);
  }
  if (typeof cell === 'object' && cell !== null) {
    const obj = cell as Record<string, unknown>;
    if (obj['type'] === 'cell') {
      const roll = obj['roll'] as Record<string, unknown> | undefined;
      if (roll) {
        const min = roll['min'] as number | undefined;
        const max = roll['max'] as number | undefined;
        const exact = roll['exact'] as number | undefined;
        if (exact !== undefined) return String(exact);
        if (min !== undefined && max !== undefined) return `${min}–${max}`;
      }
    }
    const cellEntries = (obj['entries'] as unknown[] | undefined) ?? [];
    if (cellEntries.length > 0) {
      return <EntryRenderer entries={cellEntries} depth={99} onTagClick={onTagClick} />;
    }
  }
  return String(cell);
}

// ── Main recursive renderer ─────────────────────────────────────────────────

function renderEntry(
  entry: unknown,
  depth: number,
  onTagClick: EntryRendererProps['onTagClick'],
  key: string | number,
): ReactNode {
  if (entry === null || entry === undefined) return null;

  // ── Primitives ──────────────────────────────────────────────────────────
  if (typeof entry === 'string') {
    return <TextBlock text={entry} onTagClick={onTagClick} keyProp={key} />;
  }
  if (typeof entry === 'number' || typeof entry === 'boolean') {
    return (
      <p key={key} className="leading-relaxed" style={{ color: 'var(--color-text)' }}>
        {String(entry)}
      </p>
    );
  }
  if (typeof entry !== 'object') return null;

  const e = entry as Record<string, unknown>;
  const type = e['type'] as string | undefined;

  switch (type) {
    // ── Section / entries / entry ────────────────────────────────────────
    case 'entries':
    case 'entry':
    case 'section': {
      const name = e['name'] as string | undefined;
      const subEntries = (e['entries'] as unknown[] | undefined) ?? [];
      return (
        <div key={key} className="mb-2">
          {name && <SectionHeader name={name} depth={depth} />}
          <EntryRenderer entries={subEntries} depth={depth + 1} onTagClick={onTagClick} />
        </div>
      );
    }

    // ── List ─────────────────────────────────────────────────────────────
    case 'list': {
      const items = (e['items'] as unknown[] | undefined) ?? [];
      return (
        <ul
          key={key}
          className="my-1 ml-5 list-disc space-y-0.5"
          style={{ color: 'var(--color-text)' }}
        >
          {items.map((item, i) => {
            if (typeof item === 'string') {
              return (
                <li key={i} className="leading-relaxed">
                  <TagRenderer text={item} onTagClick={onTagClick} />
                </li>
              );
            }
            if (typeof item === 'object' && item !== null) {
              const itemObj = item as Record<string, unknown>;
              const itemName = itemObj['name'] as string | undefined;
              const itemEntries = (itemObj['entries'] as unknown[] | undefined) ?? [];
              const itemType = itemObj['type'] as string | undefined;

              // Handle sub-list items that are entry-like objects with type
              if (itemType === 'item') {
                return (
                  <li key={i} className="leading-relaxed">
                    {itemName && (
                      <strong style={{ color: 'var(--color-gold)' }}>{itemName}. </strong>
                    )}
                    {itemEntries.length > 0 && (
                      <EntryRenderer entries={itemEntries} depth={depth + 1} onTagClick={onTagClick} />
                    )}
                  </li>
                );
              }

              return (
                <li key={i} className="leading-relaxed">
                  {itemName && (
                    <strong style={{ color: 'var(--color-gold)' }}>{itemName}. </strong>
                  )}
                  {itemEntries.length > 0 ? (
                    <EntryRenderer entries={itemEntries} depth={depth + 1} onTagClick={onTagClick} />
                  ) : typeof itemObj['entry'] === 'string' ? (
                    <TagRenderer text={itemObj['entry'] as string} onTagClick={onTagClick} />
                  ) : null}
                </li>
              );
            }
            return <li key={i}>{String(item)}</li>;
          })}
        </ul>
      );
    }

    // ── Table ────────────────────────────────────────────────────────────
    case 'table': {
      const caption = e['caption'] as string | undefined;
      const colLabels = (e['colLabels'] as string[] | undefined) ?? [];
      const rows = (e['rows'] as unknown[][] | undefined) ?? [];
      return (
        <div key={key} className="my-2 overflow-x-auto">
          <table
            className="w-full border-collapse text-sm"
            style={{
              borderColor: 'var(--color-border)',
              color: 'var(--color-text)',
            }}
          >
            {caption && (
              <caption
                className="mb-1 text-left text-xs font-semibold italic"
                style={{ color: 'var(--color-text-muted)' }}
              >
                {caption}
              </caption>
            )}
            {colLabels.length > 0 && (
              <thead>
                <tr>
                  {colLabels.map((label, i) => (
                    <th
                      key={i}
                      className="border px-2 py-1 text-left text-xs font-bold uppercase tracking-wider"
                      style={{
                        borderColor: 'var(--color-border)',
                        backgroundColor: 'var(--color-surface-alt)',
                        color: 'var(--color-gold)',
                      }}
                    >
                      <TagRenderer text={label} onTagClick={onTagClick} />
                    </th>
                  ))}
                </tr>
              </thead>
            )}
            <tbody>
              {rows.map((row, ri) => (
                <tr
                  key={ri}
                  style={{
                    backgroundColor: ri % 2 === 0
                      ? 'var(--color-surface)'
                      : 'var(--color-surface-alt)',
                  }}
                >
                  {Array.isArray(row) ? row.map((cell, ci) => (
                    <td
                      key={ci}
                      className="border px-2 py-1"
                      style={{ borderColor: 'var(--color-border)' }}
                    >
                      {renderCell(cell, onTagClick)}
                    </td>
                  )) : (
                    <td
                      className="border px-2 py-1"
                      style={{ borderColor: 'var(--color-border)' }}
                      colSpan={colLabels.length || 1}
                    >
                      {String(row)}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }

    // ── Item (definition style) ──────────────────────────────────────────
    case 'item': {
      const name = e['name'] as string | undefined;
      const itemEntry = e['entry'] as string | undefined;
      const itemEntries = (e['entries'] as unknown[] | undefined) ?? [];
      return (
        <div key={key} className="mb-1">
          <p className="leading-relaxed" style={{ color: 'var(--color-text)' }}>
            {name && (
              <strong style={{ color: 'var(--color-gold)' }}>{name}. </strong>
            )}
            {itemEntry && <TagRenderer text={itemEntry} onTagClick={onTagClick} />}
          </p>
          {itemEntries.length > 0 && (
            <EntryRenderer entries={itemEntries} depth={depth + 1} onTagClick={onTagClick} />
          )}
        </div>
      );
    }

    // ── Inset (callout box) ──────────────────────────────────────────────
    case 'inset': {
      const name = e['name'] as string | undefined;
      const subEntries = (e['entries'] as unknown[] | undefined) ?? [];
      return (
        <div
          key={key}
          className="my-2 rounded-r-md border-l-4 py-2 pr-3 pl-4"
          style={{
            borderLeftColor: 'var(--color-primary)',
            backgroundColor: 'var(--color-surface-alt)',
          }}
        >
          {name && (
            <h4
              className="mb-1 text-sm font-bold tracking-wide"
              style={{ color: 'var(--color-primary)', fontFamily: 'var(--font-display)' }}
            >
              {name}
            </h4>
          )}
          <EntryRenderer entries={subEntries} depth={depth + 1} onTagClick={onTagClick} />
        </div>
      );
    }

    // ── Inset Readaloud (DM read-aloud text) ─────────────────────────────
    case 'insetReadaloud': {
      const name = e['name'] as string | undefined;
      const subEntries = (e['entries'] as unknown[] | undefined) ?? [];
      return (
        <div
          key={key}
          className="my-2 rounded-r-md border-l-4 py-2 pr-3 pl-4 italic"
          style={{
            borderLeftColor: 'var(--color-gold)',
            backgroundColor: 'var(--color-gold-subtle)',
          }}
        >
          {name && (
            <h4
              className="mb-1 text-sm font-bold not-italic tracking-wide"
              style={{ color: 'var(--color-gold)', fontFamily: 'var(--font-display)' }}
            >
              {name}
            </h4>
          )}
          <EntryRenderer entries={subEntries} depth={depth + 1} onTagClick={onTagClick} />
        </div>
      );
    }

    // ── Quote ────────────────────────────────────────────────────────────
    case 'quote': {
      const subEntries = (e['entries'] as unknown[] | undefined) ?? [];
      const by = e['by'] as string | undefined;
      const from = e['from'] as string | undefined;
      return (
        <blockquote
          key={key}
          className="my-2 border-l-2 py-1 pl-4 italic"
          style={{
            borderLeftColor: 'var(--color-text-muted)',
            color: 'var(--color-text-muted)',
          }}
        >
          <EntryRenderer entries={subEntries} depth={depth + 1} onTagClick={onTagClick} />
          {(by || from) && (
            <footer className="mt-1 text-xs not-italic" style={{ color: 'var(--color-text-dim)' }}>
              — {by}{from && `, ${from}`}
            </footer>
          )}
        </blockquote>
      );
    }

    // ── Options ──────────────────────────────────────────────────────────
    case 'options': {
      const subEntries = (e['entries'] as unknown[] | undefined) ?? [];
      return (
        <div key={key} className="mb-2">
          <EntryRenderer entries={subEntries} depth={depth + 1} onTagClick={onTagClick} />
        </div>
      );
    }

    // ── Optional feature ─────────────────────────────────────────────────
    case 'optfeature': {
      const name = e['name'] as string | undefined;
      const subEntries = (e['entries'] as unknown[] | undefined) ?? [];
      return (
        <div key={key} className="mb-2">
          {name && <SectionHeader name={name} depth={depth} />}
          <EntryRenderer entries={subEntries} depth={depth + 1} onTagClick={onTagClick} />
        </div>
      );
    }

    // ── Ability DC ───────────────────────────────────────────────────────
    case 'abilityDc': {
      const name = e['name'] as string | undefined;
      const attributes = (e['attributes'] as string[] | undefined) ?? [];
      const attrStr = attributes.join('/').toUpperCase();
      return (
        <div
          key={key}
          className="my-2 rounded border px-3 py-2 text-center text-sm"
          style={{
            borderColor: 'var(--color-border)',
            backgroundColor: 'var(--color-surface-alt)',
            color: 'var(--color-text)',
          }}
        >
          <strong style={{ color: 'var(--color-gold)' }}>{name ?? 'Spell'} save DC</strong>
          {' = '}
          <span>8 + proficiency bonus + {attrStr} modifier</span>
        </div>
      );
    }

    // ── Ability Attack Modifier ──────────────────────────────────────────
    case 'abilityAttackMod': {
      const name = e['name'] as string | undefined;
      const attributes = (e['attributes'] as string[] | undefined) ?? [];
      const attrStr = attributes.join('/').toUpperCase();
      return (
        <div
          key={key}
          className="my-2 rounded border px-3 py-2 text-center text-sm"
          style={{
            borderColor: 'var(--color-border)',
            backgroundColor: 'var(--color-surface-alt)',
            color: 'var(--color-text)',
          }}
        >
          <strong style={{ color: 'var(--color-gold)' }}>{name ?? 'Spell'} attack modifier</strong>
          {' = '}
          <span>proficiency bonus + {attrStr} modifier</span>
        </div>
      );
    }

    // ── Spellcasting ─────────────────────────────────────────────────────
    case 'spellcasting': {
      const name = e['name'] as string | undefined;
      const headerEntries = (e['headerEntries'] as unknown[] | undefined) ?? [];
      const footerEntries = (e['footerEntries'] as unknown[] | undefined) ?? [];
      // Standard spellcasting levels: will, daily, rest, etc.
      const spells = e['spells'] as Record<string, unknown> | undefined;
      const will = e['will'] as unknown[] | undefined;
      const daily = e['daily'] as Record<string, unknown[]> | undefined;

      return (
        <div key={key} className="mb-2">
          {name && <SectionHeader name={name} depth={depth} />}
          {headerEntries.length > 0 && (
            <EntryRenderer entries={headerEntries} depth={depth + 1} onTagClick={onTagClick} />
          )}
          {will && will.length > 0 && (
            <div className="my-1">
              <strong className="text-sm" style={{ color: 'var(--color-gold)' }}>At will: </strong>
              <span>
                {will.map((s, i) => (
                  <span key={i}>
                    {i > 0 && ', '}
                    {typeof s === 'string' ? (
                      <TagRenderer text={s} onTagClick={onTagClick} />
                    ) : (
                      String(s)
                    )}
                  </span>
                ))}
              </span>
            </div>
          )}
          {daily && Object.entries(daily).map(([freq, spellList]) => (
            <div key={freq} className="my-1">
              <strong className="text-sm" style={{ color: 'var(--color-gold)' }}>
                {freq.replace('e', '')}/day each:{' '}
              </strong>
              <span>
                {spellList.map((s, i) => (
                  <span key={i}>
                    {i > 0 && ', '}
                    {typeof s === 'string' ? (
                      <TagRenderer text={s} onTagClick={onTagClick} />
                    ) : (
                      String(s)
                    )}
                  </span>
                ))}
              </span>
            </div>
          ))}
          {spells && Object.entries(spells).map(([level, data]) => {
            const spellData = data as Record<string, unknown>;
            const spellsList = (spellData['spells'] as unknown[] | undefined) ?? [];
            const slots = spellData['slots'] as number | undefined;
            const levelNum = parseInt(level, 10);
            const levelLabel = levelNum === 0
              ? 'Cantrips (at will)'
              : `${levelNum}${levelNum === 1 ? 'st' : levelNum === 2 ? 'nd' : levelNum === 3 ? 'rd' : 'th'} level${slots ? ` (${slots} slot${slots > 1 ? 's' : ''})` : ''}`;

            return (
              <div key={level} className="my-1">
                <strong className="text-sm" style={{ color: 'var(--color-gold)' }}>
                  {levelLabel}:{' '}
                </strong>
                <span>
                  {spellsList.map((s, i) => (
                    <span key={i}>
                      {i > 0 && ', '}
                      {typeof s === 'string' ? (
                        <TagRenderer text={s} onTagClick={onTagClick} />
                      ) : (
                        String(s)
                      )}
                    </span>
                  ))}
                </span>
              </div>
            );
          })}
          {footerEntries.length > 0 && (
            <EntryRenderer entries={footerEntries} depth={depth + 1} onTagClick={onTagClick} />
          )}
        </div>
      );
    }

    // ── Dice ─────────────────────────────────────────────────────────────
    case 'dice': {
      const toRoll = e['toRoll'] as Array<{ number: number; faces: number }> | undefined;
      if (toRoll) {
        const label = toRoll.map(r => `${r.number}d${r.faces}`).join('+');
        return (
          <span key={key} className="inline font-semibold" style={{ color: 'var(--color-gold)' }}>
            {label}
          </span>
        );
      }
      return null;
    }

    // ── Bonus / BonusSpeed ───────────────────────────────────────────────
    case 'bonus':
    case 'bonusSpeed': {
      const value = e['value'] as number | undefined;
      if (value !== undefined) {
        return (
          <span key={key} className="inline font-semibold" style={{ color: 'var(--color-gold)' }}>
            {value > 0 ? `+${value}` : String(value)}
          </span>
        );
      }
      return null;
    }

    // ── Link ─────────────────────────────────────────────────────────────
    case 'link': {
      const text = e['text'] as string | undefined;
      const href = e['href'] as Record<string, unknown> | string | undefined;
      const url = typeof href === 'string' ? href : (href?.['path'] as string | undefined);
      return (
        <a
          key={key}
          href={url ?? '#'}
          className="underline underline-offset-2 transition-colors"
          style={{
            color: 'var(--color-primary)',
          }}
          target="_blank"
          rel="noopener noreferrer"
        >
          {text ? <TagRenderer text={text} onTagClick={onTagClick} /> : 'link'}
        </a>
      );
    }

    // ── Ability Generic ──────────────────────────────────────────────────
    case 'abilityGeneric': {
      const name = e['name'] as string | undefined;
      const text = e['text'] as string | undefined;
      const subEntries = (e['entries'] as unknown[] | undefined) ?? [];
      return (
        <div
          key={key}
          className="my-2 rounded border px-3 py-2 text-center text-sm"
          style={{
            borderColor: 'var(--color-border)',
            backgroundColor: 'var(--color-surface-alt)',
            color: 'var(--color-text)',
          }}
        >
          {name && (
            <strong style={{ color: 'var(--color-gold)' }}>{name}: </strong>
          )}
          {text && <TagRenderer text={text} onTagClick={onTagClick} />}
          {subEntries.length > 0 && (
            <EntryRenderer entries={subEntries} depth={depth + 1} onTagClick={onTagClick} />
          )}
        </div>
      );
    }

    // ── Skip types ───────────────────────────────────────────────────────
    case 'refClassFeature':
    case 'refSubclassFeature':
    case 'refOptionalfeature':
    case 'image':
    case 'gallery':
    case 'hr':
    case 'flowchart':
    case 'flowBlock':
    case 'statblock':
    case 'statblockInline':
      return null;

    // ── Default fallback ─────────────────────────────────────────────────
    default: {
      // Try to extract nested entries, items, or text
      if (e['entries'] && Array.isArray(e['entries'])) {
        const name = e['name'] as string | undefined;
        return (
          <div key={key} className="mb-1">
            {name && <SectionHeader name={name} depth={depth} />}
            <EntryRenderer
              entries={e['entries'] as unknown[]}
              depth={depth + 1}
              onTagClick={onTagClick}
            />
          </div>
        );
      }
      if (e['items'] && Array.isArray(e['items'])) {
        return (
          <EntryRenderer
            key={key}
            entries={e['items'] as unknown[]}
            depth={depth + 1}
            onTagClick={onTagClick}
          />
        );
      }
      if (typeof e['text'] === 'string') {
        return <TextBlock text={e['text'] as string} onTagClick={onTagClick} keyProp={key} />;
      }
      return null;
    }
  }
}

// ── Public component ────────────────────────────────────────────────────────

/**
 * Recursively renders a 5etools entries[] array as rich, styled HTML.
 *
 * Usage:
 * ```tsx
 * <EntryRenderer
 *   entries={spell.entries}
 *   onTagClick={(tag, name) => console.log(tag, name)}
 * />
 * ```
 */
export function EntryRenderer({ entries, depth = 0, className, onTagClick }: EntryRendererProps) {
  if (!entries || !Array.isArray(entries) || entries.length === 0) return null;

  return (
    <div className={className ?? 'space-y-1'}>
      {entries.map((entry, i) => renderEntry(entry, depth, onTagClick, i))}
    </div>
  );
}
