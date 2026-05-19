// ---------------------------------------------------------------------------
// SpellCard — D&D 5e spell card with school-coded theming
// ---------------------------------------------------------------------------
// A standalone, parchment-style spell card component matching the
// StatBlockClassic aesthetic. Supports full and compact display modes.
// School-based color coding provides visual identification at a glance.
// ---------------------------------------------------------------------------

import { useState } from 'react';
import './StatBlockClassic.css';

// ── Types ───────────────────────────────────────────────────────────────────

interface SpellCardProps {
  spell: {
    name: string;
    level: number;
    school: string;
    castingTime: string;
    range: string;
    components: string;
    material?: string;
    duration: string;
    concentration: boolean;
    ritual: boolean;
    description: string;
    higherLevel?: string;
    classes?: string[];
    damageTypes?: string[];
    savingThrows?: string[];
    conditions?: string[];
    source?: string;
  };
  compact?: boolean;
  onClick?: () => void;
  className?: string;
}

// ── School color mapping ────────────────────────────────────────────────────

const SCHOOL_COLORS: Record<string, { accent: string; bg: string; text: string; border: string }> = {
  abjuration:    { accent: '#4a90d9', bg: 'rgba(74, 144, 217, 0.12)', text: '#6ab0ff', border: '#4a90d9' },
  conjuration:   { accent: '#d4a017', bg: 'rgba(212, 160, 23, 0.12)', text: '#e8c44a', border: '#d4a017' },
  divination:    { accent: '#a0aab8', bg: 'rgba(160, 170, 184, 0.12)', text: '#c0cad8', border: '#a0aab8' },
  enchantment:   { accent: '#c040a0', bg: 'rgba(192, 64, 160, 0.12)', text: '#e070c0', border: '#c040a0' },
  evocation:     { accent: '#d04020', bg: 'rgba(208, 64, 32, 0.12)', text: '#f06040', border: '#d04020' },
  illusion:      { accent: '#8040c0', bg: 'rgba(128, 64, 192, 0.12)', text: '#a870e0', border: '#8040c0' },
  necromancy:    { accent: '#40a050', bg: 'rgba(64, 160, 80, 0.12)', text: '#60c870', border: '#40a050' },
  transmutation: { accent: '#c08830', bg: 'rgba(192, 136, 48, 0.12)', text: '#d8a850', border: '#c08830' },
};

const SCHOOL_ICONS: Record<string, string> = {
  abjuration:    '\u{1F6E1}', // shield
  conjuration:   '\u{2728}',  // sparkles
  divination:    '\u{1F441}', // eye
  enchantment:   '\u{1F4AB}', // dizzy
  evocation:     '\u{1F525}', // fire
  illusion:      '\u{1F300}', // cyclone
  necromancy:    '\u{1F480}', // skull
  transmutation: '\u{2697}',  // alembic
};

// ── Helpers ─────────────────────────────────────────────────────────────────

function getSchoolKey(school: string): string {
  return school.toLowerCase().trim();
}

const DEFAULT_SCHOOL_COLOR = { accent: '#d04020', bg: 'rgba(208, 64, 32, 0.12)', text: '#f06040', border: '#d04020' };

function getSchoolColors(school: string) {
  return SCHOOL_COLORS[getSchoolKey(school)] ?? DEFAULT_SCHOOL_COLOR;
}

function getSchoolIcon(school: string): string {
  return SCHOOL_ICONS[getSchoolKey(school)] ?? '\u{2728}';
}

function formatLevel(level: number): string {
  if (level === 0) return 'Cantrip';
  const suffix =
    level === 1 ? 'st' :
    level === 2 ? 'nd' :
    level === 3 ? 'rd' : 'th';
  return `${level}${suffix}-level`;
}

function formatSubtitle(level: number, school: string): string {
  const schoolCap = school.charAt(0).toUpperCase() + school.slice(1).toLowerCase();
  if (level === 0) return `${schoolCap} cantrip`;
  return `${formatLevel(level)} ${schoolCap}`;
}

// ── Compact Card ────────────────────────────────────────────────────────────

