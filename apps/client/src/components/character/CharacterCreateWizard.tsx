// ---------------------------------------------------------------------------
// CharacterCreateWizard — 7-step guided character creation — Milestone 2
// Steps: Race → Class → Abilities → Background → Equipment → Details → Review
// ---------------------------------------------------------------------------

import { useState } from 'react';
import { useNavigate } from 'react-router';
import {
  RACE_NAMES,
  RACE_BASE_SPEED,
  CLASS_NAMES,
  CLASS_HIT_DICE,
  ABILITY_NAMES,
  ABILITY_LABELS,
  ABILITY_ABBREVIATIONS,
  DEFAULT_ABILITY_SCORE,
  MIN_ABILITY_SCORE,
  MAX_ABILITY_SCORE,
  SKILL_NAMES,
  SKILL_ABILITY,
  abilityModifier,
} from '@nomenomen/shared';
import type { AbilityScoreMap } from '../../types';
import { useCreateCharacter } from '../../hooks/useCharacters';
import { useSrdBackgrounds } from '../../hooks/useSrd';
import { ApiRequestError } from '../../services/api';
import { formatModifier } from '../../utils/format';

// ── Step meta ───────────────────────────────────────────────────────────────

const STEP_LABELS = [
  'Race',
  'Class',
  'Abilities',
  'Background',
  'Equipment',
  'Details',
  'Review',
] as const;
type StepIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6;

// ── Standard array for point-buy / standard array ────────────────────────

const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8] as const;

// ── Subraces ────────────────────────────────────────────────────────────────

const SUBRACES: Partial<Record<(typeof RACE_NAMES)[number], string[]>> = {
  Dwarf: ['Hill Dwarf', 'Mountain Dwarf'],
  Elf: ['High Elf', 'Wood Elf', 'Dark Elf (Drow)'],
  Gnome: ['Forest Gnome', 'Rock Gnome'],
  Halfling: ['Lightfoot', 'Stout'],
};

// ── Alignments ───────────────────────────────────────────────────────────────

const ALIGNMENTS = [
  'Lawful Good',
  'Neutral Good',
  'Chaotic Good',
  'Lawful Neutral',
  'True Neutral',
  'Chaotic Neutral',
  'Lawful Evil',
  'Neutral Evil',
  'Chaotic Evil',
];

// ── Backgrounds list (static fallback while the SRD API loads) ───────────────

const STATIC_BACKGROUNDS = [
  'Acolyte',
  'Charlatan',
  'Criminal',
  'Entertainer',
  'Folk Hero',
  'Guild Artisan',
  'Hermit',
  'Noble',
  'Outlander',
  'Sage',
  'Sailor',
  'Soldier',
  'Urchin',
];

// ── Wizard state ─────────────────────────────────────────────────────────────

interface WizardState {
  // Step 1 — Race
  race: string;
  subrace: string;
  // Step 2 — Class
  className: string;
  // Step 3 — Abilities
  abilityScores: AbilityScoreMap;
  abilityMethod: 'standard' | 'point_buy' | 'manual';
  standardAssignments: Partial<AbilityScoreMap>;
  // Step 4 — Background
  background: string;
  skillProficiencies: string[];
  // Step 5 — Equipment (just tracking a note; real equipment added post-creation)
  equipmentNotes: string;
  // Step 6 — Details
  name: string;
  alignment: string;
  age: string;
  height: string;
  weight: string;
  eyes: string;
  hair: string;
  skin: string;
  backstory: string;
}

const defaultState: WizardState = {
  race: '',
  subrace: '',
  className: '',
  abilityScores: {
    strength: DEFAULT_ABILITY_SCORE,
    dexterity: DEFAULT_ABILITY_SCORE,
    constitution: DEFAULT_ABILITY_SCORE,
    intelligence: DEFAULT_ABILITY_SCORE,
    wisdom: DEFAULT_ABILITY_SCORE,
    charisma: DEFAULT_ABILITY_SCORE,
  },
  abilityMethod: 'standard',
  standardAssignments: {},
  background: '',
  skillProficiencies: [],
  equipmentNotes: '',
  name: '',
  alignment: '',
  age: '',
  height: '',
  weight: '',
  eyes: '',
  hair: '',
  skin: '',
  backstory: '',
};

