// ---------------------------------------------------------------------------
// LevelUpWizard — modal wizard for leveling up a character
// Handles: HP roll, new class features preview, ASI choice (at ASI levels),
//          subclass selection (at appropriate levels), multiclassing option.
// ---------------------------------------------------------------------------

import { useState, useEffect, useMemo } from 'react';
import type { CharacterClass, CharacterAbilityScores } from '../../types';
import type { RechargeType } from '@nomenomen/shared';
import { useLevelUp, useCreateFeature, useUpdateCharacter, useAddMulticlass } from '../../hooks/useCharacters';
import { useSrdClasses } from '../../hooks/useSrd';
import { useSrdClassFeatures, useSrdSubclasses } from '../../hooks/useSrd';
import type { SrdClassFeature } from '../../services/srd.service';
import {
  ABILITY_NAMES,
  ABILITY_LABELS,
  ABILITY_ABBREVIATIONS,
  abilityModifier,
  CLASS_NAMES,
  CLASS_HIT_DICE,
  MULTICLASS_PREREQUISITES,
  meetsMulticlassPrerequisite,
  multiclassPrerequisiteLabel,
  getClassProficiencies,
  getSpellSlotsForLevel,
} from '@nomenomen/shared';
import { SubclassPicker, SpellPicker, FeatPicker, OptionalFeaturePicker } from '../content/pickers';
import { useContentDetail } from '../../hooks/useContentLibrary';

// ── ASI levels per class ────────────────────────────────────────────────────

const ASI_LEVELS: Record<string, number[]> = {
  Fighter: [4, 6, 8, 12, 14, 16, 19],
  Rogue: [4, 8, 10, 12, 16, 19],
  default: [4, 8, 12, 16, 19],
};

function getAsiLevels(className: string): number[] {
  return ASI_LEVELS[className] ?? ASI_LEVELS['default'] ?? [4, 8, 12, 16, 19];
}

// ── Styling helpers ─────────────────────────────────────────────────────────

const overlay: React.CSSProperties = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(0,0,0,0.75)',
  backdropFilter: 'blur(4px)',
  zIndex: 9000,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: '1rem',
};

const modal: React.CSSProperties = {
  background: 'linear-gradient(155deg, var(--color-surface) 0%, var(--color-surface-alt) 100%)',
  border: '1px solid var(--color-border)',
  borderRadius: 14,
  padding: '2rem',
  width: '100%',
  maxWidth: 600,
  maxHeight: '90vh',
  overflowY: 'auto',
  position: 'relative',
};

const card: React.CSSProperties = {
  background: 'linear-gradient(145deg, var(--color-surface) 0%, var(--color-surface-alt) 100%)',
  border: '1px solid var(--color-border)',
  borderRadius: 8,
  padding: '0.875rem 1rem',
};

const sectionLabel: React.CSSProperties = {
  fontFamily: 'var(--font-display)',
  fontSize: '0.6rem',
  letterSpacing: '0.22em',
  textTransform: 'uppercase',
  color: 'var(--color-text-dim)',
  marginBottom: '0.6rem',
};

const input: React.CSSProperties = {
  background: 'var(--color-bg)',
  border: '1px solid var(--color-border)',
  color: 'var(--color-text)',
  borderRadius: 6,
  padding: '0.4rem 0.6rem',
  fontSize: '0.85rem',
  outline: 'none',
  fontFamily: 'var(--font-ui)',
};

// ── Feature card ─────────────────────────────────────────────────────────────

function FeatureCard({ feature }: { feature: SrdClassFeature }) {
  const [expanded, setExpanded] = useState(false);
  const isASI = feature.name.toLowerCase().includes('ability score improvement');
  return (
    <div
      style={{
        ...card,
        borderLeft: isASI ? '2px solid var(--color-gold)' : '2px solid var(--color-primary)',
        cursor: feature.description ? 'pointer' : 'default',
      }}
      onClick={() => feature.description && setExpanded((e) => !e)}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
        <span
          style={{
            fontSize: '0.75rem',
            color: isASI ? 'var(--color-gold)' : 'var(--color-primary-hover)',
          }}
        >
          {isASI ? '✦' : '◈'}
        </span>
        <span
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: '0.88rem',
            fontWeight: 600,
            flex: 1,
          }}
        >
          {feature.name}
        </span>
        {feature.hasUses && (
          <span
            style={{
              fontSize: '0.6rem',
              padding: '0.05rem 0.35rem',
              borderRadius: 3,
              background: 'rgba(201,168,76,0.1)',
              color: 'var(--color-gold)',
              border: '1px solid rgba(201,168,76,0.25)',
            }}
          >
            uses
          </span>
        )}
        {feature.description && (
          <span style={{ fontSize: '0.65rem', color: 'var(--color-text-dim)', opacity: 0.6 }}>
            {expanded ? '▲' : '▼'}
          </span>
        )}
      </div>
      {expanded && feature.description && (
        <p
          style={{
            marginTop: '0.6rem',
            fontSize: '0.8rem',
            color: 'var(--color-text-muted)',
            fontFamily: 'var(--font-body)',
            lineHeight: 1.55,
            borderTop: '1px solid var(--color-border)',
            paddingTop: '0.6rem',
          }}
        >
          {feature.description}
        </p>
      )}
    </div>
  );
}

// ── ASI chooser ───────────────────────────────────────────────────────────────

