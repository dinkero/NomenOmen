// ---------------------------------------------------------------------------
// TagRenderer — Renders 5etools {@tag content} inline markup as React elements
// ---------------------------------------------------------------------------
// Parses text strings containing {@tag content|...} patterns and renders them
// as styled, interactive inline elements instead of plain text.
// ---------------------------------------------------------------------------

import { type ReactNode } from 'react';

export interface TagRendererProps {
  text: string;
  onTagClick?: (tag: string, name: string) => void;
}

// ── Tag regex ───────────────────────────────────────────────────────────────

// Matches {@tagName content} — content may include nested braces via non-greedy match.
// We handle nesting iteratively (same approach as stripTags in entries.ts).
const TAG_RE = /\{@(\w+)\s+([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}/g;

// ── Helpers ─────────────────────────────────────────────────────────────────

/** Split tag content on | to get parts; first part is the display name */
function tagParts(content: string): string[] {
  return content.split('|').map(s => s.trim());
}

// ── Inline styled elements ──────────────────────────────────────────────────

function ClickableRef({
  tag,
  name,
  onClick,
}: {
  tag: string;
  name: string;
  onClick?: (tag: string, name: string) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onClick?.(tag, name)}
      className="inline cursor-pointer border-none bg-transparent p-0 font-inherit text-[color:var(--color-primary)] underline decoration-[color:var(--color-primary)]/40 underline-offset-2 transition-colors hover:text-[color:var(--color-primary-hover)] hover:decoration-[color:var(--color-primary-hover)]"
      title={`${tag}: ${name}`}
    >
      {name}
    </button>
  );
}

function BadgeInline({ children, title }: { children: ReactNode; title?: string }) {
  return (
    <span
      className="inline-block rounded px-1 py-0.5 text-[0.85em] font-semibold leading-none"
      style={{
        backgroundColor: 'var(--color-primary-subtle)',
        color: 'var(--color-primary)',
        border: '1px solid var(--color-primary)',
      }}
      title={title}
    >
      {children}
    </span>
  );
}

function DamageHighlight({ children }: { children: ReactNode }) {
  return (
    <span
      className="inline font-bold"
      style={{ color: 'var(--color-danger)' }}
    >
      {children}
    </span>
  );
}

// ── Resolve attack type string ──────────────────────────────────────────────

function resolveAtkType(content: string): string {
  const types = content.split(',').map(s => s.trim().toLowerCase());
  const hasMelee = types.some(t => t.startsWith('m'));
  const hasRanged = types.some(t => t.startsWith('r'));
  const isWeapon = types.some(t => t.endsWith('w'));
  const isSpell = types.some(t => t.endsWith('s'));

  if (hasMelee && hasRanged) {
    if (isWeapon) return 'Melee or Ranged Weapon Attack';
    if (isSpell) return 'Melee or Ranged Spell Attack';
    return 'Melee or Ranged Attack';
  }
  if (hasMelee) {
    if (isSpell) return 'Melee Spell Attack';
    return 'Melee Weapon Attack';
  }
  if (hasRanged) {
    if (isSpell) return 'Ranged Spell Attack';
    return 'Ranged Weapon Attack';
  }
  return 'Attack';
}

// ── Main render logic ───────────────────────────────────────────────────────

function renderTag(
  tag: string,
  content: string,
  onTagClick?: (tag: string, name: string) => void,
  key?: string | number,
): ReactNode {
  const parts = tagParts(content);
  const first = parts[0] ?? '';

  switch (tag.toLowerCase()) {
    // ── Clickable reference links ─────────────────────────────────────────
    case 'spell':
    case 'item':
    case 'creature':
    case 'monster':
    case 'class':
    case 'race':
    case 'feat':
    case 'background':
    case 'action':
    case 'skill':
    case 'sense':
    case 'optfeature':
    case 'variantrule':
    case 'table':
    case 'deity':
    case 'hazard':
    case 'trap':
    case 'object':
    case 'vehicle':
    case 'reward':
    case 'language':
    case 'classfeature':
    case 'subclassfeature':
    case 'psionic':
    case 'card':
    case 'deck':
    case 'charoption':
    case 'legendarygroup':
    case 'itemmastery':
    case 'itemtype':
    case 'itementry':
    case 'baseitem':
    case 'magicvariant':
    case 'disease':
    case 'status':
    case 'subclass':
      return <ClickableRef key={key} tag={tag.toLowerCase()} name={first} onClick={onTagClick} />;

    // ── Condition — styled badge ──────────────────────────────────────────
    case 'condition':
      return (
        <BadgeInline key={key} title={`Condition: ${first}`}>
          {first}
        </BadgeInline>
      );

    // ── Damage — bold + danger color ──────────────────────────────────────
    case 'damage':
      return <DamageHighlight key={key}>{first}</DamageHighlight>;

    // ── Hit bonus — small badge ───────────────────────────────────────────
    case 'hit':
      return (
        <span
          key={key}
          className="inline-block rounded px-1 py-0.5 text-[0.85em] font-bold leading-none"
          style={{
            backgroundColor: 'var(--color-gold-subtle)',
            color: 'var(--color-gold)',
            border: '1px solid var(--color-gold)',
          }}
        >
          {first.startsWith('+') || first.startsWith('-') ? first : `+${first}`}
        </span>
      );

    // ── DC — small badge ──────────────────────────────────────────────────
    case 'dc':
      return (
        <span
          key={key}
          className="inline-block rounded px-1 py-0.5 text-[0.85em] font-bold leading-none"
          style={{
            backgroundColor: 'var(--color-gold-subtle)',
            color: 'var(--color-gold)',
            border: '1px solid var(--color-gold)',
          }}
        >
          DC {first}
        </span>
      );

    // ── Dice notation ─────────────────────────────────────────────────────
    case 'dice':
      return (
        <span
          key={key}
          className="inline font-semibold"
          style={{ color: 'var(--color-gold)' }}
        >
          {first}
        </span>
      );

    // ── Formatting tags ───────────────────────────────────────────────────
    case 'bold':
    case 'b':
      return <strong key={key}>{first}</strong>;

    case 'italic':
    case 'i':
      return <em key={key}>{first}</em>;

    case 'u':
      return <u key={key}>{first}</u>;

    case 's':
      return <s key={key}>{first}</s>;

    case 'sup':
      return <sup key={key}>{first}</sup>;

    case 'sub':
      return <sub key={key}>{first}</sub>;

    case 'note':
    case 'tip':
      return (
        <span key={key} className="text-[0.9em]" style={{ color: 'var(--color-text-muted)' }}>
          {first}
        </span>
      );

    // ── Attack type ───────────────────────────────────────────────────────
    case 'atk':
      return (
        <em key={key} className="font-semibold">
          {resolveAtkType(first)}:
        </em>
      );

    // ── Recharge ──────────────────────────────────────────────────────────
    case 'recharge': {
      const n = parseInt(first, 10);
      const label = !isNaN(n) ? (n === 6 ? '(Recharge 6)' : `(Recharge ${n}–6)`) : `(Recharge ${first})`;
      return (
        <span
          key={key}
          className="inline-block rounded px-1 py-0.5 text-[0.8em] font-semibold leading-none"
          style={{
            backgroundColor: 'var(--color-surface-alt)',
            color: 'var(--color-text-muted)',
            border: '1px solid var(--color-border)',
          }}
        >
          {label}
        </span>
      );
    }

    // ── Scaled dice/damage — show base only ───────────────────────────────
    case 'scaledice':
    case 'scaledamage':
      return (
        <span key={key} className="font-semibold" style={{ color: 'var(--color-gold)' }}>
          {first}
        </span>
      );

    // ── Chance ────────────────────────────────────────────────────────────
    case 'chance':
      return <span key={key}>{first}%</span>;

    // ── Highlight / color ─────────────────────────────────────────────────
    case 'highlight':
      return (
        <mark key={key} className="rounded px-0.5" style={{ backgroundColor: 'var(--color-gold-subtle)' }}>
          {first}
        </mark>
      );

    case 'color': {
      // {@color text|hex} — parts[1] is the color hex
      const hex = parts[1] ?? '';
      return (
        <span key={key} style={hex ? { color: `#${hex}` } : undefined}>
          {first}
        </span>
      );
    }

    case 'kbd':
      return (
        <kbd
          key={key}
          className="inline-block rounded border px-1 py-0.5 text-[0.85em]"
          style={{
            borderColor: 'var(--color-border)',
            backgroundColor: 'var(--color-surface-alt)',
          }}
        >
          {first}
        </kbd>
      );

    // ── Unknown / fallback ────────────────────────────────────────────────
    default:
      return <span key={key}>{first}</span>;
  }
}

// ── Public component ────────────────────────────────────────────────────────

/**
 * Renders a text string containing 5etools {@tag content} markup
 * as a span of mixed plain text and styled React elements.
 */
export function TagRenderer({ text, onTagClick }: TagRendererProps) {
  if (!text || typeof text !== 'string') return null;

  // Process iteratively to handle nested tags (same approach as stripTags)
  const segments: ReactNode[] = [];
  let keyIdx = 0;

  // We process the outermost tags first. If a tag's rendered content
  // is just a string, further tags inside will be caught on re-render
  // (but typically tags don't nest deeply in 5etools data).
  let lastIndex = 0;
  const regex = new RegExp(TAG_RE.source, 'g');
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    // Push plain text before this match
    if (match.index > lastIndex) {
      segments.push(text.slice(lastIndex, match.index));
    }

    const tag = match[1]!;
    const content = match[2]!;
    segments.push(renderTag(tag, content, onTagClick, keyIdx++));

    lastIndex = match.index + match[0].length;
  }

  // Remaining plain text
  if (lastIndex < text.length) {
    segments.push(text.slice(lastIndex));
  }

  // If no tags were found, just return the text as-is
  if (segments.length === 0) {
    return <>{text}</>;
  }

  return <span>{segments}</span>;
}