// ── Shared CSS helpers ────────────────────────────────────────────────────────

function inputCls() {
  return 'rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--color-primary)] w-full';
}

function cardCls(selected: boolean) {
  return `cursor-pointer rounded-lg border p-3 transition ${
    selected
      ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/10'
      : 'border-[var(--color-border)] hover:border-[var(--color-primary)]/50 hover:bg-[var(--color-surface-alt)]'
  }`;
}

function btnPrimary() {
  return 'rounded-md bg-[var(--color-primary)] px-5 py-2 text-sm font-medium text-white transition hover:bg-[var(--color-primary-hover)] disabled:opacity-50';
}

function btnSecondary() {
  return 'rounded-md border border-[var(--color-border)] px-5 py-2 text-sm transition hover:bg-[var(--color-surface-alt)]';
}

// ── Point buy constants ───────────────────────────────────────────────────────

const POINT_COSTS: Record<number, number> = {
  8: 0,
  9: 1,
  10: 2,
  11: 3,
  12: 4,
  13: 5,
  14: 7,
  15: 9,
};
const POINT_BUY_BUDGET = 27;

function pointBuyTotal(scores: AbilityScoreMap): number {
  return ABILITY_NAMES.reduce(
    (sum, ab) => sum + (POINT_COSTS[scores[ab]] ?? 0),
    0,
  );
}

// ── Main wizard component ────────────────────────────────────────────────────

