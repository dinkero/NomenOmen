// ---------------------------------------------------------------------------
// CharacterCard — redesigned: tall card with portrait, HP bar, stat chips
// ---------------------------------------------------------------------------

import { Link } from 'react-router';
import type { Character } from '../../types';
import { CharacterAvatar } from './CharacterAvatar';

interface CharacterCardProps {
  character: Character;
}

const ACCENT_COLORS = ['#7c5cbf', '#c9a84c', '#3db87a', '#e05252', '#3d8bbf'];

function raceAccent(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) | 0;
  return ACCENT_COLORS[Math.abs(hash) % ACCENT_COLORS.length] ?? '#7c5cbf';
}

export function CharacterCard({ character }: CharacterCardProps) {
  const accent = raceAccent(character.name);
  const hpPct = character.hitPointsMax > 0
    ? Math.max(0, Math.min(100, (character.hitPointsCurrent / character.hitPointsMax) * 100))
    : 0;
  const hpColor =
    hpPct > 60 ? 'var(--color-success)' :
    hpPct > 30 ? 'var(--color-warning)' :
    'var(--color-danger)';

  return (
    <Link
      to={`/characters/${character.id}`}
      className="char-card-big"
      style={{
        display: 'block',
        textDecoration: 'none',
        color: 'inherit',
      }}
    >
      <div
        style={{
          position: 'relative',
          background: `linear-gradient(160deg, var(--color-surface) 0%, var(--color-surface-alt) 100%)`,
          border: `1px solid var(--color-border)`,
          borderRadius: 12,
          overflow: 'hidden',
          transition: 'border-color 0.3s ease, box-shadow 0.3s ease, transform 0.3s ease',
        }}
        className="character-card-hover"
      >
        {/* Accent top stripe */}
        <div
          style={{
            height: 3,
            background: `linear-gradient(90deg, ${accent}, transparent 70%)`,
          }}
        />

        {/* Content */}
        <div style={{ padding: '1.25rem 1.5rem' }}>
          {/* Avatar + name row */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1.125rem' }}>
            {/* Portrait with spinning ring */}
            <div style={{ position: 'relative', flexShrink: 0 }}>
              <div
                aria-hidden
                style={{
                  position: 'absolute',
                  inset: -4,
                  borderRadius: '50%',
                  border: `1px solid ${accent}50`,
                  animation: 'rune-spin 12s linear infinite',
                }}
              />
              <CharacterAvatar
                name={character.name}
                portraitUrl={character.portraitUrl}
                size="sm"
              />
            </div>

            {/* Name + race/class */}
            <div style={{ flex: 1, minWidth: 0 }}>
              <h3
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: '1rem',
                  fontWeight: 600,
                  letterSpacing: '0.06em',
                  color: 'var(--color-text)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  marginBottom: '0.25rem',
                }}
              >
                {character.name}
              </h3>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  fontSize: '0.75rem',
                  color: 'var(--color-text-dim)',
                  fontFamily: 'var(--font-display)',
                  letterSpacing: '0.04em',
                }}
              >
                {character.race && (
                  <span style={{ color: 'var(--color-text-muted)' }}>{character.race}</span>
                )}
                {character.race && (
                  <span style={{ opacity: 0.3, fontSize: '0.45rem' }}>◆</span>
                )}
                <span style={{ color: accent, opacity: 0.85 }}>Lv {character.level}</span>
              </div>
            </div>

            {/* Level badge */}
            <div
              style={{
                flexShrink: 0,
                width: 36,
                height: 36,
                borderRadius: '50%',
                background: `${accent}18`,
                border: `1px solid ${accent}45`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexDirection: 'column',
              }}
            >
              <span
                style={{
                  fontSize: '0.88rem',
                  fontFamily: 'var(--font-display)',
                  fontWeight: 700,
                  color: accent,
                  lineHeight: 1,
                }}
              >
                {character.level}
              </span>
            </div>
          </div>

          {/* HP bar */}
          <div style={{ marginBottom: '1rem' }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '0.35rem',
              }}
            >
              <span
                style={{
                  fontSize: '0.65rem',
                  fontFamily: 'var(--font-display)',
                  letterSpacing: '0.1em',
                  color: 'var(--color-text-dim)',
                  textTransform: 'uppercase',
                }}
              >
                Hit Points
              </span>
              <span
                style={{
                  fontSize: '0.72rem',
                  fontFamily: 'var(--font-display)',
                  letterSpacing: '0.04em',
                  color: hpColor,
                }}
              >
                {character.hitPointsCurrent} / {character.hitPointsMax}
              </span>
            </div>
            {/* Track */}
            <div
              style={{
                height: 4,
                borderRadius: 999,
                background: 'rgba(255,255,255,0.05)',
                overflow: 'hidden',
              }}
            >
              <div
                className="hp-bar-fill"
                style={{
                  height: '100%',
                  width: `${hpPct}%`,
                  borderRadius: 999,
                  background: `linear-gradient(90deg, ${hpColor}, ${hpColor}99)`,
                  boxShadow: `0 0 8px ${hpColor}80`,
                  animationDelay: '0.5s',
                  transition: 'width 0.6s ease',
                }}
              />
            </div>
          </div>

          {/* Stats row */}
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <span
              style={{
                fontSize: '0.7rem',
                padding: '0.2rem 0.6rem',
                borderRadius: 6,
                background: 'rgba(61,184,122,0.08)',
                color: 'var(--color-success)',
                border: '1px solid rgba(61,184,122,0.2)',
                fontFamily: 'var(--font-display)',
                letterSpacing: '0.05em',
                whiteSpace: 'nowrap',
              }}
            >
              AC {character.armorClass}
            </span>
            {character.speed != null && (
              <span
                style={{
                  fontSize: '0.7rem',
                  padding: '0.2rem 0.6rem',
                  borderRadius: 6,
                  background: `${accent}12`,
                  color: accent,
                  border: `1px solid ${accent}35`,
                  fontFamily: 'var(--font-display)',
                  letterSpacing: '0.05em',
                  whiteSpace: 'nowrap',
                }}
              >
                {typeof character.speed === 'object'
                  ? `${(character.speed as { walk?: number }).walk ?? 30} ft`
                  : `${character.speed} ft`}
              </span>
            )}
          </div>
        </div>

        {/* Hover arrow */}
        <div
          style={{
            position: 'absolute',
            bottom: 14,
            right: 16,
            opacity: 0,
            transition: 'opacity 0.2s ease',
          }}
          className="char-card-arrow"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke={accent}
            strokeWidth="2"
          >
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </div>

        {/* Big decorative glyph bg */}
        <div
          aria-hidden
          style={{
            position: 'absolute',
            bottom: 8,
            right: 14,
            fontSize: '4rem',
            color: accent,
            opacity: 0.025,
            fontFamily: 'var(--font-display)',
            lineHeight: 1,
            pointerEvents: 'none',
            userSelect: 'none',
          }}
        >
          ✦
        </div>
      </div>
    </Link>
  );
}
