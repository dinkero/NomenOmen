// ---------------------------------------------------------------------------
// CharacterList — grid of PixelCard-styled character cards — NomenOmen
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
      <div style={{
        padding: '2.5rem 1.5rem',
        textAlign: 'center',
        border: '1px dashed var(--color-border)',
        borderRadius: 8,
        background: 'rgba(124,92,191,0.03)',
        position: 'relative',
        overflow: 'hidden',
      }}>
        {/* Faint corner marks */}
        {[{ top: 8, left: 8 }, { top: 8, right: 8 }, { bottom: 8, left: 8 }, { bottom: 8, right: 8 }].map((pos, i) => (
          <span key={i} aria-hidden style={{
            position: 'absolute',
            width: 8, height: 8,
            border: '1px solid rgba(124,92,191,0.25)',
            borderRadius: 1,
            ...pos,
          }} />
        ))}

        <div style={{
          width: 40, height: 40,
          borderRadius: '50%',
          border: '1px solid rgba(124,92,191,0.2)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          margin: '0 auto 1rem',
        }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--color-primary)" strokeWidth="1.5">
            <circle cx="12" cy="8" r="4" />
            <path d="M6 20v-2a6 6 0 0112 0v2" />
          </svg>
        </div>

        <p style={{
          fontSize: '0.78rem',
          color: 'var(--color-text-muted)',
          fontFamily: 'var(--font-display)',
          letterSpacing: '0.06em',
          margin: '0 0 1.25rem',
        }}>
          No champions yet.
        </p>

        <Link to="/characters/new" style={{ textDecoration: 'none' }}>
          <button className="btn-fantasy" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            Forge your first adventurer
          </button>
        </Link>
      </div>
    );
  }

  return (
    <div style={{
      display: 'grid',
      gap: '0.75rem',
      gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
    }}>
      {characters.map((c, i) => (
        <div
          key={c.id}
          style={{
            animation: 'fade-in-up 0.35s ease-out both',
            animationDelay: `${i * 60}ms`,
          }}
        >
          <CharacterCard character={c} />
        </div>
      ))}
    </div>
  );
}