export function CharacterCreateWizard() {
  const navigate = useNavigate();
  const createMutation = useCreateCharacter();
  const backgroundsQuery = useSrdBackgrounds();

  const [step, setStep] = useState<StepIndex>(0);
  const [state, setState] = useState<WizardState>(defaultState);
  const [validationError, setValidationError] = useState('');

  const update = (partial: Partial<WizardState>) =>
    setState((prev) => ({ ...prev, ...partial }));

  const serverError =
    createMutation.error instanceof ApiRequestError
      ? createMutation.error.message
      : createMutation.error
        ? 'Failed to create character'
        : null;

  // ── Validation per step ──────────────────────────────────────────────────

  const validate = (): boolean => {
    setValidationError('');
    switch (step) {
      case 0:
        if (!state.race) {
          setValidationError('Please choose a race.');
          return false;
        }
        break;
      case 1:
        if (!state.className) {
          setValidationError('Please choose a class.');
          return false;
        }
        break;
      case 3:
        if (!state.background) {
          setValidationError('Please choose a background.');
          return false;
        }
        break;
      case 6:
        if (!state.name.trim()) {
          setValidationError('Character name is required.');
          return false;
        }
        break;
    }
    return true;
  };

  const goNext = () => {
    if (!validate()) return;
    if (step < 6) setStep((s) => (s + 1) as StepIndex);
  };

  const goBack = () => {
    setValidationError('');
    if (step > 0) setStep((s) => (s - 1) as StepIndex);
  };

  // ── Final submit ─────────────────────────────────────────────────────────

  const handleSubmit = async () => {
    if (!state.name.trim()) {
      setValidationError('Character name is required.');
      return;
    }

    const finalScores =
      state.abilityMethod === 'standard'
        ? buildStandardScores(state.standardAssignments)
        : state.abilityScores;

    try {
      const data = await createMutation.mutateAsync({
        name: state.name.trim(),
        race: state.race || undefined,
        subrace: state.subrace || undefined,
        className: state.className || undefined,
        background: state.background || undefined,
        alignment: state.alignment || undefined,
        abilityScores: finalScores,
      });
      navigate(`/characters/${data.character.id}`);
    } catch {
      // error captured
    }
  };

  const stepComponent = () => {
    switch (step) {
      case 0:
        return <StepRace state={state} update={update} />;
      case 1:
        return <StepClass state={state} update={update} />;
      case 2:
        return <StepAbilities state={state} update={update} />;
      case 3:
        return (
          <StepBackground
            state={state}
            update={update}
            backgrounds={
              backgroundsQuery.data
                ? (backgroundsQuery.data.backgrounds as { name: string; id: string }[]).map(
                    (b) => b.name,
                  )
                : STATIC_BACKGROUNDS
            }
          />
        );
      case 4:
        return <StepEquipment state={state} update={update} />;
      case 5:
        return <StepDetails state={state} update={update} />;
      case 6:
        return <StepReview state={state} />;
      default:
        return null;
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Create Character</h1>
        <p className="text-sm text-[var(--color-text-muted)] mt-1">
          Step {step + 1} of 7 — {STEP_LABELS[step]}
        </p>
      </div>

      {/* Progress bar */}
      <div className="flex gap-1">
        {STEP_LABELS.map((label, i) => (
          <button
            key={i}
            onClick={() => {
              if (i < step) setStep(i as StepIndex);
            }}
            disabled={i >= step}
            className={`flex-1 h-1.5 rounded-full transition ${
              i < step
                ? 'bg-[var(--color-primary)] cursor-pointer'
                : i === step
                ? 'bg-[var(--color-primary)]/40'
                : 'bg-[var(--color-border)]'
            }`}
            title={label}
          />
        ))}
      </div>

      {/* Step indicator */}
      <div className="flex gap-1 overflow-x-auto">
        {STEP_LABELS.map((label, i) => (
          <span
            key={i}
            className={`rounded-full px-2.5 py-0.5 text-xs whitespace-nowrap transition ${
              i === step
                ? 'bg-[var(--color-primary)] text-white'
                : i < step
                ? 'bg-[var(--color-primary)]/20 text-[var(--color-primary)]'
                : 'text-[var(--color-text-muted)]'
            }`}
          >
            {i + 1}. {label}
          </span>
        ))}
      </div>

      {/* Error */}
      {(validationError || serverError) && (
        <div className="rounded-md bg-red-900/50 px-4 py-3 text-sm text-red-300">
          {validationError || serverError}
        </div>
      )}

      {/* Step content */}
      <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
        {stepComponent()}
      </div>

      {/* Navigation */}
      <div className="flex justify-between">
        {step > 0 ? (
          <button onClick={goBack} className={btnSecondary()}>
            ← Back
          </button>
        ) : (
          <button
            type="button"
            onClick={() => navigate('/')}
            className={btnSecondary()}
          >
            Cancel
          </button>
        )}

        {step < 6 ? (
          <button onClick={goNext} className={btnPrimary()}>
            Next →
          </button>
        ) : (
          <button
            onClick={handleSubmit}
            disabled={createMutation.isPending}
            className={btnPrimary()}
          >
            {createMutation.isPending ? 'Creating…' : 'Create Character ✦'}
          </button>
        )}
      </div>
    </div>
  );
}

// ── Helper to build final scores from standard array assignments ─────────────

function buildStandardScores(
  assignments: Partial<AbilityScoreMap>,
): AbilityScoreMap {
  const base: AbilityScoreMap = {
    strength: DEFAULT_ABILITY_SCORE,
    dexterity: DEFAULT_ABILITY_SCORE,
    constitution: DEFAULT_ABILITY_SCORE,
    intelligence: DEFAULT_ABILITY_SCORE,
    wisdom: DEFAULT_ABILITY_SCORE,
    charisma: DEFAULT_ABILITY_SCORE,
  };
  return { ...base, ...assignments };
}

// ── Step 1: Race ─────────────────────────────────────────────────────────────

function StepRace({
  state,
  update,
}: {
  state: WizardState;
  update: (p: Partial<WizardState>) => void;
}) {
  const subraces = state.race
    ? SUBRACES[state.race as keyof typeof SUBRACES] ?? []
    : [];

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">Choose Your Race</h2>
      <p className="text-sm text-[var(--color-text-muted)]">
        Your race grants racial traits, ability score bonuses, and other features.
      </p>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {RACE_NAMES.map((r) => (
          <button
            key={r}
            onClick={() => update({ race: r, subrace: '' })}
            className={cardCls(state.race === r)}
          >
            <div className="font-medium text-sm">{r}</div>
            <div className="text-xs text-[var(--color-text-muted)] mt-0.5">
              {RACE_BASE_SPEED[r]}ft speed
            </div>
          </button>
        ))}
      </div>

      {subraces.length > 0 && (
        <div className="mt-4">
          <label className="block text-sm font-medium mb-2">Subrace</label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {subraces.map((sr) => (
              <button
                key={sr}
                onClick={() => update({ subrace: sr })}
                className={cardCls(state.subrace === sr)}
              >
                <span className="text-sm">{sr}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Step 2: Class ────────────────────────────────────────────────────────────

const CLASS_DESCRIPTIONS: Partial<Record<(typeof CLASS_NAMES)[number], string>> = {
  Barbarian: 'Primal warrior fueled by rage. d12 hit die.',
  Bard: 'Versatile performer using magic and inspiration. d8.',
  Cleric: 'Divine spellcaster serving a deity. d8.',
  Druid: 'Nature magic-user who can shapeshift. d8.',
  Fighter: 'Master of combat techniques. d10.',
  Monk: 'Disciplined martial artist with Ki powers. d8.',
  Paladin: 'Holy warrior combining combat and divine magic. d10.',
  Ranger: 'Skilled hunter and tracker with magic. d10.',
  Rogue: 'Expert in stealth and precision strikes. d8.',
  Sorcerer: 'Innate magic from bloodline. d6.',
  Warlock: 'Power from a pact with an otherworldly patron. d8.',
  Wizard: 'Studious arcane spellcaster. d6.',
};

function StepClass({
  state,
  update,
}: {
  state: WizardState;
  update: (p: Partial<WizardState>) => void;
}) {
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">Choose Your Class</h2>
      <p className="text-sm text-[var(--color-text-muted)]">
        Your class determines your primary role, abilities, and the spells you can cast.
      </p>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {CLASS_NAMES.map((c) => (
          <button
            key={c}
            onClick={() => update({ className: c })}
            className={cardCls(state.className === c)}
          >
            <div className="font-medium text-sm">{c}</div>
            <div className="text-xs text-[var(--color-text-muted)] mt-0.5">
              {CLASS_DESCRIPTIONS[c] ?? `d${CLASS_HIT_DICE[c]} hit die`}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

// ── Step 3: Abilities ─────────────────────────────────────────────────────────

function StepAbilities({
  state,
  update,
}: {
  state: WizardState;
  update: (p: Partial<WizardState>) => void;
}) {
  const pointsSpent = pointBuyTotal(state.abilityScores);
  const pointsLeft = POINT_BUY_BUDGET - pointsSpent;

  const setScore = (ability: keyof AbilityScoreMap, value: number) => {
    const clamped = Math.max(MIN_ABILITY_SCORE, Math.min(MAX_ABILITY_SCORE, value));
    update({ abilityScores: { ...state.abilityScores, [ability]: clamped } });
  };

  // Standard array assignment
  const assignedValues = Object.values(state.standardAssignments);
  const unassignedValues = STANDARD_ARRAY.filter(
    (v) => !assignedValues.includes(v),
  );

  const setStandardAssignment = (
    ability: keyof AbilityScoreMap,
    value: number | undefined,
  ) => {
    const newAssign = { ...state.standardAssignments };
    // Remove existing assignment for this ability
    delete newAssign[ability];
    // Remove existing assignment for this value from any other ability
    if (value !== undefined) {
      for (const ab of ABILITY_NAMES) {
        if (newAssign[ab] === value) delete newAssign[ab];
      }
      newAssign[ability] = value;
    }
    update({ standardAssignments: newAssign });
  };

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">Ability Scores</h2>

      {/* Method selector */}
      <div className="flex gap-2">
        {(['standard', 'point_buy', 'manual'] as const).map((m) => (
          <button
            key={m}
            onClick={() => update({ abilityMethod: m })}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition border ${
              state.abilityMethod === m
                ? 'bg-[var(--color-primary)] text-white border-[var(--color-primary)]'
                : 'border-[var(--color-border)] hover:bg-[var(--color-surface-alt)]'
            }`}
          >
            {m === 'standard' ? 'Standard Array' : m === 'point_buy' ? 'Point Buy' : 'Manual'}
          </button>
        ))}
      </div>

      {state.abilityMethod === 'standard' && (
        <div className="space-y-2">
          <p className="text-xs text-[var(--color-text-muted)]">
            Assign these values to your abilities: {STANDARD_ARRAY.join(', ')}
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {ABILITY_NAMES.map((ability) => {
              const assigned = state.standardAssignments[ability];
              return (
                <div key={ability} className="flex flex-col gap-1">
                  <label className="text-xs font-medium">
                    {ABILITY_LABELS[ability]}
                  </label>
                  <select
                    value={assigned ?? ''}
                    onChange={(e) =>
                      setStandardAssignment(
                        ability,
                        e.target.value ? Number(e.target.value) : undefined,
                      )
                    }
                    className={inputCls()}
                  >
                    <option value="">— Assign —</option>
                    {STANDARD_ARRAY.map((v) => {
                      const isUsed =
                        assignedValues.includes(v) && assigned !== v;
                      return (
                        <option key={v} value={v} disabled={isUsed}>
                          {v}
                          {isUsed ? ' (used)' : ''}
                        </option>
                      );
                    })}
                  </select>
                  {assigned !== undefined && (
                    <div className="text-xs text-[var(--color-text-muted)] text-center">
                      Modifier: {formatModifier(abilityModifier(assigned))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {state.abilityMethod === 'point_buy' && (
        <div className="space-y-2">
          <p className="text-xs text-[var(--color-text-muted)]">
            Points remaining:{' '}
            <span
              className={
                pointsLeft < 0 ? 'text-red-400 font-bold' : 'font-bold'
              }
            >
              {pointsLeft} / {POINT_BUY_BUDGET}
            </span>{' '}
            (scores 8-15, higher costs more points)
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {ABILITY_NAMES.map((ability) => {
              const score = state.abilityScores[ability];
              const mod = abilityModifier(score);
              return (
                <div
                  key={ability}
                  className="flex flex-col items-center gap-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] p-2"
                >
                  <span className="text-xs font-medium">{ABILITY_LABELS[ability]}</span>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setScore(ability, score - 1)}
                      disabled={score <= 8}
                      className="w-6 h-6 rounded hover:bg-[var(--color-surface-alt)] text-sm disabled:opacity-30"
                    >
                      −
                    </button>
                    <span className="text-lg font-bold w-6 text-center">{score}</span>
                    <button
                      onClick={() => setScore(ability, score + 1)}
                      disabled={score >= 15 || pointsLeft <= 0}
                      className="w-6 h-6 rounded hover:bg-[var(--color-surface-alt)] text-sm disabled:opacity-30"
                    >
                      +
                    </button>
                  </div>
                  <span className="text-xs text-[var(--color-primary)]">
                    {formatModifier(mod)}
                  </span>
                  <span className="text-[10px] text-[var(--color-text-muted)]">
                    Cost: {POINT_COSTS[score] ?? '?'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {state.abilityMethod === 'manual' && (
        <div className="space-y-2">
          <p className="text-xs text-[var(--color-text-muted)]">
            Enter your rolled ability scores (1-30).
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {ABILITY_NAMES.map((ability) => {
              const score = state.abilityScores[ability];
              const mod = abilityModifier(score);
              return (
                <div key={ability} className="flex flex-col gap-1">
                  <label className="text-xs font-medium">
                    {ABILITY_LABELS[ability]}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={score}
                    onChange={(e) => setScore(ability, Number(e.target.value))}
                    className={inputCls()}
                  />
                  <div className="text-xs text-[var(--color-text-muted)] text-right">
                    {formatModifier(mod)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Step 4: Background ────────────────────────────────────────────────────────

function StepBackground({
  state,
  update,
  backgrounds,
}: {
  state: WizardState;
  update: (p: Partial<WizardState>) => void;
  backgrounds: string[];
}) {
  // Available skill proficiencies (simplified — backgrounds grant 2 skills)
  const toggleSkill = (skill: string) => {
    if (state.skillProficiencies.includes(skill)) {
      update({
        skillProficiencies: state.skillProficiencies.filter((s) => s !== skill),
      });
    } else if (state.skillProficiencies.length < 2) {
      update({ skillProficiencies: [...state.skillProficiencies, skill] });
    }
  };

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">Choose Your Background</h2>
      <p className="text-sm text-[var(--color-text-muted)]">
        Your background provides skill proficiencies, languages, and equipment.
      </p>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {backgrounds.map((b) => (
          <button
            key={b}
            onClick={() => update({ background: b })}
            className={cardCls(state.background === b)}
          >
            <span className="text-sm">{b}</span>
          </button>
        ))}
      </div>

      {state.background && (
        <div className="mt-4 space-y-2">
          <h3 className="text-sm font-medium">
            Choose 2 skill proficiencies from your background:
          </h3>
          <p className="text-xs text-[var(--color-text-muted)]">
            Selected: {state.skillProficiencies.length}/2
          </p>
          <div className="grid grid-cols-2 gap-1 sm:grid-cols-3 max-h-48 overflow-y-auto">
            {SKILL_NAMES.map((skill) => {
              const selected = state.skillProficiencies.includes(skill);
              const disabled = !selected && state.skillProficiencies.length >= 2;
              return (
                <label
                  key={skill}
                  className={`flex items-center gap-2 rounded px-2 py-1.5 text-xs cursor-pointer ${
                    disabled ? 'opacity-50 cursor-not-allowed' : 'hover:bg-[var(--color-surface-alt)]'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={selected}
                    onChange={() => !disabled && toggleSkill(skill)}
                    disabled={disabled && !selected}
                  />
                  <span className="capitalize">{skill.replace(/_/g, ' ')}</span>
                  <span className="text-[var(--color-text-muted)] ml-auto">
                    {ABILITY_ABBREVIATIONS[SKILL_ABILITY[skill] as keyof typeof ABILITY_ABBREVIATIONS]}
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Step 5: Equipment ─────────────────────────────────────────────────────────

function StepEquipment({
  state,
  update,
}: {
  state: WizardState;
  update: (p: Partial<WizardState>) => void;
}) {
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">Starting Equipment</h2>
      <p className="text-sm text-[var(--color-text-muted)]">
        Starting equipment is based on your class and background. You can manage
        your full inventory from the character sheet after creation. Use the notes
        below to record any custom starting gear.
      </p>

      {/* Class equipment hint */}
      {state.className && (
        <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3">
          <h3 className="text-sm font-medium mb-1">
            {state.className} Starting Equipment
          </h3>
          <p className="text-xs text-[var(--color-text-muted)]">
            {getClassEquipmentHint(state.className)}
          </p>
        </div>
      )}

      {/* Equipment notes */}
      <div>
        <label className="block text-sm font-medium mb-1">
          Equipment notes (optional)
        </label>
        <textarea
          rows={4}
          value={state.equipmentNotes}
          onChange={(e) => update({ equipmentNotes: e.target.value })}
          placeholder="List any additional starting equipment here. You can add items to your inventory sheet after creation."
          className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--color-primary)] w-full"
        />
      </div>

      <p className="text-xs text-[var(--color-text-muted)]">
        💡 Tip: After creating your character, visit the Inventory tab on your
        character sheet to add weapons, armor, and items from the SRD item browser.
      </p>
    </div>
  );
}

function getClassEquipmentHint(className: string): string {
  const hints: Record<string, string> = {
    Barbarian: "Greataxe or martial weapon, two handaxes, explorer's pack, four javelins.",
    Bard: "Rapier or longsword or a simple weapon, entertainer's or diplomat's pack, lute or other instrument, leather armor, dagger.",
    Cleric: "Mace or warhammer, scale mail or leather or chain mail, light crossbow and 20 bolts, priest's pack, shield, holy symbol.",
    Druid: "Wooden shield or simple weapon, scimitar or simple melee weapon, leather armor, explorer's pack, druidic focus.",
    Fighter: "Chain mail or leather armor with bow, martial weapon and shield or two martial weapons, light crossbow, dungeoneer's or explorer's pack.",
    Monk: "Shortsword or simple weapon, dungeoneer's or explorer's pack, ten darts.",
    Paladin: "Martial weapon and shield or two martial weapons, five javelins or simple melee weapon, priest's or explorer's pack, chain mail, holy symbol.",
    Ranger: "Scale mail or leather armor, two shortswords or two simple melee weapons, dungeoneer's or explorer's pack, longbow and quiver of 20 arrows.",
    Rogue: "Rapier or shortsword, shortbow and quiver of 20 arrows, burglar's or dungeoneer's or explorer's pack, leather armor, two daggers, thieves' tools.",
    Sorcerer: "Light crossbow and 20 bolts or simple weapon, component pouch or arcane focus, dungeoneer's or explorer's pack, two daggers.",
    Warlock: "Light crossbow and 20 bolts or simple weapon, component pouch or arcane focus, scholar's or dungeoneer's pack, leather armor, two daggers.",
    Wizard: "Quarterstaff or dagger, component pouch or arcane focus, scholar's or explorer's pack, spellbook.",
  };
  return hints[className] ?? "Standard starting equipment for your class.";
}

// ── Step 6: Details ────────────────────────────────────────────────────────────

function StepDetails({
  state,
  update,
}: {
  state: WizardState;
  update: (p: Partial<WizardState>) => void;
}) {
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">Character Details</h2>

      {/* Name (required) */}
      <div>
        <label className="block text-sm font-medium mb-1">
          Character Name *
        </label>
        <input
          type="text"
          value={state.name}
          onChange={(e) => update({ name: e.target.value })}
          placeholder="e.g. Tordek Ironbeard"
          className={inputCls()}
          required
        />
      </div>

      {/* Alignment */}
      <div>
        <label className="block text-sm font-medium mb-1">Alignment</label>
        <select
          value={state.alignment}
          onChange={(e) => update({ alignment: e.target.value })}
          className={inputCls()}
        >
          <option value="">— Select alignment —</option>
          {ALIGNMENTS.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
      </div>

      {/* Physical characteristics */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {[
          { key: 'age' as const, label: 'Age', placeholder: 'e.g. 35' },
          { key: 'height' as const, label: 'Height', placeholder: "e.g. 5'9\"" },
          { key: 'weight' as const, label: 'Weight', placeholder: 'e.g. 180 lbs' },
          { key: 'eyes' as const, label: 'Eyes', placeholder: 'e.g. Brown' },
          { key: 'hair' as const, label: 'Hair', placeholder: 'e.g. Black' },
          { key: 'skin' as const, label: 'Skin', placeholder: 'e.g. Tan' },
        ].map(({ key, label, placeholder }) => (
          <div key={key}>
            <label className="block text-xs font-medium mb-1">{label}</label>
            <input
              type="text"
              value={state[key]}
              onChange={(e) => update({ [key]: e.target.value })}
              placeholder={placeholder}
              className={inputCls()}
            />
          </div>
        ))}
      </div>

      {/* Backstory */}
      <div>
        <label className="block text-sm font-medium mb-1">
          Backstory & Personality (optional)
        </label>
        <textarea
          rows={4}
          value={state.backstory}
          onChange={(e) => update({ backstory: e.target.value })}
          placeholder="Describe your character's history, motivations, and personality traits…"
          className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--color-primary)] w-full"
        />
      </div>
    </div>
  );
}

// ── Step 7: Review ────────────────────────────────────────────────────────────

function StepReview({ state }: { state: WizardState }) {
  const finalScores =
    state.abilityMethod === 'standard'
      ? buildStandardScores(state.standardAssignments)
      : state.abilityScores;

  const hitDie = state.className
    ? CLASS_HIT_DICE[state.className as keyof typeof CLASS_HIT_DICE]
    : undefined;

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">Review Your Character</h2>
      <p className="text-sm text-[var(--color-text-muted)]">
        Review your choices before creating your character. Go back to make changes.
      </p>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <ReviewSection title="Identity">
          <ReviewRow label="Name" value={state.name || '(not set)'} required={!state.name} />
          <ReviewRow label="Race" value={state.race || '(not set)'} required={!state.race} />
          {state.subrace && <ReviewRow label="Subrace" value={state.subrace} />}
          <ReviewRow label="Class" value={state.className || '(not set)'} required={!state.className} />
          {hitDie && <ReviewRow label="Hit Die" value={`d${hitDie}`} />}
          <ReviewRow label="Background" value={state.background || '(not set)'} required={!state.background} />
          {state.alignment && <ReviewRow label="Alignment" value={state.alignment} />}
        </ReviewSection>

        <ReviewSection title="Ability Scores">
          {ABILITY_NAMES.map((ab) => {
            const score = finalScores[ab];
            const mod = abilityModifier(score);
            return (
              <ReviewRow
                key={ab}
                label={ABILITY_LABELS[ab]}
                value={`${score} (${formatModifier(mod)})`}
              />
            );
          })}
        </ReviewSection>

        {state.skillProficiencies.length > 0 && (
          <ReviewSection title="Skill Proficiencies">
            {state.skillProficiencies.map((s) => (
              <ReviewRow key={s} label="" value={s.replace(/_/g, ' ')} />
            ))}
          </ReviewSection>
        )}

        {(state.age || state.height || state.weight) && (
          <ReviewSection title="Physical">
            {state.age && <ReviewRow label="Age" value={state.age} />}
            {state.height && <ReviewRow label="Height" value={state.height} />}
            {state.weight && <ReviewRow label="Weight" value={state.weight} />}
            {state.eyes && <ReviewRow label="Eyes" value={state.eyes} />}
            {state.hair && <ReviewRow label="Hair" value={state.hair} />}
            {state.skin && <ReviewRow label="Skin" value={state.skin} />}
          </ReviewSection>
        )}
      </div>

      {state.backstory && (
        <div className="rounded-lg border border-[var(--color-border)] p-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-muted)] mb-1">
            Backstory
          </h3>
          <p className="text-sm whitespace-pre-wrap text-[var(--color-text-muted)]">
            {state.backstory}
          </p>
        </div>
      )}

      {!state.name && (
        <div className="rounded-md bg-red-900/30 px-3 py-2 text-sm text-red-400">
          ⚠ Character name is required. Go back to the Details step.
        </div>
      )}
    </div>
  );
}

function ReviewSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-[var(--color-border)] p-3">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-muted)] mb-2">
        {title}
      </h3>
      <div className="space-y-0.5">{children}</div>
    </div>
  );
}

function ReviewRow({
  label,
  value,
  required = false,
}: {
  label: string;
  value: string;
  required?: boolean;
}) {
  return (
    <div className="flex justify-between text-sm gap-2">
      {label && (
        <span className="text-[var(--color-text-muted)] shrink-0">{label}</span>
      )}
      <span
        className={`font-medium text-right ${required ? 'text-red-400' : ''}`}
      >
        {value}
      </span>
    </div>
  );
}
