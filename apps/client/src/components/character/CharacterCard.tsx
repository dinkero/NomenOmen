// ---------------------------------------------------------------------------
// CharacterCard — card display for a single character — Milestone 1
// ---------------------------------------------------------------------------

import { Link } from 'react-router';
import type { Character } from '../../types';

interface CharacterCardProps {
  character: Character;
}

export function CharacterCard({ character }: CharacterCardProps) {
  return (
    <Link
      to={`/characters/${character.id}`}
      className="block rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4 transition hover:border-[var(--color-primary)]"
    >
      <h3 className="mb-1 text-base font-semibold">{character.name}</h3>
      <div className="flex gap-2 text-xs text-[var(--color-text-muted)]">
        {character.race && <span>{character.race}</span>}
        <span>·</span>
        <span>Level {character.level}</span>
      </div>
      <div className="mt-2 flex gap-3 text-xs">
        <span>HP {character.hitPointsCurrent}/{character.hitPointsMax}</span>
        <span>AC {character.armorClass}</span>
      </div>
    </Link>
  );
}
