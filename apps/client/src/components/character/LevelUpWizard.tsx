// ---------------------------------------------------------------------------
// LevelUpWizard — modal wizard for leveling up a character
// Handles: HP roll, new class features preview, ASI choice (at ASI levels)
// ---------------------------------------------------------------------------

import { useState, useEffect } from 'react';
import type { CharacterClass, CharacterAbilityScores } from '../../types';
import type { RechargeType } from '@nomenomen/shared';
import { useLevelUp, useCreateFeature, useUpdateCharacter } from '../../hooks/useCharacters';
import { useSrdClasses } from '../../hooks/useSrd';
import { useSrdClassFeatures } from '../../hooks/useSrd';
import type { SrdClassFeature } from '../../services/srd.service';
import {
  ABILITY_NAMES,
  ABILITY_LABELS,
  ABILITY_ABBREVIATIONS,
  abilityModifier,
} from '@nomenomen/shared';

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
                {ABILITY_ABBREVIATIONS[ability]}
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

// ── Main component ────────────────────────────────────────────────────────────

interface LevelUpWizardProps {
  characterId: string;
  characterName: string;
  currentLevel: number;
  classes: CharacterClass[];
  abilityScores: CharacterAbilityScores;
  onClose: () => void;
}

export function LevelUpWizard({
  characterId,
  characterName,
  currentLevel,
  classes,
  abilityScores,
  onClose,
}: LevelUpWizardProps) {
  const newLevel = currentLevel + 1;
  const primaryClass = classes.find((c) => c.isPrimary) ?? classes[0];
  const newClassLevel = (primaryClass?.level ?? currentLevel) + 1;

  // ── Queries ──────────────────────────────────────────────────────────────
  const srdClassesQuery = useSrdClasses();

  // Find the SRD class record to get its ID for features lookup
  const srdClass = srdClassesQuery.data?.classes?.find(
    (c: { name: string; id: string; hitDie: number }) =>
      c.name.toLowerCase() === (primaryClass?.className ?? '').toLowerCase(),
  );

  const featuresQuery = useSrdClassFeatures(srdClass?.id ?? '', {
    level: newClassLevel,
  });

  // ── Mutations ─────────────────────────────────────────────────────────────
  const levelUpMutation = useLevelUp(characterId);
  const createFeatureMutation = useCreateFeature(characterId);
  const updateCharacterMutation = useUpdateCharacter();

  // ── Local state ──────────────────────────────────────────────────────────
  const hitDie = srdClass?.hitDie ?? 8;
  const [hpChoice, setHpChoice] = useState<'average' | 'roll'>('average');
  const [hpRoll, setHpRoll] = useState<number>(Math.ceil(hitDie / 2) + 1);

  const newFeatures: SrdClassFeature[] = featuresQuery.data?.features ?? [];
  const asiLevels = getAsiLevels(primaryClass?.className ?? '');
  const isAsiLevel = asiLevels.includes(newClassLevel);

  // For ASI: 2 points total (standard rule)
  const [asiDeltas, setAsiDeltas] = useState<Partial<Record<string, number>>>({});
  const asiPointsTotal = 2;
  const asiPointsUsed = Object.values(asiDeltas).reduce((s: number, v) => s + (v ?? 0), 0);

  // Reset ASI when closing/reopening
  useEffect(() => {
    setAsiDeltas({});
  }, [characterId]);

  // ── Submit ────────────────────────────────────────────────────────────────
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [result, setResult] = useState<{ hpGained: number } | null>(null);

  const canSubmit = !isAsiLevel || asiPointsUsed === asiPointsTotal;

  const handleLevelUp = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const conScore = abilityScores.constitution;
      const lvResult = await levelUpMutation.mutateAsync({
        hpRoll: hpChoice === 'roll' ? hpRoll : undefined,
        conScore,
      });

      // Add new features to the character
      for (const feat of newFeatures) {
        // Skip ASI — handled separately below
        if (feat.name.toLowerCase().includes('ability score improvement')) continue;
        await createFeatureMutation.mutateAsync({
          name: feat.name,
          description: feat.description ?? undefined,
          source: `${primaryClass?.className ?? ''} ${newClassLevel}`.trim(),
          recharge: feat.recharge !== 'none' ? (feat.recharge as RechargeType) : undefined,
        });
      }

      // Apply ASI if applicable
      if (isAsiLevel && asiPointsUsed > 0) {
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
      }

      setResult({ hpGained: lvResult.hitPointsGained });
      setDone(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong');
    } finally {
      setSubmitting(false);
    }
  };

  // ── Render ────────────────────────────────────────────────────────────────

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
              {primaryClass && (
                <span style={{ marginLeft: '0.5rem', opacity: 0.7 }}>
                  ({primaryClass.className} {primaryClass.level} → {newClassLevel})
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
              Level {newLevel} Achieved!
            </h3>
            <p
              style={{
                fontSize: '0.88rem',
                color: 'var(--color-text-muted)',
                marginBottom: '1.5rem',
              }}
            >
              +{result.hpGained} HP gained
              {newFeatures.length > 0 &&
                ` · ${newFeatures.length} new feature${newFeatures.length > 1 ? 's' : ''} added`}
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

            {/* ── New Features ────────────────────────────────────────────── */}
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

            {/* ── ASI Chooser ──────────────────────────────────────────────── */}
            {isAsiLevel && (
              <section style={{ marginBottom: '1.5rem' }}>
                <div style={{ ...card, borderLeft: '2px solid var(--color-gold)' }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                      marginBottom: '1rem',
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
                  <p
                    style={{
                      fontSize: '0.78rem',
                      color: 'var(--color-text-dim)',
                      marginBottom: '0.875rem',
                      fontFamily: 'var(--font-body)',
                    }}
                  >
                    You can increase one ability score by 2, or two ability scores by 1 each. No
                    score can exceed 20.
                  </p>
                  <AsiChooser
                    abilityScores={abilityScores}
                    asiPoints={asiPointsTotal}
                    asiDeltas={asiDeltas}
                    onChange={setAsiDeltas}
                  />
                </div>
              </section>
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
                {submitting ? 'Leveling up…' : `Advance to Level ${newLevel}`}
              </button>
            </div>

            {isAsiLevel && asiPointsUsed < asiPointsTotal && (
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
            )}
          </>
        )}
      </div>
    </div>
  );
}
