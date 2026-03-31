// ---------------------------------------------------------------------------
// CharacterPage — full character sheet — Milestone 1
// ---------------------------------------------------------------------------

import { useParams, useNavigate, Link } from 'react-router';
import { useCharacter, useDeleteCharacter } from '../hooks/useCharacters';
import { CharacterSheet } from '../components/character/CharacterSheet';

export function CharacterPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const characterQuery = useCharacter(id!);
  const deleteMutation = useDeleteCharacter();

  if (characterQuery.isLoading) {
    return <p className="text-sm text-[var(--color-text-muted)]">Loading…</p>;
  }

  if (characterQuery.error || !characterQuery.data) {
    return (
      <p className="text-sm text-red-400">
        Failed to load character.{' '}
        <Link to="/" className="underline">
          Back to dashboard
        </Link>
      </p>
    );
  }

  const { character, abilityScores, classes } = characterQuery.data;

  const handleDelete = async () => {
    if (!confirm('Are you sure you want to delete this character?')) return;
    await deleteMutation.mutateAsync(character.id);
    navigate('/');
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Link
          to="/"
          className="text-sm text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
        >
          ← Back to Dashboard
        </Link>
        <button
          onClick={handleDelete}
          disabled={deleteMutation.isPending}
          className="rounded-md bg-[var(--color-danger)] px-3 py-1.5 text-sm font-medium text-white transition hover:bg-[var(--color-danger-hover)] disabled:opacity-50"
        >
          {deleteMutation.isPending ? 'Deleting…' : 'Delete Character'}
        </button>
      </div>

      <CharacterSheet
        character={character}
        abilityScores={abilityScores}
        classes={classes}
      />
    </div>
  );
}
