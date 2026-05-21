// ---------------------------------------------------------------------------
// CharacterPage — fantasy-styled character detail page
// ---------------------------------------------------------------------------

import { useParams, useNavigate, Link } from 'react-router';
import { useDeleteCharacter, useFullCharacter } from '../hooks/useCharacters';
import { useSrdSpells } from '../hooks/useSrd';
import { CharacterSheet } from '../components/character/CharacterSheet';
import type { SrdSpell } from '../types';

function RuneLoader() {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '1rem',
        padding: '4rem 0',
      }}
    >
      <div style={{ position: 'relative', width: 36, height: 36 }}>
        <div
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: '50%',
            border: '1.5px solid var(--color-primary)',
            borderTopColor: 'transparent',
            animation: 'rune-spin 1s linear infinite',
          }}
        />
        <div
          style={{
            position: 'absolute',
            inset: 6,
            borderRadius: '50%',
            border: '1px solid rgba(201,168,76,0.4)',
            borderBottomColor: 'transparent',
            animation: 'rune-spin 1.6s linear infinite reverse',
          }}
        />
      </div>
      <span
        style={{
          fontFamily: 'var(--font-display)',
          fontSize: '0.85rem',
          letterSpacing: '0.12em',
          color: 'var(--color-text-dim)',
        }}
      >
        Summoning champion…
      </span>
    </div>
  );
}

export function CharacterPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const characterQuery = useFullCharacter(id!);
  const deleteMutation = useDeleteCharacter();
  const srdSpellsQuery = useSrdSpells({ limit: 500 });

  if (characterQuery.isLoading) return <RuneLoader />;

  if (characterQuery.error || !characterQuery.data) {
    return (
      <div style={{ padding: '2rem', textAlign: 'center' }}>
        <p
          style={{
            color: 'var(--color-danger)',
            fontFamily: 'var(--font-display)',
            letterSpacing: '0.08em',
            marginBottom: '1rem',
          }}
        >
          ✕ &nbsp; Failed to load character.
        </p>
        <Link
          to="/"
          className="btn-fantasy-ghost"
          style={{ textDecoration: 'none', fontSize: '0.82rem' }}
        >
          ← Back to Hall
        </Link>
      </div>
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
    campaignId,
  } = characterQuery.data;

  const srdSpellMap: Record<string, SrdSpell> = {};
  if (srdSpellsQuery.data?.spells) {
    for (const spell of srdSpellsQuery.data.spells) {
      srdSpellMap[spell.id] = spell;
    }
  }

  const handleDelete = async () => {
    if (!confirm('Are you sure you want to delete this character?')) return;
    await deleteMutation.mutateAsync(character.id);
    navigate('/');
  };

  return (
    <div style={{ maxWidth: '72rem', margin: '0 auto' }}>
      {/* Breadcrumb + delete row */}
      <div
        className="animate-reveal-up"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '1.75rem',
          flexWrap: 'wrap',
          gap: '1rem',
        }}
      >
        <Link
          to="/"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.4rem',
            textDecoration: 'none',
            fontFamily: 'var(--font-display)',
            fontSize: '0.75rem',
            letterSpacing: '0.1em',
            color: 'var(--color-text-dim)',
            transition: 'color 0.2s ease',
          }}
          className="back-link"
        >
          ← &nbsp; The Adventurer's Hall
        </Link>
        <button
          onClick={handleDelete}
          disabled={deleteMutation.isPending}
          className="btn-fantasy-ghost"
          style={{
            fontSize: '0.78rem',
            padding: '0.5rem 1.1rem',
            borderColor: 'rgba(224,82,82,0.4)',
            color: 'var(--color-danger)',
          }}
        >
          {deleteMutation.isPending ? 'Deleting…' : '✕ Delete Character'}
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
        campaignId={campaignId}
      />
    </div>
  );
}
