// ---------------------------------------------------------------------------
// CharacterPage — full character sheet with Milestone 2 depth data
// ---------------------------------------------------------------------------

import { useParams, useNavigate, Link } from 'react-router';
import { useDeleteCharacter, useFullCharacter } from '../hooks/useCharacters';
import { CharacterSheet } from '../components/character/CharacterSheet';
import type { SrdSpell } from '../types';

export function CharacterPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const characterQuery = useFullCharacter(id!);
  const deleteMutation = useDeleteCharacter();

  if (characterQuery.isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <p className="text-sm text-[var(--color-text-muted)]">Loading character…</p>
      </div>
    );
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

  const {
    character,
    abilityScores,
    classes,
    skills,
    spells,
    spellSlots,
    resources,
    currencies,
    features,
    items,
    attacks,
    proficiencies,
  } = characterQuery.data;

  // Build a lookup map from spell ID → SRD spell data
  // The spells array contains CharacterSpell entries referencing spellId.
  // The full response doesn't include SRD spell details by default, so we
  // create an empty map here; the SpellBrowser page is where users find
  // spells to add. If srdSpell data ever comes embedded, put it here.
  const srdSpellMap: Record<string, SrdSpell> = {};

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
        skills={skills}
        spells={spells}
        srdSpellMap={srdSpellMap}
        spellSlots={spellSlots}
        resources={resources}
        currencies={currencies}
        features={features}
        items={items}
        attacks={attacks}
        proficiencies={proficiencies}
      />
    </div>
  );
}
