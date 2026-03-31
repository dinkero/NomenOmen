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
      <p className="text-sm text-[var(--color-text-muted)]">
        No characters yet. Create your first adventurer!
      </p>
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
