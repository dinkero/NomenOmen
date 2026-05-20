// ---------------------------------------------------------------------------
// CharacterCreateWizard — 7-step guided character creation — NomenOmen
// Steps: Race → Class → Abilities → Background → Equipment → Details → Review
// Uses PixelCard for selections and WizardStepper for navigation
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
  getRaceDefaults,
  getClassProficiencies,
} from '@nomenomen/shared';
import type { AbilityScoreMap } from '../../types';
import { useCreateCharacter } from '../../hooks/useCharacters';
import { useSrdBackgrounds } from '../../hooks/useSrd';
import * as characterService from '../../services/character.service';
import { ApiRequestError } from '../../services/api';
import { formatModifier } from '../../utils/format';
import { WizardSelectionCard as PixelCard } from './WizardSelectionCard';
import { WizardStepper, type StepDef } from './WizardStepper';
import { RacePicker, ClassPicker, BackgroundPicker } from '../content/pickers';

// ── Step meta ────────────────────────────────────────────────────────────────

const STEP_DEFS: StepDef[] = [
  { label: 'Race',       sublabel: 'Origin & lineage' },
  { label: 'Class',      sublabel: 'Role & power' },
  { label: 'Abilities',  sublabel: 'Core attributes' },
  { label: 'Background', sublabel: 'History & skills' },
  { label: 'Equipment',  sublabel: 'Starting gear' },
  { label: 'Details',    sublabel: 'Name & appearance' },
  { label: 'Review',     sublabel: 'Final check' },
];
type StepIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6;

// ── Constants ────────────────────────────────────────────────────────────────

const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8] as const;

const SUBRACES: Partial<Record<(typeof RACE_NAMES)[number], string[]>> = {
  Dwarf: ['Hill Dwarf', 'Mountain Dwarf'],
  Elf: ['High Elf', 'Wood Elf', 'Dark Elf (Drow)'],
  Gnome: ['Forest Gnome', 'Rock Gnome'],
  Halfling: ['Lightfoot', 'Stout'],
};

const ALIGNMENTS = [
  'Lawful Good', 'Neutral Good', 'Chaotic Good',
  'Lawful Neutral', 'True Neutral', 'Chaotic Neutral',
  'Lawful Evil', 'Neutral Evil', 'Chaotic Evil',
];

const STATIC_BACKGROUNDS = [
  'Acolyte', 'Charlatan', 'Criminal', 'Entertainer', 'Folk Hero',
  'Guild Artisan', 'Hermit', 'Noble', 'Outlander', 'Sage', 'Sailor',
  'Soldier', 'Urchin',
];

const CLASS_DESCRIPTIONS: Partial<Record<(typeof CLASS_NAMES)[number], string>> = {
  Barbarian: 'Primal fury. d12 hit die.',
  Bard: 'Magic through artistry. d8.',
  Cleric: 'Divine chosen. d8.',
  Druid: "Nature's emissary. d8.",
  Fighter: 'Master of arms. d10.',
  Monk: 'Body as weapon. d8.',
  Paladin: 'Sacred oath. d10.',
  Ranger: 'Wild hunter. d10.',
  Rogue: 'Shadow and precision. d8.',
  Sorcerer: 'Born with power. d6.',
  Warlock: 'Pact-bound. d8.',
  Wizard: 'Arcane scholar. d6.',
};

const CLASS_ROLE_COLOR: Partial<Record<string, 'violet' | 'gold' | 'crimson' | 'teal'>> = {
  Barbarian: 'crimson', Fighter: 'crimson', Paladin: 'gold',
  Cleric: 'gold', Druid: 'teal', Ranger: 'teal', Monk: 'teal',
  Rogue: 'violet', Bard: 'violet', Sorcerer: 'violet',
  Warlock: 'crimson', Wizard: 'violet',
};

// ── State ────────────────────────────────────────────────────────────────────

interface WizardState {
  race: string; subrace: string;
  raceData?: Record<string, unknown> | null;
  className: string;
  classData?: Record<string, unknown> | null;
  abilityScores: AbilityScoreMap;
  abilityMethod: 'standard' | 'point_buy' | 'manual';
  standardAssignments: Partial<AbilityScoreMap>;
  background: string;
  skillProficiencies: string[];
  equipmentNotes: string;
  name: string; alignment: string;
  age: string; height: string; weight: string;
  eyes: string; hair: string; skin: string;
  backstory: string;
}

// Note: defaultState was kept for reference but initState below is the one actually used.

// Fix: properly initialize the state
const initState: WizardState = {
  race: '', subrace: '', className: '',
  abilityScores: {
    strength: DEFAULT_ABILITY_SCORE, dexterity: DEFAULT_ABILITY_SCORE,
    constitution: DEFAULT_ABILITY_SCORE, intelligence: DEFAULT_ABILITY_SCORE,
    wisdom: DEFAULT_ABILITY_SCORE, charisma: DEFAULT_ABILITY_SCORE,
  },
  abilityMethod: 'standard', standardAssignments: {},
  background: '', skillProficiencies: [],
  equipmentNotes: '', name: '', alignment: '',
  age: '', height: '', weight: '', eyes: '', hair: '', skin: '', backstory: '',
};

// ── Shared CSS helpers ────────────────────────────────────────────────────────

function inputCls() {
  return 'fantasy-input';
}

// ── Point buy constants ───────────────────────────────────────────────────────

const POINT_COSTS: Record<number, number> = {
  8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9,
};
const POINT_BUY_BUDGET = 27;

function pointBuyTotal(scores: AbilityScoreMap): number {
  return ABILITY_NAMES.reduce((sum, ab) => sum + (POINT_COSTS[scores[ab]] ?? 0), 0);
}

function buildStandardScores(assignments: Partial<AbilityScoreMap>): AbilityScoreMap {
  return {
    strength: DEFAULT_ABILITY_SCORE, dexterity: DEFAULT_ABILITY_SCORE,
    constitution: DEFAULT_ABILITY_SCORE, intelligence: DEFAULT_ABILITY_SCORE,
    wisdom: DEFAULT_ABILITY_SCORE, charisma: DEFAULT_ABILITY_SCORE,
    ...assignments,
  };
}

// ── Section header ────────────────────────────────────────────────────────────

function StepHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div style={{ marginBottom: '1.25rem' }}>
      <h2 style={{
        fontFamily: 'var(--font-display)',
        fontSize: '1.15rem',
        fontWeight: 600,
        letterSpacing: '0.07em',
        color: 'var(--color-text)',
        margin: 0,
        textTransform: 'uppercase',
      }}>
        {title}
      </h2>
      {subtitle && (
        <p style={{
          fontSize: '0.8rem',
          color: 'var(--color-text-muted)',
          margin: '0.3rem 0 0',
          fontFamily: 'var(--font-ui)',
          lineHeight: 1.5,
        }}>
          {subtitle}
        </p>
      )}
      <div style={{
        marginTop: '0.75rem',
        height: 1,
        background: 'linear-gradient(90deg, var(--color-border-glow), transparent)',
      }} />
    </div>
  );
}