function SpellCardCompact({
  spell,
  onClick,
  className = '',
}: Omit<SpellCardProps, 'compact'>) {
  const colors = getSchoolColors(spell.school);
  const icon = getSchoolIcon(spell.school);

  return (
    <div
      className={`
        flex items-center gap-2.5 px-3 py-2
        rounded border cursor-pointer
        transition-all duration-150
        hover:brightness-110
        ${className}
      `}
      style={{
        background: colors.bg,
        borderColor: `${colors.border}40`,
      }}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => { if (e.key === 'Enter' || e.key === ' ') onClick(); } : undefined}
    >
      {/* School icon */}
      <span className="text-sm shrink-0" style={{ color: colors.text }}>
        {icon}
      </span>

      {/* Name */}
      <span
        className="text-sm font-semibold truncate min-w-0 flex-1"
        style={{
          fontFamily: "'Libre Baskerville', Georgia, serif",
          color: 'var(--sb-text, #58170d)',
        }}
      >
        {spell.name}
      </span>

      {/* Level & school */}
      <span
        className="text-[10px] shrink-0 whitespace-nowrap"
        style={{ color: 'var(--sb-text-body, #333)', opacity: 0.7 }}
      >
        {formatSubtitle(spell.level, spell.school)}
      </span>

      {/* Badges */}
      <div className="flex items-center gap-1 shrink-0">
        {spell.concentration && (
          <span
            className="inline-block rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider"
            style={{ background: 'rgba(128, 64, 192, 0.2)', color: '#a870e0' }}
          >
            C
          </span>
        )}
        {spell.ritual && (
          <span
            className="inline-block rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider"
            style={{ background: 'rgba(212, 160, 23, 0.2)', color: '#e8c44a' }}
          >
            R
          </span>
        )}
      </div>
    </div>
  );
}

// ── Full Card ───────────────────────────────────────────────────────────────

