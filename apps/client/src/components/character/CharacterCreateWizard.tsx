// ---------------------------------------------------------------------------
// CharacterCreateWizard — basic creation form — Milestone 1
// Name, race, class, ability scores.
// ---------------------------------------------------------------------------

import { useState } from 'react';
import { useNavigate } from 'react-router';
import {
  RACE_NAMES,
  CLASS_NAMES,
  ABILITY_NAMES,
  ABILITY_LABELS,
  DEFAULT_ABILITY_SCORE,
  MIN_ABILITY_SCORE,
  MAX_ABILITY_SCORE,
  createCharacterSchema,
} from '@baldur/shared';
import type { AbilityScoreMap } from '../../types';
import { useCreateCharacter } from '../../hooks/useCharacters';
import { ApiRequestError } from '../../services/api';

const defaultScores: AbilityScoreMap = {
  strength: DEFAULT_ABILITY_SCORE,
  dexterity: DEFAULT_ABILITY_SCORE,
  constitution: DEFAULT_ABILITY_SCORE,
  intelligence: DEFAULT_ABILITY_SCORE,
  wisdom: DEFAULT_ABILITY_SCORE,
  charisma: DEFAULT_ABILITY_SCORE,
};

export function CharacterCreateWizard() {
  const navigate = useNavigate();
  const createMutation = useCreateCharacter();

  const [name, setName] = useState('');
  const [race, setRace] = useState('');
  const [className, setClassName] = useState('');
  const [abilityScores, setAbilityScores] =
    useState<AbilityScoreMap>(defaultScores);
  const [validationErrors, setValidationErrors] = useState<
    Record<string, string>
  >({});

  const updateScore = (ability: keyof AbilityScoreMap, value: number) => {
    const clamped = Math.max(
      MIN_ABILITY_SCORE,
      Math.min(MAX_ABILITY_SCORE, value),
    );
    setAbilityScores((prev) => ({ ...prev, [ability]: clamped }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationErrors({});

    const payload = {
      name,
      race: race || undefined,
      className: className || undefined,
      abilityScores,
    };

    const result = createCharacterSchema.safeParse(payload);
    if (!result.success) {
      const errs: Record<string, string> = {};
      for (const issue of result.error.issues) {
        const key = issue.path.join('.');
        if (key) errs[key] = issue.message;
      }
      setValidationErrors(errs);
      return;
    }

    try {
      const data = await createMutation.mutateAsync(result.data);
      navigate(`/characters/${data.character.id}`);
    } catch {
      // Error captured in mutation
    }
  };

  const serverMessage =
    createMutation.error instanceof ApiRequestError
      ? createMutation.error.message
      : createMutation.error
        ? 'Failed to create character'
        : null;

  return (
    <form onSubmit={handleSubmit} className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold">Create Character</h1>

      {serverMessage && (
        <div className="rounded-md bg-red-900/50 px-4 py-3 text-sm text-red-300">
          {serverMessage}
        </div>
      )}

      {/* Name */}
      <div className="flex flex-col gap-1">
        <label htmlFor="char-name" className="text-sm font-medium">
          Character Name *
        </label>
        <input
          id="char-name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--color-primary)]"
          placeholder="Tordek Ironbeard"
          required
        />
        {validationErrors['name'] && (
          <p className="text-xs text-red-400">{validationErrors['name']}</p>
        )}
      </div>

      {/* Race */}
      <div className="flex flex-col gap-1">
        <label htmlFor="char-race" className="text-sm font-medium">
          Race
        </label>
        <select
          id="char-race"
          value={race}
          onChange={(e) => setRace(e.target.value)}
          className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--color-primary)]"
        >
          <option value="">— Select race —</option>
          {RACE_NAMES.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
      </div>

      {/* Class */}
      <div className="flex flex-col gap-1">
        <label htmlFor="char-class" className="text-sm font-medium">
          Class
        </label>
        <select
          id="char-class"
          value={className}
          onChange={(e) => setClassName(e.target.value)}
          className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--color-primary)]"
        >
          <option value="">— Select class —</option>
          {CLASS_NAMES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {/* Ability Scores */}
      <div>
        <h2 className="mb-3 text-lg font-semibold">Ability Scores</h2>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {ABILITY_NAMES.map((ability) => (
            <div key={ability} className="flex flex-col gap-1">
              <label className="text-sm font-medium">
                {ABILITY_LABELS[ability]}
              </label>
              <input
                type="number"
                min={MIN_ABILITY_SCORE}
                max={MAX_ABILITY_SCORE}
                value={abilityScores[ability]}
                onChange={(e) =>
                  updateScore(ability, Number(e.target.value))
                }
                className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--color-primary)]"
              />
              {validationErrors[`abilityScores.${ability}`] && (
                <p className="text-xs text-red-400">
                  {validationErrors[`abilityScores.${ability}`]}
                </p>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Actions */}
      <div className="flex gap-3">
        <button
          type="submit"
          disabled={createMutation.isPending}
          className="rounded-md bg-[var(--color-primary)] px-6 py-2 text-sm font-medium text-white transition hover:bg-[var(--color-primary-hover)] disabled:opacity-50"
        >
          {createMutation.isPending ? 'Creating…' : 'Create Character'}
        </button>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="rounded-md border border-[var(--color-border)] px-6 py-2 text-sm transition hover:bg-[var(--color-surface-alt)]"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
