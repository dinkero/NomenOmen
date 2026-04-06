// ---------------------------------------------------------------------------
// CharacterCard — fantasy-styled character card
// ---------------------------------------------------------------------------

import { Link } from 'react-router';
import type { Character } from '../../types';
import { CharacterAvatar } from './CharacterAvatar';

interface CharacterCardProps {
  character: Character;
}

export function CharacterCard({ character }: CharacterCardProps) {
  return (
    <Link
      to={`/characters/${character.id}`}
      className="fantasy-card"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.875rem',
        padding: '0.875rem 1.125rem',
        textDecoration: 'none',
        color: 'inherit',
      }}
    >
      {/* Portrait with glow ring on hover */}
      <div
        style={{
          position: 'relative',
          flexShrink: 0,
        }}
      >
        <div
          style={{
            position: 'absolute',
            inset: '-3px',
            borderRadius: '50%',
            border: '1px solid rgba(124,92,191,0.3)',
            animation: 'rune-spin 12s linear infinite',
          }}
          aria-hidden
        />
        <CharacterAvatar name={character.name} portraitUrl={character.portraitUrl} size="sm" />
      </div>

      {/* Info */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <h3
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: '0.9rem',
            fontWeight: 600,
            letterSpacing: '0.04em',
            marginBottom: '0.2rem',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {character.name}
        </h3>
        <div
          style={{
            display: 'flex',
            gap: '0.5rem',
            fontSize: '0.72rem',
            color: 'var(--color-text-muted)',
            fontFamily: 'var(--font-display)',
            letterSpacing: '0.04em',
            marginBottom: '0.3rem',
          }}
        >
          {character.race && <span>{character.race}</span>}
          <span style={{ opacity: 0.4 }}>✦</span>
          <span>Level {character.level}</span>
        </div>

        {/* Stat pills */}
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <span
            style={{
              fontSize: '0.68rem',
              padding: '0.1rem 0.4rem',
              borderRadius: '3px',
              background: 'rgba(61,184,122,0.1)',
              color: 'var(--color-success)',
              border: '1px solid rgba(61,184,122,0.2)',
              fontFamily: 'var(--font-display)',
              letterSpacing: '0.04em',
            }}
          >
            HP {character.hitPointsCurrent}/{character.hitPointsMax}
          </span>
          <span
            style={{
              fontSize: '0.68rem',
              padding: '0.1rem 0.4rem',
              borderRadius: '3px',
              background: 'rgba(124,92,191,0.1)',
              color: 'var(--color-primary-hover)',
              border: '1px solid rgba(124,92,191,0.2)',
              fontFamily: 'var(--font-display)',
              letterSpacing: '0.04em',
            }}
          >
            AC {character.armorClass}
          </span>
        </div>
      </div>

      {/* Arrow indicator */}
      <div
        style={{
          fontSize: '12px',
          color: 'var(--color-text-dim)',
          flexShrink: 0,
          transition: 'color 0.2s ease, transform 0.2s ease',
        }}
      >
        ›
      </div>
    </Link>
  );
}