function SpellCardFull({
  spell,
  onClick,
  className = '',
}: Omit<SpellCardProps, 'compact'>) {
  const colors = getSchoolColors(spell.school);
  const [expanded, setExpanded] = useState(true);

  return (
    <div
      className={`stat-block ${className}`}
      style={{ cursor: onClick ? 'pointer' : undefined }}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => { if (e.key === 'Enter' || e.key === ' ') onClick(); } : undefined}
    >
      {/* Top bar — school-colored gradient */}
      <div
        style={{
          height: 5,
          borderRadius: '2px 2px 0 0',
          background: `linear-gradient(to right, ${colors.accent}, ${colors.border}80, ${colors.accent})`,
        }}
      />

      {/* Header */}
      <div className="stat-block__header" style={{ paddingBottom: '0.3rem' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem' }}>
          <h2 className="stat-block__name" style={{ flex: 1 }}>
            {spell.name}
          </h2>
          <span style={{ fontSize: '1rem', lineHeight: 1, flexShrink: 0 }}>
            {getSchoolIcon(spell.school)}
          </span>
        </div>
        <p className="stat-block__meta">
          {formatSubtitle(spell.level, spell.school)}
        </p>

        {/* Concentration / Ritual badges */}
        {(spell.concentration || spell.ritual) && (
          <div style={{ display: 'flex', gap: '0.35rem', marginTop: '0.3rem' }}>
            {spell.concentration && (
              <span
                style={{
                  display: 'inline-block',
                  borderRadius: 3,
                  padding: '0.15rem 0.45rem',
                  fontSize: '0.62rem',
                  fontWeight: 700,
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                  background: 'rgba(128, 64, 192, 0.15)',
                  color: '#8040c0',
                  border: '1px solid rgba(128, 64, 192, 0.3)',
                }}
              >
                Concentration
              </span>
            )}
            {spell.ritual && (
              <span
                style={{
                  display: 'inline-block',
                  borderRadius: 3,
                  padding: '0.15rem 0.45rem',
                  fontSize: '0.62rem',
                  fontWeight: 700,
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                  background: 'rgba(212, 160, 23, 0.15)',
                  color: '#c09820',
                  border: '1px solid rgba(212, 160, 23, 0.3)',
                }}
              >
                Ritual
              </span>
            )}
          </div>
        )}
      </div>

      <div className="stat-block__separator" />

      {/* Stat row */}
      <div className="stat-block__property-block">
        <div className="stat-block__property">
          <span className="stat-block__property-name">Casting Time</span>{' '}
          <span className="stat-block__property-value">{spell.castingTime}</span>
        </div>
        <div className="stat-block__property">
          <span className="stat-block__property-name">Range</span>{' '}
          <span className="stat-block__property-value">{spell.range}</span>
        </div>
        <div className="stat-block__property">
          <span className="stat-block__property-name">Components</span>{' '}
          <span className="stat-block__property-value">
            {spell.components}
            {spell.material ? ` (${spell.material})` : ''}
          </span>
        </div>
        <div className="stat-block__property">
          <span className="stat-block__property-name">Duration</span>{' '}
          <span className="stat-block__property-value">
            {spell.concentration ? 'Concentration, ' : ''}
            {spell.duration}
          </span>
        </div>
      </div>

      <div className="stat-block__separator" />

      {/* Description */}
      <div className="stat-block__section">
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); setExpanded(!expanded); }}
          style={{
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            fontFamily: "'Libre Baskerville', Georgia, serif",
            fontSize: '0.72rem',
            fontWeight: 700,
            color: 'var(--sb-red-dark, #58170d)',
            padding: 0,
            display: 'flex',
            alignItems: 'center',
            gap: '0.3rem',
            marginBottom: expanded ? '0.25rem' : 0,
          }}
        >
          <span style={{
            display: 'inline-block',
            transform: expanded ? 'rotate(90deg)' : 'rotate(0deg)',
            transition: 'transform 0.15s ease',
            fontSize: '0.6rem',
          }}>
            \u25B6
          </span>
          Description
        </button>
        {expanded && (
          <>
            {spell.description.split('\n').filter(Boolean).map((paragraph, i) => (
              <div key={i} className="stat-block__trait">
                <span className="stat-block__trait-text">{paragraph}</span>
              </div>
            ))}
          </>
        )}
      </div>

      {/* At Higher Levels */}
      {spell.higherLevel && (
        <>
          <div className="stat-block__separator" />
          <div className="stat-block__section">
            <div className="stat-block__trait">
              <span className="stat-block__trait-name">At Higher Levels.</span>{' '}
              <span className="stat-block__trait-text">{spell.higherLevel}</span>
            </div>
          </div>
        </>
      )}

      {/* Tags: damage types, saving throws, conditions */}
      {((spell.damageTypes?.length ?? 0) > 0 ||
        (spell.savingThrows?.length ?? 0) > 0 ||
        (spell.conditions?.length ?? 0) > 0) && (
        <>
          <div className="stat-block__separator" />
          <div className="stat-block__property-block" style={{ paddingBottom: '0.25rem' }}>
            {(spell.damageTypes?.length ?? 0) > 0 && (
              <div className="stat-block__property">
                <span className="stat-block__property-name">Damage</span>{' '}
                <span className="stat-block__property-value">
                  {spell.damageTypes!.join(', ')}
                </span>
              </div>
            )}
            {(spell.savingThrows?.length ?? 0) > 0 && (
              <div className="stat-block__property">
                <span className="stat-block__property-name">Saving Throw</span>{' '}
                <span className="stat-block__property-value">
                  {spell.savingThrows!.join(', ')}
                </span>
              </div>
            )}
            {(spell.conditions?.length ?? 0) > 0 && (
              <div className="stat-block__property">
                <span className="stat-block__property-name">Conditions</span>{' '}
                <span className="stat-block__property-value">
                  {spell.conditions!.join(', ')}
                </span>
              </div>
            )}
          </div>
        </>
      )}

      {/* Class list */}
      {(spell.classes?.length ?? 0) > 0 && (
        <>
          <div className="stat-block__separator" />
          <div style={{ padding: '0.2rem 0.75rem 0.35rem', display: 'flex', flexWrap: 'wrap', gap: '0.25rem' }}>
            {spell.classes!.map((cls) => (
              <span
                key={cls}
                style={{
                  display: 'inline-block',
                  borderRadius: 3,
                  padding: '0.1rem 0.4rem',
                  fontSize: '0.6rem',
                  fontFamily: "'Libre Baskerville', Georgia, serif",
                  fontWeight: 400,
                  fontStyle: 'italic',
                  color: 'var(--sb-text-body, #333)',
                  background: 'var(--sb-bg-alt, #f8e8c8)',
                  border: '1px solid var(--sb-border, #e69a28)',
                  opacity: 0.85,
                }}
              >
                {cls}
              </span>
            ))}
          </div>
        </>
      )}

      {/* Source */}
      {spell.source && (
        <div style={{ padding: '0 0.75rem 0.15rem', opacity: 0.55, fontSize: '0.6rem', fontStyle: 'italic' }}>
          {spell.source}
        </div>
      )}

      {/* Bottom bar — school-colored */}
      <div
        style={{
          height: 5,
          borderRadius: '0 0 2px 2px',
          background: `linear-gradient(to right, ${colors.accent}, ${colors.border}80, ${colors.accent})`,
        }}
      />
    </div>
  );
}

// ── Export ───────────────────────────────────────────────────────────────────

export function SpellCard({ spell, compact = false, onClick, className }: SpellCardProps) {
  if (compact) {
    return <SpellCardCompact spell={spell} onClick={onClick} className={className} />;
  }
  return <SpellCardFull spell={spell} onClick={onClick} className={className} />;
}
