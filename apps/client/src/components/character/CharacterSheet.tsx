// ---------------------------------------------------------------------------
// CharacterSheet — view / edit mode character display — Milestone 1
// ---------------------------------------------------------------------------

import { useState } from 'react';
import {
  ABILITY_NAMES,
  ABILITY_LABELS,
  abilityModifier,
} from '@baldur/shared';
import type {
  Character,
  CharacterAbilityScores,
  CharacterClass,
  UpdateCharacterInput,
} from '../../types';
import { useUpdateCharacter } from '../../hooks/useCharacters';
import { formatModifier } from '../../utils/format';
import { ApiRequestError } from '../../services/api';

interface CharacterSheetProps {
  character: Character;
  abilityScores: CharacterAbilityScores;
  classes: CharacterClass[];
}

export function CharacterSheet({
  character,
  abilityScores,
  classes,
}: CharacterSheetProps) {
  const updateMutation = useUpdateCharacter();
  const [editing, setEditing] = useState(false);

  // Editable fields
  const [name, setName] = useState(character.name);
  const [hitPointsCurrent, setHitPointsCurrent] = useState(
    character.hitPointsCurrent,
  );
  const [hitPointsMax, setHitPointsMax] = useState(character.hitPointsMax);
  const [armorClass, setArmorClass] = useState(character.armorClass);
  const [notes, setNotes] = useState(character.notes ?? '');

  const handleSave = async () => {
    const input: UpdateCharacterInput = {};
    if (name !== character.name) input.name = name;
    if (hitPointsCurrent !== character.hitPointsCurrent)
      input.hitPointsCurrent = hitPointsCurrent;
    if (hitPointsMax !== character.hitPointsMax)
      input.hitPointsMax = hitPointsMax;
    if (armorClass !== character.armorClass) input.armorClass = armorClass;
    if (notes !== (character.notes ?? ''))
      input.notes = notes || undefined;

    if (Object.keys(input).length > 0) {
      try {
        await updateMutation.mutateAsync({ id: character.id, input });
      } catch {
        // error captured
      }
    }
    setEditing(false);
  };

  const errorMessage =
    updateMutation.error instanceof ApiRequestError
      ? updateMutation.error.message
      : null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          {editing ? (
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mb-1 rounded border border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-1 text-xl font-bold outline-none focus:border-[var(--color-primary)]"
            />
          ) : (
            <h1 className="text-2xl font-bold">{character.name}</h1>
          )}
          <div className="flex gap-2 text-sm text-[var(--color-text-muted)]">
            {character.race && <span>{character.race}</span>}
            {character.subrace && <span>({character.subrace})</span>}
            {classes.length > 0 && (
              <span>
                ·{' '}
                {classes
                  .map(
                    (c) => `${c.className}${c.level > 1 ? ` ${c.level}` : ''}`,
                  )
                  .join(' / ')}
              </span>
            )}
          </div>
          <div className="text-sm text-[var(--color-text-muted)]">
            Level {character.level} · {character.experiencePoints} XP
          </div>
        </div>

        <div className="flex gap-2">
          {editing ? (
            <>
              <button
                onClick={handleSave}
                disabled={updateMutation.isPending}
                className="rounded-md bg-[var(--color-primary)] px-3 py-1.5 text-sm font-medium text-white transition hover:bg-[var(--color-primary-hover)] disabled:opacity-50"
              >
                {updateMutation.isPending ? 'Saving…' : 'Save'}
              </button>
              <button
                onClick={() => setEditing(false)}
                className="rounded-md border border-[var(--color-border)] px-3 py-1.5 text-sm transition hover:bg-[var(--color-surface-alt)]"
              >
                Cancel
              </button>
            </>
          ) : (
            <button
              onClick={() => setEditing(true)}
              className="rounded-md border border-[var(--color-border)] px-3 py-1.5 text-sm transition hover:bg-[var(--color-surface-alt)]"
            >
              Edit
            </button>
          )}
        </div>
      </div>

      {errorMessage && (
        <div className="rounded-md bg-red-900/50 px-4 py-3 text-sm text-red-300">
          {errorMessage}
        </div>
      )}

      {/* Combat stats */}
      <div className="grid grid-cols-3 gap-4 sm:grid-cols-5">
        <StatBox
          label="HP"
          editing={editing}
          value={hitPointsCurrent}
          secondaryValue={hitPointsMax}
          onChange={setHitPointsCurrent}
          onSecondaryChange={setHitPointsMax}
          display={`${character.hitPointsCurrent} / ${character.hitPointsMax}`}
        />
        <StatBox
          label="AC"
          editing={editing}
          value={armorClass}
          onChange={setArmorClass}
          display={String(character.armorClass)}
        />
        <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3 text-center">
          <div className="text-xs text-[var(--color-text-muted)]">Speed</div>
          <div className="text-lg font-bold">{character.speed.walk} ft</div>
        </div>
        <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3 text-center">
          <div className="text-xs text-[var(--color-text-muted)]">
            Initiative
          </div>
          <div className="text-lg font-bold">
            {formatModifier(character.initiativeBonus)}
          </div>
        </div>
        <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3 text-center">
          <div className="text-xs text-[var(--color-text-muted)]">
            Proficiency
          </div>
          <div className="text-lg font-bold">
            {formatModifier(character.proficiencyBonus)}
          </div>
        </div>
      </div>

      {/* Ability scores */}
      <div>
        <h2 className="mb-3 text-lg font-semibold">Ability Scores</h2>
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
          {ABILITY_NAMES.map((ability) => {
            const score = abilityScores[ability];
            const mod = abilityModifier(score);
            return (
              <div
                key={ability}
                className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3 text-center"
              >
                <div className="text-xs font-medium text-[var(--color-text-muted)]">
                  {ABILITY_LABELS[ability]}
                </div>
                <div className="text-2xl font-bold">{score}</div>
                <div className="text-sm text-[var(--color-primary)]">
                  {formatModifier(mod)}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Notes */}
      <div>
        <h2 className="mb-2 text-lg font-semibold">Notes</h2>
        {editing ? (
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={4}
            className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-sm outline-none focus:border-[var(--color-primary)]"
          />
        ) : (
          <p className="whitespace-pre-wrap text-sm text-[var(--color-text-muted)]">
            {character.notes || 'No notes yet.'}
          </p>
        )}
      </div>
    </div>
  );
}

// ── Helper sub-component ─────────────────────────────────────────────────

function StatBox({
  label,
  editing,
  value,
  secondaryValue,
  onChange,
  onSecondaryChange,
  display,
}: {
  label: string;
  editing: boolean;
  value: number;
  secondaryValue?: number;
  onChange: (n: number) => void;
  onSecondaryChange?: (n: number) => void;
  display: string;
}) {
  return (
    <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3 text-center">
      <div className="text-xs text-[var(--color-text-muted)]">{label}</div>
      {editing ? (
        <div className="flex items-center justify-center gap-1">
          <input
            type="number"
            value={value}
            onChange={(e) => onChange(Number(e.target.value))}
            className="w-14 rounded border border-[var(--color-border)] bg-[var(--color-bg)] px-1 py-0.5 text-center text-sm outline-none"
          />
          {secondaryValue !== undefined && onSecondaryChange && (
            <>
              <span>/</span>
              <input
                type="number"
                value={secondaryValue}
                onChange={(e) => onSecondaryChange(Number(e.target.value))}
                className="w-14 rounded border border-[var(--color-border)] bg-[var(--color-bg)] px-1 py-0.5 text-center text-sm outline-none"
              />
            </>
          )}
        </div>
      ) : (
        <div className="text-lg font-bold">{display}</div>
      )}
    </div>
  );
}
