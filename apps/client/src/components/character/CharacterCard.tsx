// ---------------------------------------------------------------------------
// CharacterCard — card display for a single character — Milestone 1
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
      className="flex items-center gap-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4 transition hover:border-[var(--color-primary)]"
    >
      <CharacterAvatar
        name={character.name}
        portraitUrl={character.portraitUrl}
        size="md"
      />
      <div className="min-w-0 flex-1">
        <h3 className="mb-0.5 truncate text-base font-semibold">{character.name}</h3>
        <div className="flex gap-2 text-xs text-[var(--color-text-muted)]">
          {character.race && <span>{character.race}</span>}
          <span>·</span>
          <span>Level {character.level}</span>
        </div>
        <div className="mt-1 flex gap-3 text-xs">
          <span>HP {character.hitPointsCurrent}/{character.hitPointsMax}</span>
          <span>AC {character.armorClass}</span>
        </div>
      </div>
    </Link>
  );
}
