// ---------------------------------------------------------------------------
// CharacterList — grid of character cards — Milestone 1
// ---------------------------------------------------------------------------

import type { Character } from '../../types';
import { CharacterCard } from './CharacterCard';

interface CharacterListProps {
  characters: Character[];
}

export function CharacterList({ characters }: CharacterListProps) {
  if (characters.length === 0) {
    return (
      <div
        style={{
          padding: '1.5rem',
          textAlign: 'center',
          border: '1px dashed var(--color-border)',
          borderRadius: '8px',
          background: 'rgba(124,92,191,0.03)',
        }}
      >
        <div style={{ fontSize: '1.5rem', marginBottom: '0.5rem', opacity: 0.4 }}>✦</div>
        <p
          style={{
            fontSize: '0.82rem',
            color: 'var(--color-text-muted)',
            fontFamily: 'var(--font-display)',
            letterSpacing: '0.05em',
          }}
        >
          No champions yet. Summon your first adventurer!
        </p>
      </div>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {characters.map((c) => (
        <CharacterCard key={c.id} character={c} />
      ))}
    </div>
  );
}