// ── Section label ─────────────────────────────────────────────────────────────

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p style={{
      fontSize: '0.65rem',
      fontFamily: 'var(--font-display)',
      letterSpacing: '0.15em',
      textTransform: 'uppercase',
      color: 'var(--color-text-dim)',
      margin: '0 0 0.5rem',
    }}>
      {children}
    </p>
  );
}

// ── Main wizard ───────────────────────────────────────────────────────────────

interface CharacterCreateWizardProps {
  campaignId?: string;
}

export function CharacterCreateWizard({ campaignId }: CharacterCreateWizardProps = {}) {
  const navigate = useNavigate();
  const createMutation = useCreateCharacter();
  const backgroundsQuery = useSrdBackgrounds();

  const [step, setStep] = useState<StepIndex>(0);
  const [state, setState] = useState<WizardState>(initState);
  const [validationError, setValidationError] = useState('');
  const [showRacePicker, setShowRacePicker] = useState(false);
  const [showClassPicker, setShowClassPicker] = useState(false);
  const [showBackgroundPicker, setShowBackgroundPicker] = useState(false);

  const update = (partial: Partial<WizardState>) =>
    setState((prev) => ({ ...prev, ...partial }));

  const serverError =
    createMutation.error instanceof ApiRequestError
      ? createMutation.error.message
      : createMutation.error ? 'Failed to create character' : null;

  const validate = (): boolean => {
    setValidationError('');
    switch (step) {
      case 0: if (!state.race) { setValidationError('Choose a race to continue.'); return false; } break;
      case 1: if (!state.className) { setValidationError('Choose a class to continue.'); return false; } break;
      case 3: if (!state.background) { setValidationError('Choose a background to continue.'); return false; } break;
      case 6: if (!state.name.trim()) { setValidationError('A name is required.'); return false; } break;
    }
    return true;
  };

  const goNext = () => { if (validate() && step < 6) setStep((s) => (s + 1) as StepIndex); };
  const goBack = () => { setValidationError(''); if (step > 0) setStep((s) => (s - 1) as StepIndex); };

  const handleSubmit = async () => {
    if (!state.name.trim()) { setValidationError('A name is required.'); return; }
    const finalScores = state.abilityMethod === 'standard'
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

      const characterId = data.character.id;

      // ── Apply selected skill proficiencies (fire & forget) ──
      if (state.skillProficiencies.length > 0) {
        try {
          await characterService.upsertSkills(characterId, {
            skills: state.skillProficiencies.map((skillName) => ({
              skillName,
              proficient: true,
              expertise: false,
            })),
          });
        } catch { /* non-fatal */ }
      }

      // ── Apply class armor/weapon/tool proficiencies (fire & forget) ──
      if (state.className) {
        const classData = getClassProficiencies(state.className);
        const profEntries: Array<{ type: string; name: string; source: string }> = [];

        for (const armor of classData.armorProf) {
          profEntries.push({ type: 'armor', name: armor, source: state.className });
        }
        for (const weapon of classData.weaponProf) {
          profEntries.push({ type: 'weapon', name: weapon, source: state.className });
        }
        for (const tool of classData.toolProf) {
          profEntries.push({ type: 'tool', name: tool, source: state.className });
        }

        for (const prof of profEntries) {
          try {
            await characterService.addProficiency(characterId, {
              type: prof.type,
              name: prof.name,
              source: prof.source,
            });
          } catch { /* non-fatal — skip duplicates */ }
        }
      }

      navigate(`/characters/${characterId}`);
    } catch { /* captured in createMutation.error */ }
  };

  const stepComponent = () => {
    switch (step) {
      case 0: return (
            <StepRace
              state={state}
              update={update}
              campaignId={campaignId}
              showRacePicker={showRacePicker}
              setShowRacePicker={setShowRacePicker}
            />
          );
      case 1: return (
            <StepClass
              state={state}
              update={update}
              campaignId={campaignId}
              showClassPicker={showClassPicker}
              setShowClassPicker={setShowClassPicker}
            />
          );
      case 2: return <StepAbilities state={state} update={update} />;
      case 3: return (
        <StepBackground
          state={state}
          update={update}
          backgrounds={
            backgroundsQuery.data
              ? (backgroundsQuery.data.backgrounds as { name: string }[]).map((b) => b.name)
              : STATIC_BACKGROUNDS
          }
          campaignId={campaignId}
          showBackgroundPicker={showBackgroundPicker}
          setShowBackgroundPicker={setShowBackgroundPicker}
        />
      );
      case 4: return <StepEquipment state={state} update={update} />;
      case 5: return <StepDetails state={state} update={update} />;
      case 6: return <StepReview state={state} />;
      default: return null;
    }
  };

  return (
    <div style={{ maxWidth: 760, margin: '0 auto' }}>
      {/* ── Header ── */}
      <div style={{ marginBottom: '1.75rem' }}>
        <p style={{
          fontSize: '0.6rem',
          fontFamily: 'var(--font-display)',
          letterSpacing: '0.22em',
          textTransform: 'uppercase',
          color: 'var(--color-text-dim)',
          margin: '0 0 0.35rem',
        }}>
          NomenOmen · Forge Your Legend
        </p>
        <h1 style={{
          fontFamily: 'var(--font-display)',
          fontSize: '1.6rem',
          fontWeight: 700,
          letterSpacing: '0.06em',
          color: 'var(--color-text)',
          margin: 0,
        }}>
          Create Character
        </h1>
      </div>

      {/* ── Layout: stepper + content ── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: '180px 1fr',
        gap: '2rem',
        alignItems: 'start',
      }}
        className="wizard-layout"
      >
        {/* ── Left: vertical stepper ── */}
        <div style={{
          position: 'sticky',
          top: '1rem',
          background: 'linear-gradient(145deg, var(--color-surface) 0%, var(--color-surface-alt) 100%)',
          border: '1px solid var(--color-border)',
          borderRadius: 8,
          padding: '1.25rem 1rem',
        }}>
          <WizardStepper
            steps={STEP_DEFS}
            currentStep={step}
            onStepClick={(i) => setStep(i as StepIndex)}
            orientation="vertical"
          />
        </div>

        {/* ── Right: step content ── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', minWidth: 0 }}>
          {/* Error banner */}
          {(validationError || serverError) && (
            <div style={{
              borderRadius: 6,
              background: 'rgba(220,60,60,0.1)',
              border: '1px solid rgba(220,60,60,0.3)',
              padding: '0.65rem 1rem',
              fontSize: '0.82rem',
              color: '#e05252',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
            }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
              {validationError || serverError}
            </div>
          )}

          {/* Step card */}
          <div
            key={step}
            style={{
              background: 'linear-gradient(145deg, var(--color-surface) 0%, var(--color-surface-alt) 100%)',
              border: '1px solid var(--color-border)',
              borderRadius: 8,
              padding: '1.5rem',
              animation: 'fade-in-up 0.3s ease-out both',
            }}
          >
            {stepComponent()}
          </div>

          {/* Navigation */}
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}>
            {step > 0 ? (
              <button onClick={goBack} className="btn-fantasy-ghost" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <polyline points="15 18 9 12 15 6" />
                </svg>
                Back
              </button>
            ) : (
              <button onClick={() => navigate('/')} className="btn-fantasy-ghost">
                Cancel
              </button>
            )}

            {/* Step counter */}
            <span style={{
              fontSize: '0.65rem',
              fontFamily: 'var(--font-display)',
              letterSpacing: '0.1em',
              color: 'var(--color-text-dim)',
            }}>
              {step + 1} / {STEP_DEFS.length}
            </span>

            {step < 6 ? (
              <button onClick={goNext} className="btn-fantasy" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                Continue
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <polyline points="9 18 15 12 9 6" />
                </svg>
              </button>
            ) : (
              <button
                onClick={handleSubmit}
                disabled={createMutation.isPending}
                className="btn-fantasy"
                style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
              >
                {createMutation.isPending ? (
                  <>
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ animation: 'spin 1s linear infinite' }}>
                      <path d="M21 12a9 9 0 11-6.219-8.56" />
                    </svg>
                    Forging…
                  </>
                ) : (
                  <>
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M12 2l2.4 7.4H22l-6.2 4.5 2.4 7.4L12 17l-6.2 4.3 2.4-7.4L2 9.4h7.6L12 2z" />
                    </svg>
                    Forge Character
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Step 1: Race ──────────────────────────────────────────────────────────────

const RACE_LORE: Partial<Record<string, string>> = {
  Human: 'Versatile and ambitious. +1 to all stats.',
  Dwarf: 'Stout mountain folk. Resistant, sturdy.',
  Elf: 'Graceful and long-lived. Keen senses.',
  Halfling: 'Small but lucky. Nimble feet.',
  Gnome: 'Clever tinkerers. Arcane affinity.',
  'Half-Elf': 'Two worlds, one path. Adaptable.',
  'Half-Orc': 'Raw power. Relentless will.',
  Tiefling: 'Infernal blood. Dark charm.',
  Dragonborn: 'Draconic lineage. Breath weapon.',
};

function StepRace({ state, update, campaignId, showRacePicker, setShowRacePicker }: {
  state: WizardState;
  update: (p: Partial<WizardState>) => void;
  campaignId?: string;
  showRacePicker: boolean;
  setShowRacePicker: (v: boolean) => void;
}) {
  const subraces = state.race ? SUBRACES[state.race as keyof typeof SUBRACES] ?? [] : [];

  // Get race defaults for the currently selected race/subrace for the info panel
  const effectiveRace = state.subrace || state.race;
  const selectedRaceDefaults = effectiveRace ? getRaceDefaults(effectiveRace) : null;

  // Handle race selection from the picker
  const handleRacePickerSelect = (selection: { id: string; name: string; data: Record<string, unknown> }) => {
    update({
      race: selection.name,
      subrace: '',
      raceData: selection.data,
    });
    setShowRacePicker(false);
  };

  return (
    <div>
      <StepHeader title="Choose Your Race" subtitle="Your lineage shapes your innate abilities and traits." />

      {/* Browse All Races button - only shown when campaignId is available */}
      {campaignId && (
        <div style={{ marginBottom: '1rem' }}>
          <button
            type="button"
            onClick={() => setShowRacePicker(true)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.5rem 0.85rem',
              fontSize: '0.72rem',
              fontFamily: 'var(--font-display)',
              letterSpacing: '0.05em',
              color: 'var(--color-primary)',
              background: 'transparent',
              border: '1px solid var(--color-primary)',
              borderRadius: 4,
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'var(--color-primary)';
              e.currentTarget.style.color = 'var(--color-bg)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'transparent';
              e.currentTarget.style.color = 'var(--color-primary)';
            }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            Browse All Races
          </button>
        </div>
      )}

      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))',
        gap: '0.6rem',
      }}>
        {RACE_NAMES.map((r) => {
          const rDef = getRaceDefaults(r);
          return (
          <PixelCard
            key={r}
            selected={state.race === r}
            onClick={() => update({ race: r, subrace: '' })}
            accentColor="violet"
          >
            <div style={{
              fontFamily: 'var(--font-display)',
              fontSize: '0.8rem',
              fontWeight: 600,
              letterSpacing: '0.05em',
              color: state.race === r ? 'var(--color-text)' : 'var(--color-text-muted)',
              marginBottom: '0.2rem',
            }}>
              {r}
            </div>
            <div style={{ fontSize: '0.65rem', color: 'var(--color-text-dim)', lineHeight: 1.4 }}>
              {RACE_LORE[r] ?? `${RACE_BASE_SPEED[r]}ft speed`}
            </div>
            <div style={{
              marginTop: '0.4rem',
              display: 'flex',
              gap: '0.35rem',
              flexWrap: 'wrap',
            }}>
              <span style={{
                fontSize: '0.58rem',
                color: 'var(--color-primary-hover)',
                fontFamily: 'var(--font-display)',
                letterSpacing: '0.04em',
              }}>
                {rDef.speed}ft
              </span>
              <span style={{
                fontSize: '0.58rem',
                color: 'var(--color-text-dim)',
                fontFamily: 'var(--font-display)',
                letterSpacing: '0.04em',
              }}>
                {rDef.size}
              </span>
              {rDef.darkvision > 0 && (
                <span style={{
                  fontSize: '0.58rem',
                  color: 'var(--color-gold)',
                  fontFamily: 'var(--font-display)',
                  letterSpacing: '0.04em',
                }}>
                  {rDef.darkvision}ft DV
                </span>
              )}
            </div>
          </PixelCard>
          );
        })}
      </div>

      {subraces.length > 0 && (
        <div style={{ marginTop: '1.25rem' }}>
          <div style={{ marginBottom: '0.5rem' }}>
            <div className="fantasy-divider">
              <span>Subrace</span>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: '0.6rem', marginTop: '0.75rem' }}>
            {subraces.map((sr) => {
              const srDef = getRaceDefaults(sr);
              return (
              <PixelCard
                key={sr}
                selected={state.subrace === sr}
                onClick={() => update({ subrace: sr })}
                accentColor="gold"
              >
                <div style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: '0.78rem',
                  letterSpacing: '0.04em',
                  color: state.subrace === sr ? 'var(--color-text)' : 'var(--color-text-muted)',
                  marginBottom: '0.2rem',
                }}>
                  {sr}
                </div>
                <div style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.58rem', color: 'var(--color-primary-hover)', fontFamily: 'var(--font-display)' }}>
                    {srDef.speed}ft
                  </span>
                  {srDef.darkvision > 0 && (
                    <span style={{ fontSize: '0.58rem', color: 'var(--color-gold)', fontFamily: 'var(--font-display)' }}>
                      {srDef.darkvision}ft DV
                    </span>
                  )}
                </div>
              </PixelCard>
              );
            })}
          </div>
        </div>
      )}

      {/* Race traits info panel */}
      {selectedRaceDefaults && (
        <div style={{
          marginTop: '1rem',
          background: 'var(--color-bg)',
          border: '1px solid var(--color-border)',
          borderRadius: 6,
          padding: '0.75rem 1rem',
          display: 'flex',
          gap: '1.25rem',
          flexWrap: 'wrap',
        }}>
          <div style={{ fontSize: '0.72rem', color: 'var(--color-text-muted)' }}>
            <span style={{ color: 'var(--color-text-dim)', fontSize: '0.62rem', fontFamily: 'var(--font-display)', letterSpacing: '0.1em', textTransform: 'uppercase', display: 'block', marginBottom: 2 }}>Speed</span>
            {selectedRaceDefaults.speed} ft
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--color-text-muted)' }}>
            <span style={{ color: 'var(--color-text-dim)', fontSize: '0.62rem', fontFamily: 'var(--font-display)', letterSpacing: '0.1em', textTransform: 'uppercase', display: 'block', marginBottom: 2 }}>Size</span>
            {selectedRaceDefaults.size}
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--color-text-muted)' }}>
            <span style={{ color: 'var(--color-text-dim)', fontSize: '0.62rem', fontFamily: 'var(--font-display)', letterSpacing: '0.1em', textTransform: 'uppercase', display: 'block', marginBottom: 2 }}>Darkvision</span>
            {selectedRaceDefaults.darkvision > 0 ? `${selectedRaceDefaults.darkvision} ft` : 'None'}
          </div>
          <div style={{ fontSize: '0.68rem', color: 'var(--color-text-dim)', flex: 1, alignSelf: 'center', fontStyle: 'italic', fontFamily: 'var(--font-body)' }}>
            Speed & size are automatically applied on creation.
          </div>
        </div>
      )}

      {/* Race Picker modal — uses campaign content browser */}
      {campaignId && (
        <RacePicker
          campaignId={campaignId}
          isOpen={showRacePicker}
          onClose={() => setShowRacePicker(false)}
          onSelect={handleRacePickerSelect}
        />
      )}
    </div>
  );
}

