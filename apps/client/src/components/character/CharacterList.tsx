// ---------------------------------------------------------------------------
// CharacterList — redesigned: responsive grid with stagger animation
// ---------------------------------------------------------------------------

import { Link } from 'react-router';
import type { Character } from '../../types';
import { CharacterCard } from './CharacterCard';

interface CharacterListProps {
  characters: Character[];
}

export function CharacterList({ characters }: CharacterListProps) {
  if (characters.length === 0) {
    return (
      <div
        className="animate-reveal-up"
        style={{
          padding: '3.5rem 2rem',
          textAlign: 'center',
          border: '1px dashed rgba(201,168,76,0.18)',
          borderRadius: '12px',
          background: 'rgba(201,168,76,0.02)',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        {/* Corner marks */}
        {[
          { top: 10, left: 10 },
          { top: 10, right: 10 },
          { bottom: 10, left: 10 },
          { bottom: 10, right: 10 },
        ].map((pos, i) => (
          <span
            key={i}
            aria-hidden
            style={{
              position: 'absolute',
              width: 10,
              height: 10,
              border: '1px solid rgba(201,168,76,0.2)',
              borderRadius: 1,
              ...pos,
            }}
          />
        ))}

        {/* Icon circle */}
        <div
          style={{
            position: 'relative',
            width: 64,
            height: 64,
            margin: '0 auto 1.5rem',
          }}
        >
          <div
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: '50%',
              border: '1px solid rgba(201,168,76,0.2)',
              animation: 'rune-spin 16s linear infinite',
            }}
          />
          <div
            style={{
              position: 'absolute',
              inset: 10,
              borderRadius: '50%',
              border: '1px dashed rgba(124,92,191,0.15)',
              animation: 'rune-spin 10s linear infinite reverse',
            }}
          />
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="var(--color-gold)"
              strokeWidth="1.5"
              opacity={0.4}
            >
              <circle cx="12" cy="8" r="4" />
              <path d="M6 20v-2a6 6 0 0112 0v2" />
            </svg>
          </div>
        </div>

        <p
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: '0.9rem',
            letterSpacing: '0.07em',
            color: 'var(--color-text-muted)',
            marginBottom: '0.5rem',
          }}
        >
          No champions yet
        </p>
        <p
          style={{
            fontFamily: 'var(--font-body)',
            fontSize: '0.95rem',
            color: 'var(--color-text-dim)',
            fontStyle: 'italic',
            marginBottom: '1.75rem',
          }}
        >
          Every legend begins with a single hero
        </p>

        <Link to="/characters/new" style={{ textDecoration: 'none' }}>
          <button
            className="btn-fantasy-gold-lg"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}
          >
            <span style={{ fontSize: '0.9rem' }}>✦</span>
            Forge your first adventurer
          </button>
        </Link>
      </div>
    );
  }

  return (
    <div
      style={{
        display: 'grid',
        gap: '1.25rem',
        gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
      }}
    >
      {characters.map((c, i) => (
        <div
          key={c.id}
          className="animate-reveal-up"
          style={{ animationDelay: `${0.45 + i * 0.08}s` }}
        >
          <CharacterCard character={c} />
        </div>
      ))}
    </div>
  );
}