function AsiChooser({
  abilityScores,
  asiPoints,
  asiDeltas,
  onChange,
}: {
  abilityScores: CharacterAbilityScores;
  asiPoints: number;
  asiDeltas: Partial<Record<string, number>>;
  onChange: (deltas: Partial<Record<string, number>>) => void;
}) {
  const used = Object.values(asiDeltas).reduce((s: number, v) => s + (v ?? 0), 0);
  const remaining = asiPoints - used;

  const adjust = (ability: string, delta: number) => {
    const current = asiDeltas[ability] ?? 0;
    const newVal = current + delta;
    if (newVal < 0) return;
    if (delta > 0 && remaining <= 0) return;
    const newDeltas = { ...asiDeltas, [ability]: newVal };
    if (newVal === 0) delete newDeltas[ability];
    onChange(newDeltas);
  };

  return (
    <div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '0.75rem',
        }}
      >
        <span style={sectionLabel}>Assign {asiPoints} Points</span>
        <span
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: '0.78rem',
            color: remaining === 0 ? 'var(--color-success)' : 'var(--color-gold)',
          }}
        >
          {remaining} remaining
        </span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem' }}>
        {ABILITY_NAMES.map((ability: string) => {
          const base = abilityScores[ability as keyof CharacterAbilityScores] as number;
          const delta = asiDeltas[ability] ?? 0;
          const newScore = base + delta;
          return (
            <div key={ability} style={{ ...card, textAlign: 'center', padding: '0.6rem 0.4rem' }}>
              <div
                style={{
                  fontSize: '0.58rem',
                  fontFamily: 'var(--font-display)',
                  letterSpacing: '0.2em',
                  color: 'var(--color-text-dim)',
                  textTransform: 'uppercase',
                  marginBottom: '0.2rem',
                }}
              >
                {ABILITY_ABBREVIATIONS[ability as keyof typeof ABILITY_ABBREVIATIONS]}
              </div>
              <div
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: '1.1rem',
                  fontWeight: 700,
                  color: delta > 0 ? 'var(--color-success)' : 'var(--color-text)',
                }}
              >
                {newScore}
                {delta > 0 && (
                  <span
                    style={{ fontSize: '0.65rem', color: 'var(--color-success)', marginLeft: 2 }}
                  >
                    +{delta}
                  </span>
                )}
              </div>
              <div
                style={{
                  fontSize: '0.6rem',
                  color: 'var(--color-text-dim)',
                  marginBottom: '0.35rem',
                }}
              >
                mod {abilityModifier(newScore) >= 0 ? '+' : ''}
                {abilityModifier(newScore)}
              </div>
              <div style={{ display: 'flex', gap: '0.2rem', justifyContent: 'center' }}>
                <button
                  onClick={() => adjust(ability, -1)}
                  disabled={delta === 0}
                  style={{
                    ...input,
                    padding: '0.1rem 0.4rem',
                    cursor: 'pointer',
                    opacity: delta === 0 ? 0.3 : 1,
                  }}
                >
                  −
                </button>
                <button
                  onClick={() => adjust(ability, 1)}
                  disabled={remaining === 0 || newScore >= 20}
                  style={{
                    ...input,
                    padding: '0.1rem 0.4rem',
                    cursor: 'pointer',
                    opacity: remaining === 0 || newScore >= 20 ? 0.3 : 1,
                  }}
                >
                  +
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Subclass chooser ──────────────────────────────────────────────────────────

interface SubclassOption {
  id: string;
  name: string;
  description: string | null;
  subclassLevel: number;
}

function SubclassChooser({
  classId,
  selected,
  onSelect,
}: {
  classId: string;
  selected: string;
  onSelect: (name: string) => void;
}) {
  const { data, isLoading } = useSrdSubclasses(classId);
  const subclasses: SubclassOption[] = (data?.subclasses as SubclassOption[] | undefined) ?? [];
  const [expanded, setExpanded] = useState<string | null>(null);

  if (isLoading) {
    return (
      <p style={{ fontSize: '0.8rem', color: 'var(--color-text-dim)', fontStyle: 'italic' }}>
        Loading subclasses…
      </p>
    );
  }

  if (subclasses.length === 0) {
    return (
      <p style={{ fontSize: '0.8rem', color: 'var(--color-text-dim)', fontStyle: 'italic' }}>
        No subclasses available in the reference data. You can set a subclass later from your
        character sheet.
      </p>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
      {subclasses.map((sc) => {
        const isSelected = selected === sc.name;
        const isExpanded = expanded === sc.id;
        return (
          <div
            key={sc.id}
            style={{
              ...card,
              borderLeft: `2px solid ${isSelected ? 'var(--color-gold)' : 'var(--color-border)'}`,
              cursor: 'pointer',
              transition: 'border-color 0.2s ease',
            }}
            onClick={() => onSelect(isSelected ? '' : sc.name)}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span
                style={{
                  fontSize: '0.7rem',
                  color: isSelected ? 'var(--color-gold)' : 'var(--color-text-dim)',
                }}
              >
                {isSelected ? '◆' : '◇'}
              </span>
              <span
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  flex: 1,
                  color: isSelected ? 'var(--color-gold)' : 'var(--color-text)',
                }}
              >
                {sc.name}
              </span>
              {sc.description && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setExpanded(isExpanded ? null : sc.id);
                  }}
                  style={{
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    fontSize: '0.6rem',
                    color: 'var(--color-text-dim)',
                    padding: '0 0.2rem',
                  }}
                >
                  {isExpanded ? '▲' : '▼'}
                </button>
              )}
            </div>
            {isExpanded && sc.description && (
              <p
                style={{
                  marginTop: '0.5rem',
                  fontSize: '0.78rem',
                  color: 'var(--color-text-muted)',
                  fontFamily: 'var(--font-body)',
                  lineHeight: 1.55,
                  borderTop: '1px solid var(--color-border)',
                  paddingTop: '0.5rem',
                }}
              >
                {sc.description}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ── Class selector for multiclassing ─────────────────────────────────────────

function MulticlassSelector({
  existingClassNames,
  abilityScores,
  selectedClass,
  onSelect,
}: {
  existingClassNames: string[];
  abilityScores: CharacterAbilityScores;
  selectedClass: string;
  onSelect: (name: string) => void;
}) {
  const abilityMap: Record<string, number> = {
    strength: abilityScores.strength,
    dexterity: abilityScores.dexterity,
    constitution: abilityScores.constitution,
    intelligence: abilityScores.intelligence,
    wisdom: abilityScores.wisdom,
    charisma: abilityScores.charisma,
  };

  const availableClasses = CLASS_NAMES.filter(
    (cn) => !existingClassNames.some((e) => e.toLowerCase() === cn.toLowerCase()),
  );

  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.4rem' }}>
        {availableClasses.map((cn) => {
          const meetsReq = meetsMulticlassPrerequisite(cn, abilityMap);
          const prereqLabel = multiclassPrerequisiteLabel(cn);
          const hitDie = CLASS_HIT_DICE[cn as keyof typeof CLASS_HIT_DICE] ?? 8;
          const isSelected = selectedClass === cn;

          return (
            <div
              key={cn}
              style={{
                ...card,
                borderLeft: `2px solid ${
                  isSelected
                    ? 'var(--color-primary)'
                    : meetsReq
                      ? 'var(--color-border)'
                      : 'rgba(220,60,60,0.3)'
                }`,
                opacity: meetsReq ? 1 : 0.55,
                cursor: meetsReq ? 'pointer' : 'not-allowed',
                transition: 'border-color 0.2s ease',
              }}
              onClick={() => meetsReq && onSelect(isSelected ? '' : cn)}
              title={!meetsReq ? `Requires: ${prereqLabel}` : undefined}
            >
              <div
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: '0.82rem',
                  fontWeight: 600,
                  color: isSelected ? 'var(--color-primary-hover)' : 'var(--color-text)',
                  marginBottom: '0.2rem',
                }}
              >
                {cn}
              </div>
              <div style={{ fontSize: '0.65rem', color: 'var(--color-text-dim)', lineHeight: 1.4 }}>
                d{hitDie} hit die
              </div>
              <div
                style={{
                  fontSize: '0.6rem',
                  color: meetsReq ? 'var(--color-text-dim)' : 'var(--color-danger)',
                  marginTop: '0.2rem',
                  fontFamily: 'var(--font-display)',
                  letterSpacing: '0.04em',
                }}
              >
                {meetsReq ? prereqLabel : `✗ ${prereqLabel}`}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

interface LevelUpWizardProps {
  characterId: string;
  characterName: string;
  currentLevel: number;
  classes: CharacterClass[];
  abilityScores: CharacterAbilityScores;
  onClose: () => void;
  campaignId?: string;
}

export function LevelUpWizard({
  characterId,
  characterName,
  currentLevel,
  classes,
  abilityScores,
  onClose,
  campaignId,
}: LevelUpWizardProps) {
  const [targetLevel, setTargetLevel] = useState(currentLevel + 1);
  const newLevel = targetLevel;
  const levelsToGain = targetLevel - currentLevel;
  const primaryClass = classes.find((c) => c.isPrimary) ?? classes[0];

  // ── Multiclass mode toggle ─────────────────────────────────────────────────
  const [levelMode, setLevelMode] = useState<'existing' | 'new'>('existing');

  // For "existing class" mode: which class to level up
  const [targetClassId, setTargetClassId] = useState<string | undefined>(
    primaryClass?.id,
  );
  const targetClass =
    levelMode === 'existing'
      ? (classes.find((c) => c.id === targetClassId) ?? primaryClass)
      : undefined;
  const newClassLevel = ((targetClass?.level ?? currentLevel) + levelsToGain);

  // For "new class" mode
  const [newClassName, setNewClassName] = useState('');
  const newClassData = newClassName ? getClassProficiencies(newClassName) : null;
  const newClassHitDie = newClassData?.hitDie ?? 8;

  // ── Queries ──────────────────────────────────────────────────────────────
  const srdClassesQuery = useSrdClasses();

  // Find the SRD class record to get its ID for features lookup
  const srdClass = srdClassesQuery.data?.classes?.find(
    (c: { name: string; id: string; hitDie: number }) =>
      c.name.toLowerCase() === (targetClass?.className ?? '').toLowerCase(),
  );

  const featuresQuery = useSrdClassFeatures(
    levelMode === 'existing' ? (srdClass?.id ?? '') : '',
    { level: levelMode === 'existing' ? newClassLevel : undefined },
  );

  // Subclass selection logic
  const subclassLevel = targetClass
    ? getClassProficiencies(targetClass.className).subclassLevel
    : 3;
  const isSubclassLevel =
    levelMode === 'existing' &&
    newClassLevel === subclassLevel &&
    !targetClass?.subclassName;

  const [selectedSubclass, setSelectedSubclass] = useState('');

  // ── Mutations ─────────────────────────────────────────────────────────────
  const levelUpMutation = useLevelUp(characterId);
  const addMulticlassMutation = useAddMulticlass(characterId);
  const createFeatureMutation = useCreateFeature(characterId);
  const updateCharacterMutation = useUpdateCharacter();

  // ── Local state ──────────────────────────────────────────────────────────
  const hitDie = levelMode === 'existing' ? (srdClass?.hitDie ?? 8) : newClassHitDie;
  const [hpChoice, setHpChoice] = useState<'average' | 'roll'>('average');
  const [hpRoll, setHpRoll] = useState<number>(Math.ceil(hitDie / 2) + 1);

  const newFeatures: SrdClassFeature[] = featuresQuery.data?.features ?? [];
  const asiLevels = getAsiLevels(targetClass?.className ?? '');
  const isAsiLevel = levelMode === 'existing' && asiLevels.includes(newClassLevel);

  // For ASI: 2 points total (standard rule)
  const [asiDeltas, setAsiDeltas] = useState<Partial<Record<string, number>>>({});
  const asiPointsTotal = 2;
  const asiPointsUsed = Object.values(asiDeltas).reduce((s: number, v) => s + (v ?? 0), 0);

  // ── New state: ASI vs Feat choice ──────────────────────────────────────
  const [featChoice, setFeatChoice] = useState<'asi' | 'feat'>('asi');
  const [selectedFeat, setSelectedFeat] = useState<{ id: string; name: string; data: Record<string, unknown> } | null>(null);
  const [showFeatPicker, setShowFeatPicker] = useState(false);

  // ── New state: Spell picker for casters ────────────────────────────────
  const [newSpells, setNewSpells] = useState<Array<{ id: string; name: string; data: Record<string, unknown> }>>([]);
  const [showSpellPicker, setShowSpellPicker] = useState(false);

  // ── New state: Optional feature picker ─────────────────────────────────
  const [selectedOptionalFeatures, setSelectedOptionalFeatures] = useState<Array<{ id: string; name: string; data: Record<string, unknown> }>>([]);
  const [showOptFeaturePicker, setShowOptFeaturePicker] = useState(false);

  // ── New state: SubclassPicker (content picker) toggle ──────────────────
  const [showSubclassPicker, setShowSubclassPicker] = useState(false);

  // ── Spellcasting detection ─────────────────────────────────────────────
  const targetClassName = targetClass?.className ?? '';
  const spellSlotsAtNewLevel = useMemo(
    () => (levelMode === 'existing' && targetClassName ? getSpellSlotsForLevel(targetClassName, newClassLevel) : {}),
    [levelMode, targetClassName, newClassLevel],
  );
  const isCasterClass = Object.keys(spellSlotsAtNewLevel).length > 0;
  const maxSpellLevel = isCasterClass ? Math.max(...Object.keys(spellSlotsAtNewLevel).map(Number)) : 0;

  // ── Optional feature progression detection ─────────────────────────────
  // Fetch enriched class data from content library when campaignId available
  const classContentQuery = useContentDetail(
    campaignId ?? '',
    'class',
    srdClass?.id ?? '',
  );
  const enrichedClassData = classContentQuery.data?.content?.resolvedData;

  // Check if this level has optional feature progression entries
  const optionalFeatureAtLevel = useMemo(() => {
    if (!enrichedClassData || levelMode !== 'existing') return null;
    const ofp = enrichedClassData.optionalfeatureProgression;
    if (!Array.isArray(ofp)) return null;
    // Check each feature type's progression for this level
    for (const entry of ofp) {
      if (typeof entry !== 'object' || entry === null) continue;
      const e = entry as { featureType?: string; progression?: Record<string, number> };
      if (e.progression && e.featureType) {
        const levelStr = String(newClassLevel);
        if (e.progression[levelStr] && e.progression[levelStr] > 0) {
          return { featureType: e.featureType, count: e.progression[levelStr] };
        }
      }
    }
    return null;
  }, [enrichedClassData, levelMode, newClassLevel]);

  // Reset ASI when closing/reopening
  useEffect(() => {
    setAsiDeltas({});
    setSelectedSubclass('');
    setFeatChoice('asi');
    setSelectedFeat(null);
    setNewSpells([]);
    setSelectedOptionalFeatures([]);
  }, [characterId]);

  // Update hp roll default when hitDie changes
  useEffect(() => {
    setHpRoll(Math.ceil(hitDie / 2) + 1);
  }, [hitDie]);

  // ── Submit ────────────────────────────────────────────────────────────────
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [result, setResult] = useState<{ hpGained: number } | null>(null);

  const canSubmit =
    levelMode === 'new'
      ? !!newClassName
      : !isAsiLevel || (featChoice === 'asi' ? asiPointsUsed === asiPointsTotal : !!selectedFeat);

  const handleLevelUp = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const conScore = abilityScores.constitution;

      if (levelMode === 'new') {
        // Multiclass: add a new class
        const mcResult = await addMulticlassMutation.mutateAsync({
          className: newClassName,
          hpRoll: hpChoice === 'roll' ? hpRoll : undefined,
          conScore,
        });
        setResult({ hpGained: mcResult.hitPointsGained });
        setDone(true);
        return;
      }

      // Standard level-up — apply each level sequentially
      let totalHpGained = 0;
      for (let i = 0; i < levelsToGain; i++) {
        const lvResult = await levelUpMutation.mutateAsync({
          classId: targetClassId,
          hpRoll: i === levelsToGain - 1 && hpChoice === 'roll' ? hpRoll : undefined,
          conScore,
        });
        totalHpGained += lvResult.hitPointsGained;
      }

      // Add new features to the character
      for (const feat of newFeatures) {
        if (feat.name.toLowerCase().includes('ability score improvement')) continue;
        await createFeatureMutation.mutateAsync({
          name: feat.name,
          description: feat.description ?? undefined,
          source: 'class',
          recharge: feat.recharge !== 'none' ? (feat.recharge as RechargeType) : undefined,
        });
      }

      // Apply ASI or Feat if applicable
      if (isAsiLevel) {
        if (featChoice === 'asi' && asiPointsUsed > 0) {
          const abilityScoreUpdates: Partial<Record<string, number>> = {};
          for (const [ability, delta] of Object.entries(asiDeltas)) {
            if (delta && delta > 0) {
              abilityScoreUpdates[ability] =
                (abilityScores[ability as keyof CharacterAbilityScores] as number) + delta;
            }
          }
          if (Object.keys(abilityScoreUpdates).length > 0) {
            await updateCharacterMutation.mutateAsync({
              id: characterId,
              input: { abilityScores: abilityScoreUpdates },
            });
          }
        } else if (featChoice === 'feat' && selectedFeat) {
          await createFeatureMutation.mutateAsync({
            name: `Feat: ${selectedFeat.name}`,
            description: `Feat selected in place of Ability Score Improvement at level ${newClassLevel}.`,
            source: 'class',
          });
        }
      }

      // Save subclass if chosen at the appropriate level
      if (isSubclassLevel && selectedSubclass && targetClass) {
        // Update the class entry with the chosen subclass via character update
        // The subclassName lives on the CharacterClass row; we use the level-up
        // endpoint which already handled the level. We patch via the character
        // update with a special payload — or we call a class update if available.
        // For now, save it as a character feature note + update the class row
        // through a PATCH to the character (which supports abilityScores).
        // We'll store it as a feature so it's visible immediately.
        await createFeatureMutation.mutateAsync({
          name: `Subclass: ${selectedSubclass}`,
          description: `${targetClass.className} subclass selected at level ${newClassLevel}.`,
          source: 'class',
        });
      }

      // Save new spells learned
      for (const spell of newSpells) {
        await createFeatureMutation.mutateAsync({
          name: `Spell: ${spell.name}`,
          description: `Spell learned at ${targetClass?.className ?? 'class'} level ${newClassLevel}.`,
          source: 'class',
        });
      }

      // Save optional features chosen
      for (const optFeat of selectedOptionalFeatures) {
        await createFeatureMutation.mutateAsync({
          name: optFeat.name,
          description: `Optional feature selected at ${targetClass?.className ?? 'class'} level ${newClassLevel}.`,
          source: 'class',
        });
      }

      setResult({ hpGained: totalHpGained });
      setDone(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong');
    } finally {
      setSubmitting(false);
    }
  };

  // ── Render ────────────────────────────────────────────────────────────────

  const existingClassNames = classes.map((c) => c.className);

  return (
    <div
      style={overlay}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div style={modal}>
        {/* Top accent */}
        <div
          aria-hidden
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: 2,
            borderRadius: '14px 14px 0 0',
            background:
              'linear-gradient(90deg, var(--color-gold), var(--color-primary), transparent)',
          }}
        />

        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            marginBottom: '1.5rem',
          }}
        >
          <div>
            <h2
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: '1.35rem',
                fontWeight: 700,
                letterSpacing: '0.08em',
                marginBottom: '0.25rem',
              }}
              className="text-shimmer-gold"
            >
              Level Up
            </h2>
            <p
              style={{
                fontSize: '0.8rem',
                color: 'var(--color-text-dim)',
                fontFamily: 'var(--font-display)',
                letterSpacing: '0.04em',
              }}
            >
              {characterName} · Level {currentLevel} →{' '}
              <span style={{ color: 'var(--color-gold)' }}>{newLevel}</span>
              {levelMode === 'existing' && targetClass && (
                <span style={{ marginLeft: '0.5rem', opacity: 0.7 }}>
                  ({targetClass.className} {targetClass.level} → {newClassLevel})
                </span>
              )}
            </p>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              color: 'var(--color-text-dim)',
              fontSize: '1.1rem',
              lineHeight: 1,
              padding: '0.2rem',
            }}
          >
            ✕
          </button>
        </div>

        {done && result ? (
          // ── Success state ─────────────────────────────────────────────────
          <div style={{ textAlign: 'center', padding: '1.5rem 0' }}>
            <div style={{ fontSize: '3rem', marginBottom: '0.75rem' }}>✦</div>
            <h3
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: '1.2rem',
                fontWeight: 700,
                color: 'var(--color-gold)',
                marginBottom: '0.5rem',
              }}
            >
              Level {newLevel} Achieved!{levelsToGain > 1 && ` (${levelsToGain} levels gained)`}
            </h3>
            <p
              style={{
                fontSize: '0.88rem',
                color: 'var(--color-text-muted)',
                marginBottom: '1.5rem',
              }}
            >
              +{result.hpGained} HP gained
              {levelMode === 'new' && newClassName && ` · ${newClassName} added`}
              {levelMode === 'existing' &&
                newFeatures.length > 0 &&
                ` · ${newFeatures.length} new feature${newFeatures.length > 1 ? 's' : ''} added`}
              {selectedFeat && ` · Feat: ${selectedFeat.name}`}
              {newSpells.length > 0 && ` · ${newSpells.length} spell${newSpells.length > 1 ? 's' : ''} learned`}
              {selectedOptionalFeatures.length > 0 && ` · ${selectedOptionalFeatures.length} optional feature${selectedOptionalFeatures.length > 1 ? 's' : ''}`}
            </p>
            <button
              onClick={onClose}
              className="btn-fantasy"
              style={{ fontSize: '0.82rem', padding: '0.55rem 1.5rem' }}
            >
              Continue
            </button>
          </div>
        ) : (
          <>
            {/* ── Multiclass toggle ──────────────────────────────────────── */}
            {currentLevel >= 1 && (
              <section style={{ marginBottom: '1.5rem' }}>
                <div style={sectionLabel}>Level Type</div>
                <div
                  style={{
                    ...card,
                    display: 'flex',
                    gap: '0.5rem',
                    flexWrap: 'wrap',
                  }}
                >
                  <button
                    onClick={() => setLevelMode('existing')}
                    style={{
                      flex: 1,
                      padding: '0.55rem 0.75rem',
                      borderRadius: 6,
                      border: `1px solid ${levelMode === 'existing' ? 'var(--color-primary)' : 'var(--color-border)'}`,
                      background:
                        levelMode === 'existing'
                          ? 'rgba(124,92,191,0.12)'
                          : 'var(--color-surface)',
                      cursor: 'pointer',
                      fontFamily: 'var(--font-display)',
                      fontSize: '0.78rem',
                      color:
                        levelMode === 'existing'
                          ? 'var(--color-primary-hover)'
                          : 'var(--color-text-muted)',
                      transition: 'all 0.2s ease',
                    }}
                  >
                    Level existing class
                    {classes.length > 0 && (
                      <div
                        style={{
                          fontSize: '0.6rem',
                          color: 'var(--color-text-dim)',
                          marginTop: 2,
                          fontFamily: 'var(--font-ui)',
                        }}
                      >
                        {classes.map((c) => `${c.className} ${c.level}`).join(' / ')}
                      </div>
                    )}
                  </button>
                  <button
                    onClick={() => { setLevelMode('new'); setNewClassName(''); }}
                    style={{
                      flex: 1,
                      padding: '0.55rem 0.75rem',
                      borderRadius: 6,
                      border: `1px solid ${levelMode === 'new' ? 'var(--color-gold)' : 'var(--color-border)'}`,
                      background:
                        levelMode === 'new' ? 'rgba(201,168,76,0.08)' : 'var(--color-surface)',
                      cursor: 'pointer',
                      fontFamily: 'var(--font-display)',
                      fontSize: '0.78rem',
                      color:
                        levelMode === 'new' ? 'var(--color-gold)' : 'var(--color-text-muted)',
                      transition: 'all 0.2s ease',
                    }}
                  >
                    Multiclass — add new class
                    <div
                      style={{
                        fontSize: '0.6rem',
                        color: 'var(--color-text-dim)',
                        marginTop: 2,
                        fontFamily: 'var(--font-ui)',
                      }}
                    >
                      Requires ability score prerequisites
                    </div>
                  </button>
                </div>
              </section>
            )}

            {/* ── Target Level Selector ─────────────────────────────── */}
            {levelMode === 'existing' && (
              <section style={{ marginBottom: '1.5rem' }}>
                <div style={sectionLabel}>Target Level</div>
                <div style={{ ...card, display: 'flex', alignItems: 'center', gap: '1rem' }}>
                  <span style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)' }}>
                    Level {currentLevel} →
                  </span>
                  <select
                    value={targetLevel}
                    onChange={(e) => setTargetLevel(Number(e.target.value))}
                    style={{ ...input, minWidth: 80 }}
                  >
                    {Array.from({ length: 20 - currentLevel }, (_, i) => currentLevel + 1 + i).map((lvl) => (
                      <option key={lvl} value={lvl}>Level {lvl}</option>
                    ))}
                  </select>
                  <span style={{ fontSize: '0.75rem', color: 'var(--color-text-dim)' }}>
                    ({levelsToGain} level{levelsToGain > 1 ? 's' : ''})
                  </span>
                </div>
              </section>
            )}

            {/* ── Level Progression Preview ────────────────────────────── */}
            {levelMode === 'existing' && levelsToGain > 1 && (
              <section style={{ marginBottom: '1.5rem' }}>
                <div style={sectionLabel}>Level Progression Preview</div>
                <div style={{ ...card, display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {Array.from({ length: levelsToGain }, (_, i) => {
                    const lvl = currentLevel + 1 + i;
                    const isAsi = asiLevels.includes(lvl);
                    const isSub = lvl === subclassLevel && !targetClass?.subclassName;
                    return (
                      <div key={lvl} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.3rem 0', borderBottom: i < levelsToGain - 1 ? '1px solid var(--color-border)' : 'none' }}>
                        <span style={{ fontFamily: 'var(--font-display)', fontSize: '0.8rem', fontWeight: 700, minWidth: 60, color: 'var(--color-primary-hover)' }}>
                          Lvl {lvl}
                        </span>
                        <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', flex: 1 }}>
                          +HP ({Math.ceil(hitDie / 2) + 1} avg)
                          {isAsi ? ' · ASI / Feat' : ''}
                          {isSub ? ' · Subclass' : ''}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* ── Existing class selector (if multiple classes) ─────────── */}
            {levelMode === 'existing' && classes.length > 1 && (
              <section style={{ marginBottom: '1.5rem' }}>
                <div style={sectionLabel}>Which class gains a level?</div>
                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                  {classes.map((cls) => (
                    <button
                      key={cls.id}
                      onClick={() => setTargetClassId(cls.id)}
                      style={{
                        padding: '0.45rem 0.8rem',
                        borderRadius: 6,
                        border: `1px solid ${targetClassId === cls.id ? 'var(--color-primary)' : 'var(--color-border)'}`,
                        background:
                          targetClassId === cls.id
                            ? 'rgba(124,92,191,0.12)'
                            : 'var(--color-surface)',
                        cursor: 'pointer',
                        fontFamily: 'var(--font-display)',
                        fontSize: '0.78rem',
                        color:
                          targetClassId === cls.id
                            ? 'var(--color-primary-hover)'
                            : 'var(--color-text-muted)',
                      }}
                    >
                      {cls.className} {cls.level}
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* ── New class selector (multiclass) ──────────────────────── */}
            {levelMode === 'new' && (
              <section style={{ marginBottom: '1.5rem' }}>
                <div style={sectionLabel}>Choose your new class</div>
                <MulticlassSelector
                  existingClassNames={existingClassNames}
                  abilityScores={abilityScores}
                  selectedClass={newClassName}
                  onSelect={setNewClassName}
                />
                {newClassName && (
                  <div
                    style={{
                      marginTop: '0.75rem',
                      padding: '0.6rem 0.75rem',
                      borderRadius: 6,
                      background: 'rgba(201,168,76,0.07)',
                      border: '1px solid rgba(201,168,76,0.2)',
                      fontSize: '0.78rem',
                      color: 'var(--color-text-muted)',
                    }}
                  >
                    You will gain Level 1 of{' '}
                    <strong style={{ color: 'var(--color-gold)' }}>{newClassName}</strong> (d
                    {newClassHitDie} hit die). Multiclass proficiency rules apply.
                  </div>
                )}
              </section>
            )}

            {/* ── HP Section ─────────────────────────────────────────────── */}
            <section style={{ marginBottom: '1.5rem' }}>
              <div style={sectionLabel}>Hit Points</div>
              <div
                style={{
                  ...card,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '1rem',
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                      cursor: 'pointer',
                      fontFamily: 'var(--font-display)',
                      fontSize: '0.8rem',
                    }}
                  >
                    <input
                      type="radio"
                      checked={hpChoice === 'average'}
                      onChange={() => setHpChoice('average')}
                      style={{ accentColor: 'var(--color-primary)' }}
                    />
                    Average ({Math.ceil(hitDie / 2) + 1})
                  </label>
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                      cursor: 'pointer',
                      fontFamily: 'var(--font-display)',
                      fontSize: '0.8rem',
                    }}
                  >
                    <input
                      type="radio"
                      checked={hpChoice === 'roll'}
                      onChange={() => {
                        setHpChoice('roll');
                        setHpRoll(Math.ceil(hitDie / 2) + 1);
                      }}
                      style={{ accentColor: 'var(--color-primary)' }}
                    />
                    Roll d{hitDie}
                  </label>
                </div>
                {hpChoice === 'roll' && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <input
                      type="number"
                      min={1}
                      max={hitDie}
                      value={hpRoll}
                      onChange={(e) =>
                        setHpRoll(Math.max(1, Math.min(hitDie, Number(e.target.value))))
                      }
                      style={{ ...input, width: 60, textAlign: 'center' }}
                    />
                    <span
                      style={{
                        fontSize: '0.75rem',
                        color: 'var(--color-text-dim)',
                        fontFamily: 'var(--font-display)',
                      }}
                    >
                      1–{hitDie}
                    </span>
                  </div>
                )}
                <div
                  style={{
                    marginLeft: 'auto',
                    fontFamily: 'var(--font-display)',
                    fontSize: '0.85rem',
                    color: 'var(--color-success)',
                  }}
                >
                  +{hpChoice === 'average' ? Math.ceil(hitDie / 2) + 1 : hpRoll} + CON mod
                </div>
              </div>
            </section>

            {/* ── New Features (existing class only) ──────────────────────── */}
            {levelMode === 'existing' && (
              <>
                {featuresQuery.isLoading ? (
                  <div
                    style={{
                      marginBottom: '1.5rem',
                      textAlign: 'center',
                      color: 'var(--color-text-dim)',
                      fontFamily: 'var(--font-display)',
                      fontSize: '0.8rem',
                      padding: '1rem',
                    }}
                  >
                    Loading features…
                  </div>
                ) : newFeatures.length > 0 ? (
                  <section style={{ marginBottom: '1.5rem' }}>
                    <div style={sectionLabel}>New Features at Level {newClassLevel}</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                      {newFeatures.map((feat) => (
                        <FeatureCard key={feat.id} feature={feat} />
                      ))}
                    </div>
                  </section>
                ) : srdClass && !featuresQuery.isLoading ? (
                  <section style={{ marginBottom: '1.5rem' }}>
                    <div style={sectionLabel}>New Features at Level {newClassLevel}</div>
                    <p
                      style={{
                        fontSize: '0.82rem',
                        color: 'var(--color-text-dim)',
                        fontFamily: 'var(--font-body)',
                        fontStyle: 'italic',
                      }}
                    >
                      No new class features at this level.
                    </p>
                  </section>
                ) : null}

                {/* ── Subclass Selection ─────────────────────────────────── */}
                {isSubclassLevel && srdClass && (
                  <section style={{ marginBottom: '1.5rem' }}>
                    <div
                      style={{
                        ...card,
                        borderLeft: '2px solid var(--color-gold)',
                        marginBottom: 0,
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.5rem',
                          marginBottom: '0.875rem',
                        }}
                      >
                        <span style={{ fontSize: '0.8rem', color: 'var(--color-gold)' }}>✦</span>
                        <span
                          style={{
                            fontFamily: 'var(--font-display)',
                            fontSize: '0.9rem',
                            fontWeight: 600,
                          }}
                        >
                          Choose Your Subclass
                        </span>
                      </div>
                      <p
                        style={{
                          fontSize: '0.78rem',
                          color: 'var(--color-text-dim)',
                          marginBottom: '0.875rem',
                          fontFamily: 'var(--font-body)',
                        }}
                      >
                        At level {subclassLevel}, {targetClass?.className}s choose a subclass that
                        defines their specialization.
                        {selectedSubclass && (
                          <span style={{ color: 'var(--color-gold)', marginLeft: 4 }}>
                            Selected: {selectedSubclass}
                          </span>
                        )}
                      </p>

                      {/* Use content picker SubclassPicker when campaignId available */}
                      {campaignId ? (
                        <>
                          {selectedSubclass ? (
                            <div
                              style={{
                                ...card,
                                borderLeft: '2px solid var(--color-gold)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: '0.5rem',
                              }}
                            >
                              <div>
                                <span
                                  style={{
                                    fontFamily: 'var(--font-display)',
                                    fontSize: '0.85rem',
                                    fontWeight: 600,
                                    color: 'var(--color-gold)',
                                  }}
                                >
                                  {selectedSubclass}
                                </span>
                                <div style={{ fontSize: '0.68rem', color: 'var(--color-text-dim)', marginTop: 2 }}>
                                  Selected subclass
                                </div>
                              </div>
                              <button
                                onClick={() => setShowSubclassPicker(true)}
                                style={{
                                  ...input,
                                  cursor: 'pointer',
                                  fontSize: '0.72rem',
                                  padding: '0.3rem 0.6rem',
                                }}
                              >
                                Change
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() => setShowSubclassPicker(true)}
                              style={{
                                width: '100%',
                                padding: '0.75rem',
                                borderRadius: 6,
                                border: '1px dashed var(--color-gold)',
                                background: 'rgba(201,168,76,0.06)',
                                cursor: 'pointer',
                                fontFamily: 'var(--font-display)',
                                fontSize: '0.8rem',
                                color: 'var(--color-gold)',
                                transition: 'all 0.2s ease',
                              }}
                            >
                              Browse & Select a Subclass
                            </button>
                          )}
                          <SubclassPicker
                            campaignId={campaignId}
                            className={targetClass?.className ?? ''}
                            isOpen={showSubclassPicker}
                            onClose={() => setShowSubclassPicker(false)}
                            onSelect={(sub) => {
                              setSelectedSubclass(sub.name);
                              setShowSubclassPicker(false);
                            }}
                          />
                        </>
                      ) : (
                        <SubclassChooser
                          classId={srdClass.id}
                          selected={selectedSubclass}
                          onSelect={setSelectedSubclass}
                        />
                      )}
                    </div>
                  </section>
                )}

                {/* ── ASI / Feat Chooser ─────────────────────────────────── */}
                {isAsiLevel && (
                  <section style={{ marginBottom: '1.5rem' }}>
                    <div style={{ ...card, borderLeft: '2px solid var(--color-gold)' }}>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.5rem',
                          marginBottom: '0.75rem',
                        }}
                      >
                        <span style={{ fontSize: '0.8rem', color: 'var(--color-gold)' }}>✦</span>
                        <span
                          style={{
                            fontFamily: 'var(--font-display)',
                            fontSize: '0.9rem',
                            fontWeight: 600,
                          }}
                        >
                          Ability Score Improvement
                        </span>
                      </div>

                      {/* ASI / Feat toggle tabs */}
                      <div
                        style={{
                          display: 'flex',
                          gap: '0.25rem',
                          marginBottom: '0.875rem',
                          borderRadius: 6,
                          overflow: 'hidden',
                          border: '1px solid var(--color-border)',
                        }}
                      >
                        <button
                          onClick={() => { setFeatChoice('asi'); setSelectedFeat(null); }}
                          style={{
                            flex: 1,
                            padding: '0.45rem 0.6rem',
                            border: 'none',
                            cursor: 'pointer',
                            fontFamily: 'var(--font-display)',
                            fontSize: '0.75rem',
                            letterSpacing: '0.04em',
                            background: featChoice === 'asi'
                              ? 'rgba(201,168,76,0.15)'
                              : 'var(--color-surface)',
                            color: featChoice === 'asi'
                              ? 'var(--color-gold)'
                              : 'var(--color-text-muted)',
                            borderRight: '1px solid var(--color-border)',
                            transition: 'all 0.2s ease',
                          }}
                        >
                          Ability Score Increase
                        </button>
                        <button
                          onClick={() => { setFeatChoice('feat'); setAsiDeltas({}); }}
                          style={{
                            flex: 1,
                            padding: '0.45rem 0.6rem',
                            border: 'none',
                            cursor: 'pointer',
                            fontFamily: 'var(--font-display)',
                            fontSize: '0.75rem',
                            letterSpacing: '0.04em',
                            background: featChoice === 'feat'
                              ? 'rgba(124,92,191,0.12)'
                              : 'var(--color-surface)',
                            color: featChoice === 'feat'
                              ? 'var(--color-primary-hover)'
                              : 'var(--color-text-muted)',
                            transition: 'all 0.2s ease',
                            opacity: campaignId ? 1 : 0.5,
                          }}
                          disabled={!campaignId}
                          title={!campaignId ? 'Requires campaign content library' : undefined}
                        >
                          Feat
                        </button>
                      </div>

                      {featChoice === 'asi' ? (
                        <>
                          <p
                            style={{
                              fontSize: '0.78rem',
                              color: 'var(--color-text-dim)',
                              marginBottom: '0.875rem',
                              fontFamily: 'var(--font-body)',
                            }}
                          >
                            You can increase one ability score by 2, or two ability scores by 1 each.
                            No score can exceed 20.
                          </p>
                          <AsiChooser
                            abilityScores={abilityScores}
                            asiPoints={asiPointsTotal}
                            asiDeltas={asiDeltas}
                            onChange={setAsiDeltas}
                          />
                        </>
                      ) : (
                        /* Feat selection */
                        <div>
                          <p
                            style={{
                              fontSize: '0.78rem',
                              color: 'var(--color-text-dim)',
                              marginBottom: '0.875rem',
                              fontFamily: 'var(--font-body)',
                            }}
                          >
                            Instead of increasing ability scores, you may choose a feat.
                          </p>

                          {selectedFeat ? (
                            <div
                              style={{
                                ...card,
                                borderLeft: '2px solid var(--color-primary)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: '0.5rem',
                              }}
                            >
                              <div>
                                <span
                                  style={{
                                    fontFamily: 'var(--font-display)',
                                    fontSize: '0.85rem',
                                    fontWeight: 600,
                                    color: 'var(--color-primary-hover)',
                                  }}
                                >
                                  {selectedFeat.name}
                                </span>
                                <div style={{ fontSize: '0.68rem', color: 'var(--color-text-dim)', marginTop: 2 }}>
                                  Selected feat
                                </div>
                              </div>
                              <button
                                onClick={() => setShowFeatPicker(true)}
                                style={{
                                  ...input,
                                  cursor: 'pointer',
                                  fontSize: '0.72rem',
                                  padding: '0.3rem 0.6rem',
                                }}
                              >
                                Change
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() => setShowFeatPicker(true)}
                              style={{
                                width: '100%',
                                padding: '0.75rem',
                                borderRadius: 6,
                                border: '1px dashed var(--color-primary)',
                                background: 'rgba(124,92,191,0.06)',
                                cursor: 'pointer',
                                fontFamily: 'var(--font-display)',
                                fontSize: '0.8rem',
                                color: 'var(--color-primary-hover)',
                                transition: 'all 0.2s ease',
                              }}
                            >
                              Browse & Select a Feat
                            </button>
                          )}

                          {/* FeatPicker modal */}
                          {campaignId && (
                            <FeatPicker
                              campaignId={campaignId}
                              isOpen={showFeatPicker}
                              onClose={() => setShowFeatPicker(false)}
                              onSelect={(feat) => {
                                setSelectedFeat(feat);
                                setShowFeatPicker(false);
                              }}
                              characterLevel={newLevel}
                            />
                          )}
                        </div>
                      )}
                    </div>
                  </section>
                )}

                {/* ── Spell Picker for Caster Classes ──────────────────────── */}
                {isCasterClass && campaignId && (
                  <section style={{ marginBottom: '1.5rem' }}>
                    <div style={{ ...card, borderLeft: '2px solid var(--color-primary)' }}>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.5rem',
                          marginBottom: '0.875rem',
                        }}
                      >
                        <span style={{ fontSize: '0.8rem', color: 'var(--color-primary-hover)' }}>✦</span>
                        <span
                          style={{
                            fontFamily: 'var(--font-display)',
                            fontSize: '0.9rem',
                            fontWeight: 600,
                            flex: 1,
                          }}
                        >
                          Learn New Spells
                        </span>
                        <span
                          style={{
                            fontSize: '0.6rem',
                            padding: '0.1rem 0.4rem',
                            borderRadius: 3,
                            background: 'rgba(124,92,191,0.1)',
                            color: 'var(--color-primary)',
                            border: '1px solid rgba(124,92,191,0.25)',
                            fontFamily: 'var(--font-display)',
                          }}
                        >
                          Max level {maxSpellLevel}
                        </span>
                      </div>
                      <p
                        style={{
                          fontSize: '0.78rem',
                          color: 'var(--color-text-dim)',
                          marginBottom: '0.875rem',
                          fontFamily: 'var(--font-body)',
                        }}
                      >
                        {targetClass?.className} can learn spells up to level {maxSpellLevel} at this class level.
                        {newSpells.length > 0 && (
                          <span style={{ color: 'var(--color-primary-hover)', marginLeft: 4 }}>
                            {newSpells.length} spell{newSpells.length !== 1 ? 's' : ''} selected
                          </span>
                        )}
                      </p>

                      {/* Selected spells list */}
                      {newSpells.length > 0 && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', marginBottom: '0.75rem' }}>
                          {newSpells.map((spell) => (
                            <div
                              key={spell.id}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                padding: '0.35rem 0.6rem',
                                borderRadius: 5,
                                background: 'rgba(124,92,191,0.06)',
                                border: '1px solid rgba(124,92,191,0.15)',
                              }}
                            >
                              <span
                                style={{
                                  fontFamily: 'var(--font-display)',
                                  fontSize: '0.78rem',
                                  color: 'var(--color-primary-hover)',
                                }}
                              >
                                {spell.name}
                              </span>
                              <button
                                onClick={() => setNewSpells((prev) => prev.filter((s) => s.id !== spell.id))}
                                style={{
                                  background: 'none',
                                  border: 'none',
                                  cursor: 'pointer',
                                  color: 'var(--color-text-dim)',
                                  fontSize: '0.7rem',
                                  padding: '0 0.3rem',
                                }}
                                title="Remove"
                              >
                                ✕
                              </button>
                            </div>
                          ))}
                        </div>
                      )}

                      <button
                        onClick={() => setShowSpellPicker(true)}
                        style={{
                          width: '100%',
                          padding: '0.6rem',
                          borderRadius: 6,
                          border: '1px dashed var(--color-primary)',
                          background: 'rgba(124,92,191,0.06)',
                          cursor: 'pointer',
                          fontFamily: 'var(--font-display)',
                          fontSize: '0.78rem',
                          color: 'var(--color-primary-hover)',
                          transition: 'all 0.2s ease',
                        }}
                      >
                        {newSpells.length > 0 ? 'Add More Spells' : 'Browse & Select Spells'}
                      </button>

                      <SpellPicker
                        campaignId={campaignId}
                        isOpen={showSpellPicker}
                        onClose={() => setShowSpellPicker(false)}
                        onSelect={(spell) => {
                          setNewSpells((prev) => {
                            if (prev.some((s) => s.id === spell.id)) return prev;
                            return [...prev, spell];
                          });
                          setShowSpellPicker(false);
                        }}
                        classFilter={targetClass?.className?.toLowerCase()}
                        maxLevel={maxSpellLevel}
                        multiSelect
                        onMultiSelect={(spells) => {
                          setNewSpells(spells);
                          setShowSpellPicker(false);
                        }}
                      />
                    </div>
                  </section>
                )}

                {/* ── Optional Feature Picker ──────────────────────────────── */}
                {optionalFeatureAtLevel && campaignId && (
                  <section style={{ marginBottom: '1.5rem' }}>
                    <div style={{ ...card, borderLeft: '2px solid var(--color-primary)' }}>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.5rem',
                          marginBottom: '0.875rem',
                        }}
                      >
                        <span style={{ fontSize: '0.8rem', color: 'var(--color-primary-hover)' }}>◈</span>
                        <span
                          style={{
                            fontFamily: 'var(--font-display)',
                            fontSize: '0.9rem',
                            fontWeight: 600,
                            flex: 1,
                          }}
                        >
                          Optional Features
                        </span>
                        <span
                          style={{
                            fontSize: '0.6rem',
                            padding: '0.1rem 0.4rem',
                            borderRadius: 3,
                            background: 'rgba(124,92,191,0.1)',
                            color: 'var(--color-primary)',
                            border: '1px solid rgba(124,92,191,0.25)',
                            fontFamily: 'var(--font-display)',
                          }}
                        >
                          {optionalFeatureAtLevel.featureType}
                        </span>
                      </div>
                      <p
                        style={{
                          fontSize: '0.78rem',
                          color: 'var(--color-text-dim)',
                          marginBottom: '0.875rem',
                          fontFamily: 'var(--font-body)',
                        }}
                      >
                        At this level, you can choose {optionalFeatureAtLevel.count} optional
                        feature{optionalFeatureAtLevel.count !== 1 ? 's' : ''}.
                        {selectedOptionalFeatures.length > 0 && (
                          <span style={{ color: 'var(--color-primary-hover)', marginLeft: 4 }}>
                            {selectedOptionalFeatures.length} selected
                          </span>
                        )}
                      </p>

                      {/* Selected optional features list */}
                      {selectedOptionalFeatures.length > 0 && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', marginBottom: '0.75rem' }}>
                          {selectedOptionalFeatures.map((feat) => (
                            <div
                              key={feat.id}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                padding: '0.35rem 0.6rem',
                                borderRadius: 5,
                                background: 'rgba(124,92,191,0.06)',
                                border: '1px solid rgba(124,92,191,0.15)',
                              }}
                            >
                              <span
                                style={{
                                  fontFamily: 'var(--font-display)',
                                  fontSize: '0.78rem',
                                  color: 'var(--color-primary-hover)',
                                }}
                              >
                                {feat.name}
                              </span>
                              <button
                                onClick={() => setSelectedOptionalFeatures((prev) => prev.filter((f) => f.id !== feat.id))}
                                style={{
                                  background: 'none',
                                  border: 'none',
                                  cursor: 'pointer',
                                  color: 'var(--color-text-dim)',
                                  fontSize: '0.7rem',
                                  padding: '0 0.3rem',
                                }}
                                title="Remove"
                              >
                                ✕
                              </button>
                            </div>
                          ))}
                        </div>
                      )}

                      <button
                        onClick={() => setShowOptFeaturePicker(true)}
                        style={{
                          width: '100%',
                          padding: '0.6rem',
                          borderRadius: 6,
                          border: '1px dashed var(--color-primary)',
                          background: 'rgba(124,92,191,0.06)',
                          cursor: 'pointer',
                          fontFamily: 'var(--font-display)',
                          fontSize: '0.78rem',
                          color: 'var(--color-primary-hover)',
                          transition: 'all 0.2s ease',
                        }}
                      >
                        {selectedOptionalFeatures.length > 0 ? 'Change Selection' : 'Browse & Select'}
                      </button>

                      <OptionalFeaturePicker
                        campaignId={campaignId}
                        isOpen={showOptFeaturePicker}
                        onClose={() => setShowOptFeaturePicker(false)}
                        onSelect={(feat) => {
                          setSelectedOptionalFeatures((prev) => {
                            if (prev.some((f) => f.id === feat.id)) return prev;
                            return [...prev, feat];
                          });
                          setShowOptFeaturePicker(false);
                        }}
                        featureTypeFilter={optionalFeatureAtLevel.featureType}
                        multiSelect={optionalFeatureAtLevel.count > 1}
                        onMultiSelect={(feats) => {
                          setSelectedOptionalFeatures(feats);
                          setShowOptFeaturePicker(false);
                        }}
                      />
                    </div>
                  </section>
                )}
              </>
            )}

            {/* ── Error ────────────────────────────────────────────────────── */}
            {error && (
              <div
                style={{
                  borderRadius: 8,
                  background: 'rgba(224,82,82,0.1)',
                  border: '1px solid rgba(224,82,82,0.3)',
                  padding: '0.75rem 1rem',
                  fontSize: '0.82rem',
                  color: 'var(--color-danger)',
                  fontFamily: 'var(--font-display)',
                  marginBottom: '1rem',
                }}
              >
                {error}
              </div>
            )}

            {/* ── Actions ──────────────────────────────────────────────────── */}
            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end' }}>
              <button
                onClick={onClose}
                className="btn-fantasy-ghost"
                style={{ fontSize: '0.8rem', padding: '0.5rem 1.1rem' }}
              >
                Cancel
              </button>
              <button
                onClick={handleLevelUp}
                disabled={submitting || !canSubmit || newLevel > 20}
                className="btn-fantasy"
                style={{ fontSize: '0.8rem', padding: '0.5rem 1.25rem' }}
              >
                {submitting
                  ? 'Leveling up…'
                  : levelMode === 'new'
                    ? `Add ${newClassName || '…'} (Level ${newLevel})`
                    : `Advance to Level ${newLevel}`}
              </button>
            </div>

            {isAsiLevel && levelMode === 'existing' && (
              featChoice === 'asi' && asiPointsUsed < asiPointsTotal ? (
                <p
                  style={{
                    textAlign: 'right',
                    fontSize: '0.72rem',
                    color: 'var(--color-warning)',
                    fontFamily: 'var(--font-display)',
                    marginTop: '0.4rem',
                  }}
                >
                  Assign all {asiPointsTotal} ASI points to continue
                </p>
              ) : featChoice === 'feat' && !selectedFeat ? (
                <p
                  style={{
                    textAlign: 'right',
                    fontSize: '0.72rem',
                    color: 'var(--color-warning)',
                    fontFamily: 'var(--font-display)',
                    marginTop: '0.4rem',
                  }}
                >
                  Select a feat to continue
                </p>
              ) : null
            )}
          </>
        )}
      </div>
    </div>
  );
}