// ── Step 2: Class ─────────────────────────────────────────────────────────────

function StepClass({ state, update, campaignId, showClassPicker, setShowClassPicker }: {
  state: WizardState;
  update: (p: Partial<WizardState>) => void;
  campaignId?: string;
  showClassPicker: boolean;
  setShowClassPicker: (v: boolean) => void;
}) {
  const selectedClassData = state.className ? getClassProficiencies(state.className) : null;

  const handleClassPickerSelect = (selection: { id: string; name: string; data: Record<string, unknown> }) => {
    update({
      className: selection.name,
      classData: selection.data,
    });
    setShowClassPicker(false);
  };

  return (
    <div>
      <StepHeader title="Choose Your Class" subtitle="Your class defines how you interact with the world and where your power comes from." />

      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))',
        gap: '0.6rem',
      }}>
        {CLASS_NAMES.map((c) => {
          const accent = CLASS_ROLE_COLOR[c] ?? 'violet';
          return (
            <PixelCard
              key={c}
              selected={state.className === c}
              onClick={() => update({ className: c })}
              accentColor={accent}
            >
              <div style={{
                fontFamily: 'var(--font-display)',
                fontSize: '0.8rem',
                fontWeight: 600,
                letterSpacing: '0.05em',
                color: state.className === c ? 'var(--color-text)' : 'var(--color-text-muted)',
                marginBottom: '0.25rem',
              }}>
                {c}
              </div>
              <div style={{ fontSize: '0.63rem', color: 'var(--color-text-dim)', lineHeight: 1.4 }}>
                {CLASS_DESCRIPTIONS[c] ?? `d${CLASS_HIT_DICE[c]} hit die`}
              </div>
            </PixelCard>
          );
        })}
      </div>

      {/* Class proficiency info panel */}
      {selectedClassData && (
        <div style={{
          marginTop: '1rem',
          background: 'var(--color-bg)',
          border: '1px solid var(--color-border)',
          borderRadius: 6,
          padding: '0.75rem 1rem',
        }}>
          <div style={{ display: 'flex', gap: '1.25rem', flexWrap: 'wrap', marginBottom: '0.5rem' }}>
            <div>
              <span style={{ color: 'var(--color-text-dim)', fontSize: '0.6rem', fontFamily: 'var(--font-display)', letterSpacing: '0.1em', textTransform: 'uppercase', display: 'block', marginBottom: 2 }}>Hit Die</span>
              <span style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)', fontFamily: 'var(--font-display)', fontWeight: 600 }}>d{selectedClassData.hitDie}</span>
            </div>
            <div>
              <span style={{ color: 'var(--color-text-dim)', fontSize: '0.6rem', fontFamily: 'var(--font-display)', letterSpacing: '0.1em', textTransform: 'uppercase', display: 'block', marginBottom: 2 }}>Saving Throws</span>
              <span style={{ fontSize: '0.72rem', color: 'var(--color-text-muted)', textTransform: 'capitalize' }}>
                {selectedClassData.savingThrows.join(', ')}
              </span>
            </div>
            <div>
              <span style={{ color: 'var(--color-text-dim)', fontSize: '0.6rem', fontFamily: 'var(--font-display)', letterSpacing: '0.1em', textTransform: 'uppercase', display: 'block', marginBottom: 2 }}>Armor</span>
              <span style={{ fontSize: '0.72rem', color: 'var(--color-text-muted)', textTransform: 'capitalize' }}>
                {selectedClassData.armorProf.length > 0 ? selectedClassData.armorProf.join(', ') : 'None'}
              </span>
            </div>
          </div>
          <div style={{ fontSize: '0.68rem', color: 'var(--color-text-dim)', fontStyle: 'italic', fontFamily: 'var(--font-body)' }}>
            Saving throw proficiencies are automatically applied on creation. HP at level 1 = d{selectedClassData.hitDie} max + CON modifier.
          </div>
        </div>
      )}
    </div>
  );
}

// ── Step 3: Abilities ─────────────────────────────────────────────────────────

const ABILITY_ICONS: Record<string, string> = {
  strength: 'STR', dexterity: 'DEX', constitution: 'CON',
  intelligence: 'INT', wisdom: 'WIS', charisma: 'CHA',
};

function StepAbilities({ state, update }: { state: WizardState; update: (p: Partial<WizardState>) => void }) {
  const pointsSpent = pointBuyTotal(state.abilityScores);
  const pointsLeft = POINT_BUY_BUDGET - pointsSpent;

  const setScore = (ability: keyof AbilityScoreMap, value: number) => {
    const clamped = Math.max(MIN_ABILITY_SCORE, Math.min(MAX_ABILITY_SCORE, value));
    update({ abilityScores: { ...state.abilityScores, [ability]: clamped } });
  };

  const assignedValues = Object.values(state.standardAssignments);

  const setStandardAssignment = (ability: keyof AbilityScoreMap, value: number | undefined) => {
    const newAssign = { ...state.standardAssignments };
    delete newAssign[ability];
    if (value !== undefined) {
      for (const ab of ABILITY_NAMES) { if (newAssign[ab] === value) delete newAssign[ab]; }
      newAssign[ability] = value;
    }
    update({ standardAssignments: newAssign });
  };

  const methods = [
    { key: 'standard' as const, label: 'Standard Array', desc: '15,14,13,12,10,8' },
    { key: 'point_buy' as const, label: 'Point Buy', desc: '27 points' },
    { key: 'manual' as const, label: 'Manual', desc: 'Roll your own' },
  ];

  return (
    <div>
      <StepHeader title="Ability Scores" subtitle="The six pillars of your character's capability." />

      {/* Method selector */}
      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.25rem', flexWrap: 'wrap' }}>
        {methods.map((m) => (
          <button
            key={m.key}
            onClick={() => update({ abilityMethod: m.key })}
            style={{
              padding: '0.45rem 0.85rem',
              borderRadius: 6,
              border: `1px solid ${state.abilityMethod === m.key ? 'var(--color-primary)' : 'var(--color-border)'}`,
              background: state.abilityMethod === m.key
                ? 'rgba(124,92,191,0.15)'
                : 'var(--color-surface)',
              cursor: 'pointer',
              transition: 'all 0.2s ease',
              boxShadow: state.abilityMethod === m.key ? '0 0 10px rgba(124,92,191,0.2)' : 'none',
            }}
          >
            <div style={{
              fontSize: '0.72rem',
              fontFamily: 'var(--font-display)',
              letterSpacing: '0.05em',
              color: state.abilityMethod === m.key ? 'var(--color-primary-hover)' : 'var(--color-text-muted)',
            }}>
              {m.label}
            </div>
            <div style={{ fontSize: '0.6rem', color: 'var(--color-text-dim)', marginTop: 2 }}>
              {m.desc}
            </div>
          </button>
        ))}
      </div>

      {/* Standard array */}
      {state.abilityMethod === 'standard' && (
        <div>
          <SectionLabel>Assign values: {STANDARD_ARRAY.join(' · ')}</SectionLabel>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.6rem' }}>
            {ABILITY_NAMES.map((ability) => {
              const assigned = state.standardAssignments[ability];
              const mod = assigned !== undefined ? abilityModifier(assigned) : null;
              return (
                <div key={ability} style={{
                  background: 'var(--color-bg)',
                  border: `1px solid ${assigned !== undefined ? 'var(--color-border-glow)' : 'var(--color-border)'}`,
                  borderRadius: 6,
                  padding: '0.65rem',
                  transition: 'border-color 0.2s ease',
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.4rem' }}>
                    <span style={{
                      fontSize: '0.6rem',
                      fontFamily: 'var(--font-display)',
                      letterSpacing: '0.12em',
                      color: 'var(--color-text-dim)',
                      textTransform: 'uppercase',
                    }}>
                      {ABILITY_ICONS[ability]}
                    </span>
                    {mod !== null && (
                      <span style={{
                        fontSize: '0.7rem',
                        fontFamily: 'var(--font-display)',
                        color: mod >= 0 ? 'var(--color-success)' : 'var(--color-danger)',
                        fontWeight: 700,
                      }}>
                        {formatModifier(mod)}
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: '0.68rem', color: 'var(--color-text-muted)', marginBottom: '0.35rem' }}>
                    {ABILITY_LABELS[ability]}
                  </div>
                  <select
                    value={assigned ?? ''}
                    onChange={(e) => setStandardAssignment(ability, e.target.value ? Number(e.target.value) : undefined)}
                    className={inputCls()}
                    style={{ fontSize: '0.8rem', padding: '0.3rem 0.5rem', fontFamily: 'var(--font-display)', letterSpacing: '0.05em' }}
                  >
                    <option value="">—</option>
                    {STANDARD_ARRAY.map((v) => {
                      const isUsed = assignedValues.includes(v) && assigned !== v;
                      return (
                        <option key={v} value={v} disabled={isUsed}>
                          {v}{isUsed ? ' ✓' : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Point buy */}
      {state.abilityMethod === 'point_buy' && (
        <div>
          <div style={{ marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <SectionLabel>Points remaining</SectionLabel>
            <span style={{
              fontSize: '0.9rem',
              fontFamily: 'var(--font-display)',
              fontWeight: 700,
              color: pointsLeft < 0 ? 'var(--color-danger)' : pointsLeft === 0 ? 'var(--color-success)' : 'var(--color-primary-hover)',
            }}>
              {pointsLeft} / {POINT_BUY_BUDGET}
            </span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.6rem' }}>
            {ABILITY_NAMES.map((ability) => {
              const score = state.abilityScores[ability];
              const mod = abilityModifier(score);
              return (
                <div key={ability} style={{
                  background: 'var(--color-bg)',
                  border: '1px solid var(--color-border)',
                  borderRadius: 6,
                  padding: '0.65rem',
                  textAlign: 'center',
                }}>
                  <div style={{
                    fontSize: '0.6rem',
                    fontFamily: 'var(--font-display)',
                    letterSpacing: '0.12em',
                    color: 'var(--color-text-dim)',
                    textTransform: 'uppercase',
                    marginBottom: '0.3rem',
                  }}>
                    {ABILITY_ICONS[ability]}
                  </div>
                  <div style={{ fontSize: '0.65rem', color: 'var(--color-text-muted)', marginBottom: '0.4rem' }}>
                    {ABILITY_LABELS[ability]}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}>
                    <button
                      onClick={() => setScore(ability, score - 1)}
                      disabled={score <= 8}
                      style={{
                        width: 24, height: 24,
                        borderRadius: 4,
                        border: '1px solid var(--color-border)',
                        background: 'var(--color-surface)',
                        color: 'var(--color-text-muted)',
                        cursor: 'pointer',
                        fontSize: '1rem',
                        lineHeight: 1,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        transition: 'all 0.15s ease',
                        opacity: score <= 8 ? 0.3 : 1,
                      }}
                    >−</button>
                    <span style={{
                      fontFamily: 'var(--font-display)',
                      fontSize: '1.1rem',
                      fontWeight: 700,
                      color: 'var(--color-text)',
                      minWidth: 24,
                    }}>
                      {score}
                    </span>
                    <button
                      onClick={() => setScore(ability, score + 1)}
                      disabled={score >= 15 || pointsLeft <= 0}
                      style={{
                        width: 24, height: 24,
                        borderRadius: 4,
                        border: '1px solid var(--color-border)',
                        background: 'var(--color-surface)',
                        color: 'var(--color-text-muted)',
                        cursor: 'pointer',
                        fontSize: '1rem',
                        lineHeight: 1,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        transition: 'all 0.15s ease',
                        opacity: (score >= 15 || pointsLeft <= 0) ? 0.3 : 1,
                      }}
                    >+</button>
                  </div>
                  <div style={{
                    marginTop: '0.35rem',
                    fontSize: '0.7rem',
                    fontFamily: 'var(--font-display)',
                    color: mod >= 0 ? 'var(--color-success)' : 'var(--color-danger)',
                    fontWeight: 700,
                  }}>
                    {formatModifier(mod)}
                  </div>
                  <div style={{ fontSize: '0.58rem', color: 'var(--color-text-dim)', marginTop: 2 }}>
                    {POINT_COSTS[score] ?? '?'} pt
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Manual */}
      {state.abilityMethod === 'manual' && (
        <div>
          <SectionLabel>Enter your rolled scores (1–30)</SectionLabel>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.6rem' }}>
            {ABILITY_NAMES.map((ability) => {
              const score = state.abilityScores[ability];
              const mod = abilityModifier(score);
              return (
                <div key={ability} style={{
                  background: 'var(--color-bg)',
                  border: '1px solid var(--color-border)',
                  borderRadius: 6,
                  padding: '0.65rem',
                }}>
                  <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '0.35rem',
                  }}>
                    <span style={{
                      fontSize: '0.6rem',
                      fontFamily: 'var(--font-display)',
                      letterSpacing: '0.12em',
                      color: 'var(--color-text-dim)',
                      textTransform: 'uppercase',
                    }}>
                      {ABILITY_ICONS[ability]}
                    </span>
                    <span style={{
                      fontSize: '0.7rem',
                      fontFamily: 'var(--font-display)',
                      color: mod >= 0 ? 'var(--color-success)' : 'var(--color-danger)',
                      fontWeight: 700,
                    }}>
                      {formatModifier(mod)}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.65rem', color: 'var(--color-text-muted)', marginBottom: '0.3rem' }}>
                    {ABILITY_LABELS[ability]}
                  </div>
                  <input
                    type="number" min={1} max={30} value={score}
                    onChange={(e) => setScore(ability, Number(e.target.value))}
                    className={inputCls()}
                    style={{ fontSize: '0.85rem', padding: '0.3rem 0.5rem', fontFamily: 'var(--font-display)', fontWeight: 700, textAlign: 'center' }}
                  />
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
  state, update, backgrounds, campaignId, showBackgroundPicker, setShowBackgroundPicker,
}: {
  state: WizardState;
  update: (p: Partial<WizardState>) => void;
  backgrounds: string[];
  campaignId?: string;
  showBackgroundPicker: boolean;
  setShowBackgroundPicker: (v: boolean) => void;
}) {
  const toggleSkill = (skill: string) => {
    if (state.skillProficiencies.includes(skill)) {
      update({ skillProficiencies: state.skillProficiencies.filter((s) => s !== skill) });
    } else if (state.skillProficiencies.length < 2) {
      update({ skillProficiencies: [...state.skillProficiencies, skill] });
    }
  };

  const handleBackgroundPickerSelect = (selection: { id: string; name: string; data: Record<string, unknown> }) => {
    update({ background: selection.name });
    setShowBackgroundPicker(false);
  };

  return (
    <div>
      <StepHeader
        title="Background"
        subtitle="Your origin story grants proficiencies and shapes who you are."
      />

      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))',
        gap: '0.5rem',
        marginBottom: '1.25rem',
      }}>
        {backgrounds.map((b) => (
          <PixelCard
            key={b}
            selected={state.background === b}
            onClick={() => update({ background: b })}
            accentColor="gold"
          >
            <div style={{
              fontFamily: 'var(--font-display)',
              fontSize: '0.75rem',
              letterSpacing: '0.04em',
              color: state.background === b ? 'var(--color-text)' : 'var(--color-text-muted)',
            }}>
              {b}
            </div>
          </PixelCard>
        ))}
      </div>

      {/* Browse All Backgrounds button - only shown when campaignId is available */}
      {campaignId && (
        <div style={{ marginBottom: '1rem' }}>
          <button
            type="button"
            onClick={() => setShowBackgroundPicker(true)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.5rem 0.85rem',
              fontSize: '0.72rem',
              fontFamily: 'var(--font-display)',
              letterSpacing: '0.05em',
              color: 'var(--color-primary)',
              background: 'transparent',
              border: '1px solid var(--color-primary)',
              borderRadius: 4,
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'var(--color-primary)';
              e.currentTarget.style.color = 'var(--color-bg)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'transparent';
              e.currentTarget.style.color = 'var(--color-primary)';
            }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            Browse All Backgrounds
          </button>
        </div>
      )}

      {state.background && (
        <>
          <div className="fantasy-divider" style={{ marginBottom: '0.75rem' }}>
            <span>Skill Proficiencies</span>
          </div>
          <p style={{ fontSize: '0.72rem', color: 'var(--color-text-dim)', margin: '0 0 0.75rem' }}>
            Choose 2 proficiencies — {state.skillProficiencies.length}/2 selected
          </p>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))',
            gap: '0.3rem',
            maxHeight: 220,
            overflowY: 'auto',
            paddingRight: 4,
          }}>
            {SKILL_NAMES.map((skill) => {
              const selected = state.skillProficiencies.includes(skill);
              const disabled = !selected && state.skillProficiencies.length >= 2;
              return (
                <label
                  key={skill}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    padding: '0.4rem 0.6rem',
                    borderRadius: 5,
                    cursor: disabled ? 'not-allowed' : 'pointer',
                    background: selected ? 'rgba(201,168,76,0.08)' : 'transparent',
                    border: `1px solid ${selected ? 'rgba(201,168,76,0.35)' : 'transparent'}`,
                    transition: 'all 0.15s ease',
                    opacity: disabled ? 0.4 : 1,
                  }}
                >
                  <div style={{
                    width: 14, height: 14,
                    borderRadius: 3,
                    border: `1px solid ${selected ? 'var(--color-gold)' : 'var(--color-border-glow)'}`,
                    background: selected ? 'var(--color-gold)' : 'transparent',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    flexShrink: 0,
                    transition: 'all 0.15s ease',
                  }}>
                    {selected && (
                      <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="#080b12" strokeWidth="3">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    )}
                  </div>
                  <span style={{ fontSize: '0.72rem', color: selected ? 'var(--color-gold)' : 'var(--color-text-muted)', flex: 1, textTransform: 'capitalize' }}>
                    {skill.replace(/_/g, ' ')}
                  </span>
                  <span style={{ fontSize: '0.6rem', color: 'var(--color-text-dim)', fontFamily: 'var(--font-display)', letterSpacing: '0.06em' }}>
                    {ABILITY_ABBREVIATIONS[SKILL_ABILITY[skill] as keyof typeof ABILITY_ABBREVIATIONS]}
                  </span>
                  <input type="checkbox" checked={selected} onChange={() => !disabled && toggleSkill(skill)} disabled={disabled && !selected} style={{ display: 'none' }} />
                </label>
              );
            })}
          </div>
        </>
      )}

      {/* Background Picker modal — uses campaign content browser */}
      {campaignId && (
        <BackgroundPicker
          campaignId={campaignId}
          isOpen={showBackgroundPicker}
          onClose={() => setShowBackgroundPicker(false)}
          onSelect={handleBackgroundPickerSelect}
        />
      )}
    </div>
  );
}

// ── Step 5: Equipment ─────────────────────────────────────────────────────────

function getClassEquipmentHint(className: string): string {
  const hints: Record<string, string> = {
    Barbarian: "Greataxe or martial weapon, two handaxes, explorer's pack, four javelins.",
    Bard: "Rapier or longsword or a simple weapon, entertainer's pack, lute, leather armor, dagger.",
    Cleric: "Mace or warhammer, scale/leather/chain mail, light crossbow and bolts, priest's pack, shield, holy symbol.",
    Druid: "Wooden shield or simple weapon, scimitar or simple melee, leather armor, explorer's pack, druidic focus.",
    Fighter: "Chain mail or leather/bow, martial weapon and shield or two martial weapons, light crossbow, dungeoneer's pack.",
    Monk: "Shortsword or simple weapon, dungeoneer's pack, ten darts.",
    Paladin: "Martial weapon and shield or two martial weapons, five javelins, priest's pack, chain mail, holy symbol.",
    Ranger: "Scale/leather armor, two shortswords or simple melee, dungeoneer's pack, longbow, 20 arrows.",
    Rogue: "Rapier or shortsword, shortbow, 20 arrows, burglar's pack, leather armor, two daggers, thieves' tools.",
    Sorcerer: "Light crossbow and bolts or simple weapon, component pouch or arcane focus, dungeoneer's pack, two daggers.",
    Warlock: "Light crossbow and bolts or simple weapon, arcane focus, scholar's pack, leather armor, two daggers.",
    Wizard: "Quarterstaff or dagger, component pouch or arcane focus, scholar's pack, spellbook.",
  };
  return hints[className] ?? 'Standard starting equipment for your class.';
}

function StepEquipment({ state, update }: { state: WizardState; update: (p: Partial<WizardState>) => void }) {
  return (
    <div>
      <StepHeader
        title="Starting Equipment"
        subtitle="Your class and background determine your initial gear. Manage inventory from your character sheet after creation."
      />

      {state.className && (
        <div style={{
          background: 'var(--color-bg)',
          border: '1px solid var(--color-border)',
          borderRadius: 6,
          padding: '1rem',
          marginBottom: '1.25rem',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--color-gold)" strokeWidth="1.5">
              <path d="M14.5 10l5.5-5.5L18.5 3 13 8.5M14.5 10L8 16.5l-4 1 1-4 6.5-6.5" />
              <path d="M3 21l4-1" />
            </svg>
            <span style={{
              fontSize: '0.72rem',
              fontFamily: 'var(--font-display)',
              letterSpacing: '0.07em',
              color: 'var(--color-gold)',
              textTransform: 'uppercase',
            }}>
              {state.className} Starting Kit
            </span>
          </div>
          <p style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)', margin: 0, lineHeight: 1.6 }}>
            {getClassEquipmentHint(state.className)}
          </p>
        </div>
      )}

      <div>
        <label style={{
          display: 'block',
          fontSize: '0.7rem',
          fontFamily: 'var(--font-display)',
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          color: 'var(--color-text-dim)',
          marginBottom: '0.4rem',
        }}>
          Equipment Notes (optional)
        </label>
        <textarea
          rows={4}
          value={state.equipmentNotes}
          onChange={(e) => update({ equipmentNotes: e.target.value })}
          placeholder="Record any custom starting gear or notes…"
          className={inputCls()}
          style={{ resize: 'vertical', lineHeight: 1.6 }}
        />
      </div>

      <div style={{
        marginTop: '0.75rem',
        display: 'flex',
        alignItems: 'flex-start',
        gap: '0.5rem',
        padding: '0.6rem 0.75rem',
        borderRadius: 6,
        background: 'rgba(124,92,191,0.06)',
        border: '1px solid rgba(124,92,191,0.15)',
      }}>
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--color-primary-hover)" strokeWidth="2" style={{ flexShrink: 0, marginTop: 2 }}>
          <circle cx="12" cy="12" r="10" />
          <line x1="12" y1="16" x2="12" y2="12" />
          <line x1="12" y1="8" x2="12.01" y2="8" />
        </svg>
        <p style={{ fontSize: '0.72rem', color: 'var(--color-text-muted)', margin: 0, lineHeight: 1.5 }}>
          After creation, visit the <strong>Inventory</strong> tab on your character sheet to add weapons, armor, and items from the item browser.
        </p>
      </div>
    </div>
  );
}

// ── Step 6: Details ───────────────────────────────────────────────────────────

function StepDetails({ state, update }: { state: WizardState; update: (p: Partial<WizardState>) => void }) {
  const physFields = [
    { key: 'age' as const, label: 'Age', placeholder: '35' },
    { key: 'height' as const, label: 'Height', placeholder: "5'9\"" },
    { key: 'weight' as const, label: 'Weight', placeholder: '180 lbs' },
    { key: 'eyes' as const, label: 'Eyes', placeholder: 'Storm grey' },
    { key: 'hair' as const, label: 'Hair', placeholder: 'Raven black' },
    { key: 'skin' as const, label: 'Skin', placeholder: 'Olive' },
  ];

  return (
    <div>
      <StepHeader title="Character Details" subtitle="Give your character a name and a face in the world." />

      {/* Name */}
      <div style={{ marginBottom: '1rem' }}>
        <label style={{
          display: 'block',
          fontSize: '0.7rem',
          fontFamily: 'var(--font-display)',
          letterSpacing: '0.1em',
          textTransform: 'uppercase',
          color: 'var(--color-text-muted)',
          marginBottom: '0.4rem',
        }}>
          Character Name <span style={{ color: 'var(--color-danger)' }}>*</span>
        </label>
        <input
          type="text"
          value={state.name}
          onChange={(e) => update({ name: e.target.value })}
          placeholder="e.g. Tordek Ironbeard"
          className={inputCls()}
          style={{ fontSize: '1rem', fontFamily: 'var(--font-display)', letterSpacing: '0.04em' }}
          required
        />
      </div>

      {/* Alignment */}
      <div style={{ marginBottom: '1.25rem' }}>
        <label style={{
          display: 'block',
          fontSize: '0.7rem',
          fontFamily: 'var(--font-display)',
          letterSpacing: '0.1em',
          textTransform: 'uppercase',
          color: 'var(--color-text-muted)',
          marginBottom: '0.4rem',
        }}>
          Alignment
        </label>
        <select
          value={state.alignment}
          onChange={(e) => update({ alignment: e.target.value })}
          className={inputCls()}
        >
          <option value="">— Select alignment —</option>
          {ALIGNMENTS.map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
      </div>

      {/* Physical */}
      <div>
        <div className="fantasy-divider" style={{ marginBottom: '0.75rem' }}>
          <span>Appearance</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.6rem', marginTop: '0.75rem' }}>
          {physFields.map(({ key, label, placeholder }) => (
            <div key={key}>
              <label style={{
                display: 'block',
                fontSize: '0.62rem',
                fontFamily: 'var(--font-display)',
                letterSpacing: '0.1em',
                textTransform: 'uppercase',
                color: 'var(--color-text-dim)',
                marginBottom: '0.3rem',
              }}>
                {label}
              </label>
              <input
                type="text"
                value={state[key]}
                onChange={(e) => update({ [key]: e.target.value })}
                placeholder={placeholder}
                className={inputCls()}
                style={{ fontSize: '0.8rem' }}
              />
            </div>
          ))}
        </div>
      </div>

      {/* Backstory */}
      <div style={{ marginTop: '1.25rem' }}>
        <label style={{
          display: 'block',
          fontSize: '0.7rem',
          fontFamily: 'var(--font-display)',
          letterSpacing: '0.1em',
          textTransform: 'uppercase',
          color: 'var(--color-text-muted)',
          marginBottom: '0.4rem',
        }}>
          Backstory & Personality <span style={{ color: 'var(--color-text-dim)', fontWeight: 400, textTransform: 'none', letterSpacing: 0 }}>(optional)</span>
        </label>
        <textarea
          rows={4}
          value={state.backstory}
          onChange={(e) => update({ backstory: e.target.value })}
          placeholder="Describe your character's history, motivations, and personality…"
          className={inputCls()}
          style={{ resize: 'vertical', lineHeight: 1.7, fontFamily: 'var(--font-body)', fontSize: '0.88rem' }}
        />
      </div>
    </div>
  );
}

// ── Step 7: Review ────────────────────────────────────────────────────────────

function StepReview({ state }: { state: WizardState }) {
  const finalScores = state.abilityMethod === 'standard'
    ? buildStandardScores(state.standardAssignments)
    : state.abilityScores;

  const hitDie = state.className
    ? CLASS_HIT_DICE[state.className as keyof typeof CLASS_HIT_DICE]
    : undefined;

  const effectiveRace = state.subrace || state.race;
  const raceDefaults = effectiveRace ? getRaceDefaults(effectiveRace) : null;
  const classData = state.className ? getClassProficiencies(state.className) : null;

  // Calculate preview HP
  const conMod = abilityModifier(
    state.abilityMethod === 'standard'
      ? (buildStandardScores(state.standardAssignments).constitution ?? 10)
      : (state.abilityScores.constitution ?? 10),
  );
  const previewHp = classData ? Math.max(1, classData.hitDie + conMod) : null;

  return (
    <div>
      <StepHeader
        title="Review"
        subtitle="One final look before your legend begins."
      />

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
        {/* Identity */}
        <ReviewPanel title="Identity">
          <RR label="Name" value={state.name || '—'} missing={!state.name} />
          <RR label="Race" value={state.race || '—'} missing={!state.race} />
          {state.subrace && <RR label="Subrace" value={state.subrace} />}
          {raceDefaults && <RR label="Speed" value={`${raceDefaults.speed} ft`} />}
          {raceDefaults && raceDefaults.darkvision > 0 && <RR label="Darkvision" value={`${raceDefaults.darkvision} ft`} />}
          <RR label="Class" value={state.className || '—'} missing={!state.className} />
          {hitDie && <RR label="Hit Die" value={`d${hitDie}`} />}
          {previewHp !== null && <RR label="Starting HP" value={String(previewHp)} />}
          {classData && <RR label="Saves" value={classData.savingThrows.map(s => s.slice(0,3).toUpperCase()).join(', ')} />}
          <RR label="Background" value={state.background || '—'} missing={!state.background} />
          {state.alignment && <RR label="Alignment" value={state.alignment} />}
        </ReviewPanel>

        {/* Abilities */}
        <ReviewPanel title="Ability Scores">
          {ABILITY_NAMES.map((ab) => {
            const score = finalScores[ab];
            const mod = abilityModifier(score);
            return (
              <RR key={ab} label={ABILITY_ICONS[ab] ?? ab.slice(0, 3).toUpperCase()} value={`${score}  ${formatModifier(mod)}`} />
            );
          })}
        </ReviewPanel>

        {/* Skills */}
        {state.skillProficiencies.length > 0 && (
          <ReviewPanel title="Proficiencies">
            {state.skillProficiencies.map((s) => (
              <div key={s} style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', padding: '0.2rem 0' }}>
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="var(--color-gold)" strokeWidth="2.5">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
                <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', textTransform: 'capitalize' }}>
                  {s.replace(/_/g, ' ')}
                </span>
              </div>
            ))}
          </ReviewPanel>
        )}

        {/* Physical */}
        {(state.age || state.height || state.weight) && (
          <ReviewPanel title="Appearance">
            {state.age && <RR label="Age" value={state.age} />}
            {state.height && <RR label="Height" value={state.height} />}
            {state.weight && <RR label="Weight" value={state.weight} />}
            {state.eyes && <RR label="Eyes" value={state.eyes} />}
            {state.hair && <RR label="Hair" value={state.hair} />}
            {state.skin && <RR label="Skin" value={state.skin} />}
          </ReviewPanel>
        )}
      </div>

      {state.backstory && (
        <div style={{
          marginTop: '0.75rem',
          background: 'var(--color-bg)',
          border: '1px solid var(--color-border)',
          borderRadius: 6,
          padding: '0.875rem 1rem',
        }}>
          <p style={{
            fontSize: '0.6rem',
            fontFamily: 'var(--font-display)',
            letterSpacing: '0.15em',
            textTransform: 'uppercase',
            color: 'var(--color-text-dim)',
            margin: '0 0 0.5rem',
          }}>
            Backstory
          </p>
          <p style={{ fontSize: '0.83rem', color: 'var(--color-text-muted)', margin: 0, lineHeight: 1.7, fontFamily: 'var(--font-body)', whiteSpace: 'pre-wrap' }}>
            {state.backstory}
          </p>
        </div>
      )}

      {!state.name && (
        <div style={{
          marginTop: '0.75rem',
          borderRadius: 6,
          background: 'rgba(220,60,60,0.08)',
          border: '1px solid rgba(220,60,60,0.25)',
          padding: '0.6rem 0.875rem',
          fontSize: '0.78rem',
          color: 'var(--color-danger)',
          display: 'flex',
          alignItems: 'center',
          gap: '0.4rem',
        }}>
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
            <line x1="12" y1="9" x2="12" y2="13" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
          </svg>
          Character name is required — go back to Details.
        </div>
      )}
    </div>
  );
}

function ReviewPanel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{
      background: 'var(--color-bg)',
      border: '1px solid var(--color-border)',
      borderRadius: 6,
      padding: '0.875rem 1rem',
    }}>
      <p style={{
        fontSize: '0.6rem',
        fontFamily: 'var(--font-display)',
        letterSpacing: '0.15em',
        textTransform: 'uppercase',
        color: 'var(--color-text-dim)',
        margin: '0 0 0.6rem',
      }}>
        {title}
      </p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
        {children}
      </div>
    </div>
  );
}

function RR({ label, value, missing = false }: { label: string; value: string; missing?: boolean }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', alignItems: 'baseline' }}>
      {label && (
        <span style={{ fontSize: '0.72rem', color: 'var(--color-text-dim)', flexShrink: 0, fontFamily: 'var(--font-display)', letterSpacing: '0.05em' }}>
          {label}
        </span>
      )}
      <span style={{
        fontSize: '0.75rem',
        fontWeight: 600,
        color: missing ? 'var(--color-danger)' : 'var(--color-text)',
        textAlign: 'right',
        fontFamily: 'var(--font-display)',
        letterSpacing: '0.03em',
      }}>
        {value}
      </span>
    </div>
  );
}
