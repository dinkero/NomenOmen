// ---------------------------------------------------------------------------
// CharacterSheet — fantasy-redesigned full character sheet with tabbed panels
// ---------------------------------------------------------------------------

import { useState, useMemo, useEffect } from 'react';
import {
  ABILITY_NAMES,
  ABILITY_LABELS,
  ABILITY_ABBREVIATIONS,
  SKILL_NAMES,
  SKILL_ABILITY,
  CURRENCY_LABELS,
  CURRENCY_ABBREVIATIONS,
  abilityModifier,
  skillBonus,
  getClassProficiencies,
  spellSaveDC,
  spellAttackBonus,
  passiveScore,
} from '@nomenomen/shared';
import type {
  Character,
  CharacterAbilityScores,
  CharacterClass,
  CharacterSkill,
  CharacterSpell,
  CharacterSpellSlot,
  CharacterResource,
  CharacterCurrencies,
  CharacterFeature,
  CharacterItem,
  CharacterAttack,
  CharacterProficiency,
  SrdSpell,
  UpdateCharacterInput,
  UpdateCurrenciesInput,
  CreateAttackInput,
  CreateResourceInput,
  CreateFeatureInput,
  AddItemInput,
  UpsertSkillsInput,
  AddSpellInput,
  ActionType,
} from '../../types';
import {
  useUpdateCharacter,
  useUpdateCurrencies,
  useShortRest,
  useLongRest,
  useRemoveSpell,
  useUpdateSpellSlot,
  useCreateAttack,
  useDeleteAttack,
  useCreateResource,
  useUpdateResource,
  useDeleteResource,
  useCreateFeature,
  useUpdateFeature,
  useDeleteFeature,
  useAddItem,
  useUpdateItem,
  useDeleteItem,
  useDeleteProficiency,
  useUpsertSkills,
  useAddSpell,
} from '../../hooks/useCharacters';
import { formatModifier } from '../../utils/format';
import { ApiRequestError } from '../../services/api';
import { CharacterAvatar } from './CharacterAvatar';
import { LevelUpWizard } from './LevelUpWizard';
import { ImportJsonButton, ImportJsonModal } from '../session/ImportJsonModal';
import type { ImportTarget } from '../session/ImportJsonModal';

type TabId = 'stats' | 'skills' | 'combat' | 'spells' | 'inventory' | 'features' | 'notes';

interface CharacterSheetProps {
  character: Character;
  abilityScores: CharacterAbilityScores;
  classes: CharacterClass[];
  skills?: CharacterSkill[];
  spells?: CharacterSpell[];
  srdSpellMap?: Record<string, SrdSpell>;
  spellSlots?: CharacterSpellSlot[];
  resources?: CharacterResource[];
  currencies?: CharacterCurrencies;
  features?: CharacterFeature[];
  items?: CharacterItem[];
  attacks?: CharacterAttack[];
  proficiencies?: CharacterProficiency[];
  campaignId?: string | null;
}

// ── Shared style helpers ──────────────────────────────────────────────────────

const S = {
  input: {
    background: 'var(--color-bg)',
    border: '1px solid var(--color-border)',
    color: 'var(--color-text)',
    borderRadius: 6,
    padding: '0.4rem 0.6rem',
    fontSize: '0.85rem',
    outline: 'none',
    width: '100%',
    fontFamily: 'var(--font-ui)',
  } as React.CSSProperties,
  card: {
    background: 'linear-gradient(145deg, var(--color-surface) 0%, var(--color-surface-alt) 100%)',
    border: '1px solid var(--color-border)',
    borderRadius: 8,
    padding: '0.875rem 1.125rem',
  } as React.CSSProperties,
  sectionLabel: {
    fontFamily: 'var(--font-display)',
    fontSize: '0.62rem',
    letterSpacing: '0.22em',
    textTransform: 'uppercase' as const,
    color: 'var(--color-text-dim)',
    marginBottom: '0.75rem',
  },
};

function PanelSection({
  title,
  icon = '◈',
  children,
}: {
  title: string;
  icon?: string;
  children: React.ReactNode;
}) {
  return (
    <div style={{ marginBottom: '2rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', marginBottom: '1rem' }}>
        <span
          style={{
            fontSize: '0.8rem',
            color: 'var(--color-gold)',
            animation: 'twinkle 3s ease-in-out infinite',
          }}
        >
          {icon}
        </span>
        <span style={S.sectionLabel}>{title}</span>
        <div
          style={{
            flex: 1,
            height: 1,
            background: 'linear-gradient(90deg, var(--color-border), transparent)',
          }}
        />
      </div>
      {children}
    </div>
  );
}

// ── AC Calculator component ────────────────────────────────────────────────────

type AcArmorType = 'unarmored' | 'light' | 'medium' | 'heavy' | 'special' | 'manual';

function computeAc(type: AcArmorType, armorBase: number, dexMod: number, bonusMod: number): number {
  switch (type) {
    case 'unarmored':
      return 10 + dexMod;
    case 'light':
      return armorBase + dexMod;
    case 'medium':
      return armorBase + Math.min(dexMod, 2);
    case 'heavy':
      return armorBase;
    case 'special':
      return armorBase + bonusMod;
    case 'manual':
      return armorBase;
  }
}

function AcCalculator({
  abilityScores,
  character,
  onApply,
}: {
  abilityScores: CharacterAbilityScores;
  character: Character;
  onApply: (ac: number) => void;
}) {
  const [type, setType] = useState<AcArmorType>('manual');
  const [armorBase, setArmorBase] = useState(character.armorClass);
  const [bonusMod, setBonusMod] = useState(0);
  const [open, setOpen] = useState(false);

  const dexMod = abilityModifier(abilityScores.dexterity);
  const computed = computeAc(type, armorBase, dexMod, bonusMod);

  const needsArmorBase = type !== 'unarmored';
  const needsBonusMod = type === 'special';

  const AC_TYPE_LABELS: Record<AcArmorType, string> = {
    unarmored: `Unarmored (10 + DEX)`,
    light: `Light Armor (armor + DEX)`,
    medium: `Medium Armor (armor + DEX max+2)`,
    heavy: `Heavy Armor (armor only)`,
    special: `Special (armor + custom mod)`,
    manual: `Manual override`,
  };

  return (
    <div style={{ position: 'relative' }}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        style={{
          background: open ? 'rgba(124,92,191,0.15)' : 'rgba(124,92,191,0.06)',
          border: '1px solid rgba(124,92,191,0.3)',
          borderRadius: 6,
          color: 'var(--color-primary)',
          fontSize: '0.7rem',
          fontFamily: 'var(--font-display)',
          letterSpacing: '0.1em',
          padding: '0.2rem 0.6rem',
          cursor: 'pointer',
          whiteSpace: 'nowrap',
        }}
      >
        {open ? '▲ AC Calc' : '▼ AC Calc'}
      </button>

      {open && (
        <div
          style={{
            position: 'absolute',
            top: '100%',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 100,
            marginTop: 6,
            background: 'var(--color-surface)',
            border: '1px solid var(--color-border)',
            borderRadius: 10,
            padding: '1rem',
            boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
            width: 260,
          }}
        >
          <p style={{ ...S.sectionLabel, marginBottom: '0.6rem' }}>AC Calculator</p>

          <select
            value={type}
            onChange={(e) => setType(e.target.value as AcArmorType)}
            style={{ ...S.input, marginBottom: '0.5rem' }}
          >
            {(Object.keys(AC_TYPE_LABELS) as AcArmorType[]).map((k) => (
              <option key={k} value={k}>
                {AC_TYPE_LABELS[k]}
              </option>
            ))}
          </select>

          {needsArmorBase && (
            <div style={{ marginBottom: '0.5rem' }}>
              <label
                style={{
                  fontSize: '0.72rem',
                  color: 'var(--color-text-dim)',
                  display: 'block',
                  marginBottom: 3,
                }}
              >
                {type === 'manual' ? 'AC Value' : 'Armor Base AC'}
              </label>
              <input
                type="number"
                value={armorBase}
                onChange={(e) => setArmorBase(Number(e.target.value))}
                style={{ ...S.input }}
                min={0}
                max={30}
              />
            </div>
          )}

          {needsBonusMod && (
            <div style={{ marginBottom: '0.5rem' }}>
              <label
                style={{
                  fontSize: '0.72rem',
                  color: 'var(--color-text-dim)',
                  display: 'block',
                  marginBottom: 3,
                }}
              >
                Additional modifier (e.g. CON for Barbarian)
              </label>
              <input
                type="number"
                value={bonusMod}
                onChange={(e) => setBonusMod(Number(e.target.value))}
                style={{ ...S.input }}
              />
            </div>
          )}

          {type !== 'manual' && (
            <div
              style={{
                marginBottom: '0.75rem',
                padding: '0.4rem 0.6rem',
                background: 'var(--color-bg)',
                borderRadius: 6,
                fontSize: '0.82rem',
                color: 'var(--color-text-muted)',
                fontFamily: 'var(--font-display)',
              }}
            >
              {type === 'unarmored' && `10 + DEX(${dexMod > 0 ? '+' : ''}${dexMod}) = `}
              {type === 'light' && `${armorBase} + DEX(${dexMod > 0 ? '+' : ''}${dexMod}) = `}
              {type === 'medium' &&
                `${armorBase} + DEX(${Math.min(dexMod, 2) > 0 ? '+' : ''}${Math.min(dexMod, 2)}) = `}
              {type === 'heavy' && `${armorBase} = `}
              {type === 'special' && `${armorBase} + ${bonusMod} = `}
              <strong style={{ color: 'var(--color-success)' }}>{computed}</strong>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              onApply(computed);
              setOpen(false);
            }}
            className="btn-fantasy"
            style={{ width: '100%', fontSize: '0.78rem', padding: '0.4rem' }}
          >
            Apply AC = {computed}
          </button>
        </div>
      )}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export function CharacterSheet({
  character,
  abilityScores,
  classes,
  skills = [],
  spells = [],
  srdSpellMap = {},
  spellSlots = [],
  resources = [],
  currencies,
  features = [],
  items = [],
  attacks = [],
  proficiencies = [],
  campaignId,
}: CharacterSheetProps) {
  const [activeTab, setActiveTab] = useState<TabId>('stats');
  const [editing, setEditing] = useState(false);
  const [showLevelUp, setShowLevelUp] = useState(false);

  const [name, setName] = useState(character.name);
  const [hpCurrent, setHpCurrent] = useState(character.hitPointsCurrent);
  const [hpMax, setHpMax] = useState(character.hitPointsMax);
  const [hpTemp, setHpTemp] = useState(character.hitPointsTemp);
  const [ac, setAc] = useState(character.armorClass);
  const [notes, setNotes] = useState(character.notes ?? '');
  // Initiative: auto-calculated from DEX mod + any stored bonus override.
  // If initiativeBonus === 0 and DEX mod differs, treat stored value as unset.
  const dexMod = abilityModifier(abilityScores.dexterity);
  const displayInitiative = character.initiativeBonus !== 0 ? character.initiativeBonus : dexMod;
  const [initiativeBonus, setInitiativeBonus] = useState(character.initiativeBonus);

  const updateMutation = useUpdateCharacter();
  const shortRestMutation = useShortRest(character.id);
  const longRestMutation = useLongRest(character.id);

  const errorMessage =
    updateMutation.error instanceof ApiRequestError ? updateMutation.error.message : null;

  const handleSave = async () => {
    const input: UpdateCharacterInput = {};
    if (name !== character.name) input.name = name;
    if (hpCurrent !== character.hitPointsCurrent) input.hitPointsCurrent = hpCurrent;
    if (hpMax !== character.hitPointsMax) input.hitPointsMax = hpMax;
    if (hpTemp !== character.hitPointsTemp) input.hitPointsTemp = hpTemp;
    if (ac !== character.armorClass) input.armorClass = ac;
    if (initiativeBonus !== character.initiativeBonus) input.initiativeBonus = initiativeBonus;
    if (notes !== (character.notes ?? '')) input.notes = notes || undefined;
    if (Object.keys(input).length > 0) {
      try {
        await updateMutation.mutateAsync({ id: character.id, input });
      } catch {
        return;
      }
    }
    setEditing(false);
  };

  const hpPct =
    character.hitPointsMax > 0
      ? Math.max(0, Math.min(100, (character.hitPointsCurrent / character.hitPointsMax) * 100))
      : 0;
  const hpColor =
    hpPct > 60
      ? 'var(--color-success)'
      : hpPct > 30
        ? 'var(--color-warning)'
        : 'var(--color-danger)';

  const tabs: { id: TabId; label: string; icon: string }[] = [
    { id: 'stats', label: 'Stats', icon: '◆' },
    { id: 'skills', label: 'Skills', icon: '◈' },
    { id: 'combat', label: 'Combat', icon: '⚔' },
    { id: 'spells', label: 'Spells', icon: '✦' },
    { id: 'inventory', label: 'Inventory', icon: '⬡' },
    { id: 'features', label: 'Features', icon: '⟡' },
    { id: 'notes', label: 'Notes', icon: '᚛' },
  ];

  return (
    <div
      className="animate-reveal-up"
      style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}
    >
      {/* ── Header card ──────────────────────────────────────────────────── */}
      <div
        style={{
          background:
            'linear-gradient(145deg, var(--color-surface) 0%, var(--color-surface-alt) 100%)',
          border: '1px solid var(--color-border)',
          borderRadius: 12,
          padding: '1.75rem 2rem',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        {/* Top accent */}
        <div
          aria-hidden
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: 2,
            background:
              'linear-gradient(90deg, var(--color-primary), var(--color-gold), transparent)',
          }}
        />
        {/* Bg glyph */}
        <div
          aria-hidden
          style={{
            position: 'absolute',
            bottom: 8,
            right: 16,
            fontSize: '7rem',
            color: 'var(--color-primary)',
            opacity: 0.025,
            fontFamily: 'var(--font-display)',
            lineHeight: 1,
            pointerEvents: 'none',
            userSelect: 'none',
          }}
        >
          ✦
        </div>

        <div
          style={{ display: 'flex', alignItems: 'flex-start', gap: '1.75rem', flexWrap: 'wrap' }}
        >
          {/* Portrait */}
          <div style={{ position: 'relative', flexShrink: 0 }}>
            <div
              aria-hidden
              style={{
                position: 'absolute',
                inset: -5,
                borderRadius: '50%',
                border: '1px solid rgba(201,168,76,0.25)',
                animation: 'rune-spin 16s linear infinite',
              }}
            />
            <CharacterAvatar
              name={character.name}
              portraitUrl={character.portraitUrl}
              size="lg"
              editable
              onUpload={(dataUrl) =>
                updateMutation.mutate({ id: character.id, input: { portraitUrl: dataUrl } })
              }
            />
          </div>

          {/* Identity */}
          <div style={{ flex: 1, minWidth: 0 }}>
            {editing ? (
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                style={{
                  ...S.input,
                  fontSize: '1.4rem',
                  fontFamily: 'var(--font-display)',
                  fontWeight: 700,
                  marginBottom: '0.5rem',
                }}
              />
            ) : (
              <h1
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: 'clamp(1.4rem, 3vw, 2rem)',
                  fontWeight: 700,
                  letterSpacing: '0.08em',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  marginBottom: '0.35rem',
                }}
                className="text-shimmer-gold"
              >
                {character.name}
              </h1>
            )}
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '0.35rem 0.75rem',
                fontSize: '0.82rem',
                color: 'var(--color-text-muted)',
                fontFamily: 'var(--font-body)',
                marginBottom: '0.5rem',
              }}
            >
              {character.race && (
                <span>
                  {character.race}
                  {character.subrace ? ` (${character.subrace})` : ''}
                </span>
              )}
              {classes.length > 0 && (
                <span>· {classes.map((c) => `${c.className} ${c.level}`).join(' / ')}</span>
              )}
              {character.background && <span>· {character.background}</span>}
              {character.alignment && <span>· {character.alignment}</span>}
            </div>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '0.5rem',
                alignItems: 'center',
                fontSize: '0.72rem',
                fontFamily: 'var(--font-display)',
                letterSpacing: '0.06em',
                color: 'var(--color-text-dim)',
              }}
            >
              <span>Level {character.level}</span>
              <span style={{ opacity: 0.3 }}>◆</span>
              <span>{character.experiencePoints} XP</span>
              <span style={{ opacity: 0.3 }}>◆</span>
              <span>Prof {formatModifier(character.proficiencyBonus)}</span>
              {character.inspiration && (
                <span
                  style={{
                    padding: '0.1rem 0.5rem',
                    borderRadius: 999,
                    background: 'rgba(201,168,76,0.1)',
                    border: '1px solid rgba(201,168,76,0.3)',
                    color: 'var(--color-gold)',
                  }}
                >
                  ✦ Inspired
                </span>
              )}
            </div>

            {/* HP bar */}
            <div style={{ marginTop: '0.875rem', maxWidth: 280 }}>
              <div
                style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.3rem' }}
              >
                <span
                  style={{
                    fontSize: '0.62rem',
                    fontFamily: 'var(--font-display)',
                    letterSpacing: '0.15em',
                    color: 'var(--color-text-dim)',
                    textTransform: 'uppercase',
                  }}
                >
                  HP
                </span>
                <span
                  style={{ fontSize: '0.72rem', fontFamily: 'var(--font-display)', color: hpColor }}
                >
                  {character.hitPointsCurrent}/{character.hitPointsMax}
                  {character.hitPointsTemp > 0 && (
                    <span style={{ color: '#6bb5e0', marginLeft: '0.3rem' }}>
                      +{character.hitPointsTemp}t
                    </span>
                  )}
                </span>
              </div>
              <div
                style={{
                  height: 5,
                  borderRadius: 999,
                  background: 'rgba(255,255,255,0.05)',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    height: '100%',
                    width: `${hpPct}%`,
                    borderRadius: 999,
                    background: `linear-gradient(90deg, ${hpColor}, ${hpColor}80)`,
                    boxShadow: `0 0 8px ${hpColor}60`,
                    transition: 'width 0.5s ease',
                  }}
                />
              </div>
            </div>
          </div>

          {/* Combat quick stats */}
          <div
            style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'flex-start' }}
          >
            {/* HP edit */}
            {editing && (
              <div style={{ ...S.card, minWidth: 120, textAlign: 'center' }}>
                <div style={S.sectionLabel}>HP</div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.25rem',
                    justifyContent: 'center',
                  }}
                >
                  <input
                    type="number"
                    value={hpCurrent}
                    onChange={(e) => setHpCurrent(Number(e.target.value))}
                    style={{ ...S.input, width: 44, textAlign: 'center', padding: '0.25rem' }}
                  />
                  <span style={{ opacity: 0.4 }}>/</span>
                  <input
                    type="number"
                    value={hpMax}
                    onChange={(e) => setHpMax(Number(e.target.value))}
                    style={{ ...S.input, width: 44, textAlign: 'center', padding: '0.25rem' }}
                  />
                </div>
                {editing && (
                  <input
                    type="number"
                    value={hpTemp}
                    onChange={(e) => setHpTemp(Number(e.target.value))}
                    placeholder="Temp"
                    style={{
                      ...S.input,
                      marginTop: '0.25rem',
                      width: 80,
                      textAlign: 'center',
                      padding: '0.25rem',
                    }}
                  />
                )}
              </div>
            )}
            {/* AC card — has its own calculator button in edit mode */}
            <div
              style={{
                ...S.card,
                minWidth: 60,
                textAlign: 'center',
                padding: '0.75rem',
                position: 'relative',
              }}
            >
              <div style={S.sectionLabel}>AC</div>
              {editing ? (
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '0.35rem',
                  }}
                >
                  <input
                    type="number"
                    value={ac}
                    onChange={(e) => setAc(Number(e.target.value))}
                    style={{ ...S.input, width: 60, textAlign: 'center', padding: '0.25rem' }}
                  />
                  <AcCalculator
                    abilityScores={abilityScores}
                    character={character}
                    onApply={(val) => setAc(val)}
                  />
                </div>
              ) : (
                <div
                  style={{
                    fontSize: '1.25rem',
                    fontWeight: 700,
                    color: 'var(--color-success)',
                    fontFamily: 'var(--font-display)',
                  }}
                >
                  {character.armorClass}
                </div>
              )}
            </div>

            {[
              {
                label: 'Init',
                value: formatModifier(displayInitiative),
                editEl: editing ? (
                  <input
                    type="number"
                    value={initiativeBonus}
                    onChange={(e) => setInitiativeBonus(Number(e.target.value))}
                    style={{ ...S.input, width: 60, textAlign: 'center', padding: '0.25rem' }}
                    title="Override initiative bonus (default: DEX modifier)"
                  />
                ) : null,
                color: 'var(--color-primary-hover)',
              },
              {
                label: 'Speed',
                value: `${character.speed.walk}ft`,
                editEl: null,
                color: 'var(--color-gold)',
              },
            ].map(({ label, value, editEl, color }) => (
              <div
                key={label}
                style={{ ...S.card, minWidth: 60, textAlign: 'center', padding: '0.75rem' }}
              >
                <div style={S.sectionLabel}>{label}</div>
                {editEl ?? (
                  <div
                    style={{
                      fontSize: '1.25rem',
                      fontWeight: 700,
                      color,
                      fontFamily: 'var(--font-display)',
                    }}
                  >
                    {value}
                  </div>
                )}
              </div>
            ))}

            {/* Actions */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '0.5rem',
                alignSelf: 'flex-start',
              }}
            >
              {editing ? (
                <>
                  <button
                    onClick={handleSave}
                    disabled={updateMutation.isPending}
                    className="btn-fantasy"
                    style={{ fontSize: '0.75rem', padding: '0.45rem 0.875rem' }}
                  >
                    {updateMutation.isPending ? 'Saving…' : 'Save'}
                  </button>
                  <button
                    onClick={() => setEditing(false)}
                    className="btn-fantasy-ghost"
                    style={{ fontSize: '0.75rem', padding: '0.45rem 0.875rem' }}
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <>
                  <button
                    onClick={() => shortRestMutation.mutate(undefined)}
                    disabled={shortRestMutation.isPending}
                    className="btn-fantasy-ghost"
                    style={{ fontSize: '0.72rem', padding: '0.4rem 0.75rem', whiteSpace: 'nowrap' }}
                  >
                    {shortRestMutation.isPending ? '…' : '🌙 Short Rest'}
                  </button>
                  <button
                    onClick={() => longRestMutation.mutate()}
                    disabled={longRestMutation.isPending}
                    className="btn-fantasy-ghost"
                    style={{ fontSize: '0.72rem', padding: '0.4rem 0.75rem', whiteSpace: 'nowrap' }}
                  >
                    {longRestMutation.isPending ? '…' : '💤 Long Rest'}
                  </button>
                  <button
                    onClick={() => setEditing(true)}
                    className="btn-fantasy-ghost"
                    style={{ fontSize: '0.72rem', padding: '0.4rem 0.75rem' }}
                  >
                    Edit
                  </button>
                  {character.level < 20 && (
                    <button
                      onClick={() => setShowLevelUp(true)}
                      className="btn-fantasy"
                      style={{
                        fontSize: '0.72rem',
                        padding: '0.4rem 0.75rem',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      ✦ Level Up
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {errorMessage && (
        <div
          style={{
            borderRadius: 8,
            background: 'rgba(224,82,82,0.1)',
            border: '1px solid rgba(224,82,82,0.3)',
            padding: '0.75rem 1rem',
            fontSize: '0.85rem',
            color: 'var(--color-danger)',
            fontFamily: 'var(--font-display)',
            letterSpacing: '0.04em',
          }}
        >
          {errorMessage}
        </div>
      )}

      {/* ── Tab bar ──────────────────────────────────────────────────────── */}
      <div
        style={{
          display: 'flex',
          gap: '0.25rem',
          borderBottom: '1px solid var(--color-border)',
          overflowX: 'auto',
          paddingBottom: '0',
        }}
      >
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.6rem 1rem',
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              fontFamily: 'var(--font-display)',
              fontSize: '0.78rem',
              letterSpacing: '0.08em',
              whiteSpace: 'nowrap',
              transition: 'all 0.2s ease',
              color: activeTab === t.id ? 'var(--color-primary-hover)' : 'var(--color-text-muted)',
              borderBottom: `2px solid ${activeTab === t.id ? 'var(--color-primary)' : 'transparent'}`,
              marginBottom: '-1px',
            }}
          >
            <span style={{ fontSize: '0.7rem', opacity: activeTab === t.id ? 1 : 0.5 }}>
              {t.icon}
            </span>
            {t.label}
          </button>
        ))}
      </div>

      {/* ── Tab panels ───────────────────────────────────────────────────── */}
      <div style={{ minHeight: 300 }}>
        {activeTab === 'stats' && (
          <StatsPanel abilityScores={abilityScores} character={character} />
        )}
        {activeTab === 'skills' && (
          <SkillsPanel
            characterId={character.id}
            abilityScores={abilityScores}
            skills={skills}
            proficiencyBonus={character.proficiencyBonus}
          />
        )}
        {activeTab === 'combat' && (
          <CombatPanel
            characterId={character.id}
            attacks={attacks}
            resources={resources}
            features={features}
            abilityScores={abilityScores}
            proficiencyBonus={character.proficiencyBonus}
          />
        )}
        {activeTab === 'spells' && (
          <SpellsPanel
            characterId={character.id}
            spells={spells}
            srdSpellMap={srdSpellMap}
            spellSlots={spellSlots}
            abilityScores={abilityScores}
            proficiencyBonus={character.proficiencyBonus}
            classes={classes}
          />
        )}
        {activeTab === 'inventory' && (
          <InventoryPanel characterId={character.id} items={items} currencies={currencies} />
        )}
        {activeTab === 'features' && (
          <FeaturesPanel characterId={character.id} features={features} />
        )}
        {activeTab === 'notes' && (
          <NotesPanel
            character={character}
            notes={notes}
            setNotes={setNotes}
            editing={editing}
            proficiencies={proficiencies}
            characterId={character.id}
          />
        )}
      </div>

      {showLevelUp && (
        <LevelUpWizard
          characterId={character.id}
          characterName={character.name}
          currentLevel={character.level}
          classes={classes}
          abilityScores={abilityScores}
          onClose={() => setShowLevelUp(false)}
          campaignId={campaignId ?? undefined}
        />
      )}
    </div>
  );
}

// ── Stats Panel ───────────────────────────────────────────────────────────────

function StatsPanel({
  abilityScores,
  character,
}: {
  abilityScores: CharacterAbilityScores;
  character: Character;
}) {
  const updateMutation = useUpdateCharacter();

  const handleDeathSave = (type: 'success' | 'failure', value: number) => {
    updateMutation.mutate({
      id: character.id,
      input: type === 'success' ? { deathSaveSuccesses: value } : { deathSaveFailures: value },
    });
  };

  const handleHeroicInspiration = (value: boolean) => {
    updateMutation.mutate({ id: character.id, input: { heroicInspiration: value } });
  };

  const isDying = character.hitPointsCurrent <= 0;
  const isStable = character.deathSaveSuccesses >= 3;
  const isDead = character.deathSaveFailures >= 3;

  return (
    <div>
      <PanelSection title="Ability Scores" icon="◆">
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))',
            gap: '0.875rem',
          }}
        >
          {ABILITY_NAMES.map((ability) => {
            const score = abilityScores[ability];
            const mod = abilityModifier(score);
            const saveKey = `${ability}SaveProficient` as keyof CharacterAbilityScores;
            const saveProficient = abilityScores[saveKey] as boolean;
            const saveMod = mod + (saveProficient ? character.proficiencyBonus : 0);
            return (
              <div
                key={ability}
                style={{
                  ...S.card,
                  textAlign: 'center',
                  position: 'relative',
                  overflow: 'hidden',
                  borderColor: saveProficient ? 'rgba(124,92,191,0.35)' : 'var(--color-border)',
                }}
              >
                {saveProficient && (
                  <div
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      right: 0,
                      height: 2,
                      background: 'linear-gradient(90deg, var(--color-primary), transparent)',
                    }}
                  />
                )}
                <div
                  style={{
                    fontSize: '0.6rem',
                    fontFamily: 'var(--font-display)',
                    letterSpacing: '0.2em',
                    color: 'var(--color-text-dim)',
                    textTransform: 'uppercase',
                    marginBottom: '0.35rem',
                  }}
                >
                  {ABILITY_LABELS[ability]}
                </div>
                <div
                  style={{
                    fontSize: '2.25rem',
                    fontWeight: 700,
                    fontFamily: 'var(--font-display)',
                    color: 'var(--color-text)',
                    lineHeight: 1,
                    marginBottom: '0.25rem',
                  }}
                >
                  {score}
                </div>
                <div
                  style={{
                    fontSize: '0.9rem',
                    fontWeight: 600,
                    color: 'var(--color-primary-hover)',
                    fontFamily: 'var(--font-display)',
                  }}
                >
                  {formatModifier(mod)}
                </div>
                <div
                  style={{
                    marginTop: '0.35rem',
                    fontSize: '0.65rem',
                    color: saveProficient ? 'var(--color-success)' : 'var(--color-text-dim)',
                    fontFamily: 'var(--font-display)',
                    letterSpacing: '0.06em',
                  }}
                >
                  Save {formatModifier(saveMod)}
                  {saveProficient ? ' ●' : ' ○'}
                </div>
              </div>
            );
          })}
        </div>
      </PanelSection>

      {(character.speed.fly ||
        character.speed.swim ||
        character.speed.climb ||
        character.speed.burrow) && (
        <PanelSection title="Additional Speeds" icon="⟡">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
            {character.speed.fly && <StatChip label="Fly" value={`${character.speed.fly} ft`} />}
            {character.speed.swim && <StatChip label="Swim" value={`${character.speed.swim} ft`} />}
            {character.speed.climb && (
              <StatChip label="Climb" value={`${character.speed.climb} ft`} />
            )}
            {character.speed.burrow && (
              <StatChip label="Burrow" value={`${character.speed.burrow} ft`} />
            )}
          </div>
        </PanelSection>
      )}

      {/* ── Death Saving Throws (always visible but most relevant when HP=0) ── */}
      <PanelSection
        title="Death Saving Throws"
        icon={isDead ? '☠' : isStable ? '♥' : isDying ? '⚠' : '♡'}
      >
        {isDead && (
          <p
            style={{
              color: 'var(--color-danger)',
              fontFamily: 'var(--font-display)',
              fontSize: '0.8rem',
              marginBottom: '0.75rem',
            }}
          >
            3 failures — character is dead.
          </p>
        )}
        {isStable && !isDead && (
          <p
            style={{
              color: 'var(--color-success)',
              fontFamily: 'var(--font-display)',
              fontSize: '0.8rem',
              marginBottom: '0.75rem',
            }}
          >
            Stable — 3 successes.
          </p>
        )}
        <div style={{ display: 'flex', gap: '2rem', flexWrap: 'wrap' }}>
          {/* Successes */}
          <div>
            <div style={{ ...S.sectionLabel, marginBottom: '0.5rem' }}>Successes</div>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              {[1, 2, 3].map((n) => (
                <button
                  key={n}
                  onClick={() =>
                    handleDeathSave('success', character.deathSaveSuccesses >= n ? n - 1 : n)
                  }
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: '50%',
                    border: `2px solid ${character.deathSaveSuccesses >= n ? 'var(--color-success)' : 'var(--color-border)'}`,
                    background:
                      character.deathSaveSuccesses >= n ? 'var(--color-success)' : 'transparent',
                    cursor: 'pointer',
                    transition: 'all 0.15s',
                  }}
                  title={`${character.deathSaveSuccesses >= n ? 'Remove' : 'Add'} success ${n}`}
                />
              ))}
            </div>
          </div>
          {/* Failures */}
          <div>
            <div style={{ ...S.sectionLabel, marginBottom: '0.5rem' }}>Failures</div>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              {[1, 2, 3].map((n) => (
                <button
                  key={n}
                  onClick={() =>
                    handleDeathSave('failure', character.deathSaveFailures >= n ? n - 1 : n)
                  }
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: '50%',
                    border: `2px solid ${character.deathSaveFailures >= n ? 'var(--color-danger)' : 'var(--color-border)'}`,
                    background:
                      character.deathSaveFailures >= n ? 'var(--color-danger)' : 'transparent',
                    cursor: 'pointer',
                    transition: 'all 0.15s',
                  }}
                  title={`${character.deathSaveFailures >= n ? 'Remove' : 'Add'} failure ${n}`}
                />
              ))}
            </div>
          </div>
          {/* Reset button */}
          <div style={{ alignSelf: 'flex-end' }}>
            <button
              onClick={() => {
                updateMutation.mutate({
                  id: character.id,
                  input: { deathSaveSuccesses: 0, deathSaveFailures: 0 },
                });
              }}
              className="btn-fantasy-ghost"
              style={{ fontSize: '0.72rem', padding: '0.3rem 0.7rem' }}
            >
              Reset
            </button>
          </div>
        </div>
      </PanelSection>

      {/* ── Heroic Inspiration ── */}
      <PanelSection title="Heroic Inspiration" icon="✦">
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <button
            onClick={() => handleHeroicInspiration(!character.heroicInspiration)}
            style={{
              width: 44,
              height: 44,
              borderRadius: '50%',
              border: `2px solid ${character.heroicInspiration ? 'var(--color-gold)' : 'var(--color-border)'}`,
              background: character.heroicInspiration
                ? 'radial-gradient(circle, var(--color-gold) 0%, rgba(201,168,76,0.3) 100%)'
                : 'var(--color-surface)',
              cursor: 'pointer',
              fontSize: '1.25rem',
              transition: 'all 0.2s ease',
              boxShadow: character.heroicInspiration ? '0 0 12px rgba(201,168,76,0.5)' : 'none',
            }}
            title={
              character.heroicInspiration ? 'Use Heroic Inspiration' : 'Grant Heroic Inspiration'
            }
          >
            ✦
          </button>
          <div>
            <div
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: '0.85rem',
                color: character.heroicInspiration ? 'var(--color-gold)' : 'var(--color-text-dim)',
              }}
            >
              {character.heroicInspiration ? 'Inspired!' : 'No Inspiration'}
            </div>
            <div
              style={{
                fontSize: '0.7rem',
                color: 'var(--color-text-dim)',
                fontFamily: 'var(--font-body)',
              }}
            >
              Click to toggle. Use before any d20 roll.
            </div>
          </div>
        </div>
      </PanelSection>

      {/* ── Resistances, Vulnerabilities, Immunities ── */}
      <ResistancesSection
        character={character}
        onUpdate={(patch) => updateMutation.mutate({ id: character.id, input: patch })}
      />
    </div>
  );
}

const DAMAGE_TYPES = [
  'acid',
  'bludgeoning',
  'cold',
  'fire',
  'force',
  'lightning',
  'necrotic',
  'piercing',
  'poison',
  'psychic',
  'radiant',
  'slashing',
  'thunder',
];
const CONDITION_NAMES = [
  'blinded',
  'charmed',
  'deafened',
  'exhaustion',
  'frightened',
  'grappled',
  'incapacitated',
  'invisible',
  'paralyzed',
  'petrified',
  'poisoned',
  'prone',
  'restrained',
  'stunned',
  'unconscious',
];

function ResistancesSection({
  character,
  onUpdate,
}: {
  character: Character;
  onUpdate: (patch: {
    resistances?: string[];
    vulnerabilities?: string[];
    immunities?: string[];
  }) => void;
}) {
  const [newRes, setNewRes] = useState('');
  const [newVuln, setNewVuln] = useState('');
  const [newImm, setNewImm] = useState('');

  const addTo = (field: 'resistances' | 'vulnerabilities' | 'immunities', value: string) => {
    const trimmed = value.trim().toLowerCase();
    if (!trimmed) return;
    const current = character[field] ?? [];
    if (current.includes(trimmed)) return;
    onUpdate({ [field]: [...current, trimmed] });
  };

  const removeFrom = (field: 'resistances' | 'vulnerabilities' | 'immunities', value: string) => {
    const current = character[field] ?? [];
    onUpdate({ [field]: current.filter((v) => v !== value) });
  };

  const SECTION_CONFIG = [
    {
      field: 'resistances' as const,
      label: 'Resistances',
      color: 'var(--color-success)',
      newVal: newRes,
      setNewVal: setNewRes,
    },
    {
      field: 'vulnerabilities' as const,
      label: 'Vulnerabilities',
      color: 'var(--color-danger)',
      newVal: newVuln,
      setNewVal: setNewVuln,
    },
    {
      field: 'immunities' as const,
      label: 'Immunities',
      color: 'var(--color-gold)',
      newVal: newImm,
      setNewVal: setNewImm,
    },
  ];

  const hasAny =
    (character.resistances?.length ?? 0) +
      (character.vulnerabilities?.length ?? 0) +
      (character.immunities?.length ?? 0) >
    0;

  return (
    <PanelSection title="Resistances & Immunities" icon="◈">
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        {SECTION_CONFIG.map(({ field, label, color, newVal, setNewVal }) => (
          <div key={field}>
            <div
              style={{
                fontSize: '0.6rem',
                fontFamily: 'var(--font-display)',
                letterSpacing: '0.2em',
                color,
                textTransform: 'uppercase' as const,
                marginBottom: '0.5rem',
              }}
            >
              {label}
            </div>
            <div
              style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '0.5rem' }}
            >
              {(character[field] ?? []).length === 0 ? (
                <span
                  style={{
                    fontSize: '0.78rem',
                    color: 'var(--color-text-dim)',
                    fontStyle: 'italic',
                  }}
                >
                  None
                </span>
              ) : (
                (character[field] ?? []).map((v) => (
                  <span
                    key={v}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.3rem',
                      padding: '0.15rem 0.6rem',
                      borderRadius: 999,
                      background: `${color}15`,
                      border: `1px solid ${color}40`,
                      fontSize: '0.75rem',
                      fontFamily: 'var(--font-display)',
                      color,
                      letterSpacing: '0.04em',
                      textTransform: 'capitalize' as const,
                    }}
                  >
                    {v}
                    <button
                      onClick={() => removeFrom(field, v)}
                      style={{
                        background: 'none',
                        border: 'none',
                        cursor: 'pointer',
                        color,
                        opacity: 0.6,
                        padding: 0,
                        fontSize: '0.65rem',
                        lineHeight: 1,
                      }}
                    >
                      ×
                    </button>
                  </span>
                ))
              )}
            </div>
            <div style={{ display: 'flex', gap: '0.4rem' }}>
              <select
                value={newVal}
                onChange={(e) => setNewVal(e.target.value)}
                style={{ ...S.input, flex: 1 }}
              >
                <option value="">+ Add {label.slice(0, -1)}</option>
                {[...DAMAGE_TYPES, ...(field === 'immunities' ? CONDITION_NAMES : [])].map((t) => (
                  <option key={t} value={t} style={{ textTransform: 'capitalize' }}>
                    {t}
                  </option>
                ))}
              </select>
              <button
                onClick={() => {
                  addTo(field, newVal);
                  setNewVal('');
                }}
                disabled={!newVal}
                className="btn-fantasy-ghost"
                style={{ fontSize: '0.75rem', padding: '0.3rem 0.6rem', flexShrink: 0 }}
              >
                Add
              </button>
            </div>
          </div>
        ))}
        {!hasAny && (
          <p
            style={{
              fontSize: '0.78rem',
              color: 'var(--color-text-dim)',
              fontStyle: 'italic',
              fontFamily: 'var(--font-body)',
            }}
          >
            No resistances, vulnerabilities, or immunities configured.
          </p>
        )}
      </div>
    </PanelSection>
  );
}

function StatChip({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ ...S.card, textAlign: 'center', padding: '0.625rem 1rem' }}>
      <div
        style={{
          fontSize: '0.62rem',
          fontFamily: 'var(--font-display)',
          letterSpacing: '0.15em',
          color: 'var(--color-text-dim)',
          textTransform: 'uppercase',
          marginBottom: '0.2rem',
        }}
      >
        {label}
      </div>
      <div
        style={{
          fontSize: '0.9rem',
          fontWeight: 600,
          fontFamily: 'var(--font-display)',
          color: 'var(--color-text)',
        }}
      >
        {value}
      </div>
    </div>
  );
}

// ── Skills Panel ──────────────────────────────────────────────────────────────

function SkillsPanel({
  characterId,
  abilityScores,
  skills,
  proficiencyBonus,
}: {
  characterId: string;
  abilityScores: CharacterAbilityScores;
  skills: CharacterSkill[];
  proficiencyBonus: number;
}) {
  const upsertSkillsMutation = useUpsertSkills(characterId);
  // Local optimistic state so clicks feel instant
  const [localSkills, setLocalSkills] = useState<CharacterSkill[]>(skills);
  // Sync when server data changes (e.g. after query invalidation)
  useEffect(() => {
    setLocalSkills(skills);
  }, [skills]);

  const skillMap = Object.fromEntries(localSkills.map((s) => [s.skillName, s])) as Record<
    string,
    CharacterSkill
  >;
  const scores: Record<string, number> = {
    strength: abilityScores.strength,
    dexterity: abilityScores.dexterity,
    constitution: abilityScores.constitution,
    intelligence: abilityScores.intelligence,
    wisdom: abilityScores.wisdom,
    charisma: abilityScores.charisma,
  };

  // Cycle: none → proficient → expertise → none
  const handleToggleSkill = (skillName: string) => {
    const entry = skillMap[skillName];
    const proficient = entry?.proficient ?? false;
    const expertise = entry?.expertise ?? false;

    let newProficient = false;
    let newExpertise = false;
    if (!proficient && !expertise) {
      newProficient = true;
    } else if (proficient && !expertise) {
      newProficient = true;
      newExpertise = true;
    } else {
      // both → back to none
    }

    // Optimistic update
    setLocalSkills((prev) => {
      const existing = prev.find((s) => s.skillName === skillName);
      if (existing) {
        return prev.map((s) =>
          s.skillName === skillName
            ? { ...s, proficient: newProficient, expertise: newExpertise }
            : s,
        );
      }
      return [
        ...prev,
        { characterId, skillName, proficient: newProficient, expertise: newExpertise },
      ];
    });

    // Build full skills array for upsert
    const updatedSkills = SKILL_NAMES.map((sn) => {
      if (sn === skillName) {
        return { skillName: sn, proficient: newProficient, expertise: newExpertise };
      }
      const e = skillMap[sn];
      return {
        skillName: sn,
        proficient: e?.proficient ?? false,
        expertise: e?.expertise ?? false,
      };
    });
    upsertSkillsMutation.mutate({ skills: updatedSkills } as UpsertSkillsInput);
  };

  // Compute passive perception
  const perceptionEntry = skillMap['Perception'];
  const perceptionProficient = perceptionEntry?.proficient ?? false;
  const perceptionExpertise = perceptionEntry?.expertise ?? false;
  const perceptionBase = abilityModifier(scores['wisdom'] ?? 10);
  const perceptionBonus = perceptionExpertise
    ? perceptionBase + proficiencyBonus * 2
    : perceptionProficient
      ? perceptionBase + proficiencyBonus
      : perceptionBase;
  const passivePerception = passiveScore(perceptionBonus);

  return (
    <PanelSection title="Skills" icon="◈">
      {/* Passive Perception */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.75rem',
        marginBottom: '0.75rem',
        padding: '0.5rem 0.75rem',
        background: 'var(--color-bg)',
        border: '1px solid var(--color-border)',
        borderRadius: 6,
      }}>
        <span style={{
          fontSize: '0.62rem',
          fontFamily: 'var(--font-display)',
          letterSpacing: '0.12em',
          textTransform: 'uppercase',
          color: 'var(--color-text-dim)',
        }}>
          Passive Perception
        </span>
        <span style={{
          fontSize: '0.95rem',
          fontWeight: 700,
          fontFamily: 'var(--font-display)',
          color: 'var(--color-gold)',
        }}>
          {passivePerception}
        </span>
      </div>

      <p
        style={{
          marginBottom: '0.5rem',
          fontSize: '0.68rem',
          fontFamily: 'var(--font-display)',
          letterSpacing: '0.08em',
          color: 'var(--color-text-dim)',
        }}
      >
        Click dot to toggle: none → proficient → expertise → none
      </p>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
          gap: '0.25rem',
        }}
      >
        {SKILL_NAMES.map((skillName) => {
          const ability = SKILL_ABILITY[skillName];
          const entry = skillMap[skillName];
          const proficient = entry?.proficient ?? false;
          const expertise = entry?.expertise ?? false;
          const base = abilityModifier(scores[ability] ?? 10);
          const bonus = expertise
            ? base + proficiencyBonus * 2
            : proficient
              ? base + proficiencyBonus
              : base;
          return (
            <div
              key={skillName}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.625rem',
                padding: '0.5rem 0.75rem',
                borderRadius: 6,
                transition: 'background 0.15s ease',
                cursor: 'pointer',
              }}
              className="skill-row"
              onClick={() => handleToggleSkill(skillName)}
              title={
                expertise
                  ? 'Expertise — click to remove'
                  : proficient
                    ? 'Proficient — click for expertise'
                    : 'Not proficient — click to add'
              }
            >
              <span
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: expertise ? '0%' : '50%',
                  border: `1px solid ${expertise ? 'var(--color-gold)' : proficient ? 'var(--color-primary)' : 'var(--color-border)'}`,
                  background: expertise
                    ? 'var(--color-gold)'
                    : proficient
                      ? 'var(--color-primary)'
                      : 'transparent',
                  flexShrink: 0,
                  display: 'inline-block',
                  transition: 'all 0.15s ease',
                }}
              />
              <span
                style={{
                  flex: 1,
                  fontSize: '0.82rem',
                  textTransform: 'capitalize',
                  color: 'var(--color-text)',
                  fontFamily: 'var(--font-ui)',
                }}
              >
                {skillName.replace(/_/g, ' ')}
              </span>
              <span
                style={{
                  fontSize: '0.65rem',
                  fontFamily: 'var(--font-display)',
                  letterSpacing: '0.1em',
                  color: 'var(--color-text-dim)',
                  textTransform: 'uppercase',
                }}
              >
                {ABILITY_ABBREVIATIONS[ability as keyof typeof ABILITY_ABBREVIATIONS]}
              </span>
              <span
                style={{
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  fontFamily: 'var(--font-display)',
                  width: 32,
                  textAlign: 'right',
                  color: expertise
                    ? 'var(--color-gold)'
                    : proficient
                      ? 'var(--color-primary-hover)'
                      : 'var(--color-text)',
                }}
              >
                {formatModifier(bonus)}
              </span>
            </div>
          );
        })}
      </div>
      <p
        style={{
          marginTop: '0.75rem',
          fontSize: '0.68rem',
          fontFamily: 'var(--font-display)',
          letterSpacing: '0.08em',
          color: 'var(--color-text-dim)',
        }}
      >
        ● Proficient &nbsp;◆ Expertise (gold square)
      </p>
    </PanelSection>
  );
}

// ── Combat Panel ──────────────────────────────────────────────────────────────

const ACTION_TYPE_LABELS: Record<ActionType, string> = {
  action: 'Action',
  bonus_action: 'Bonus Action',
  reaction: 'Reaction',
  passive: 'Passive / Other',
};

const ACTION_TYPE_COLORS: Record<ActionType, string> = {
  action: 'var(--color-primary)',
  bonus_action: 'var(--color-gold)',
  reaction: '#5ecfb0',
  passive: 'var(--color-text-dim)',
};

function CombatPanel({
  characterId,
  attacks,
  resources,
  features,
  abilityScores,
  proficiencyBonus,
}: {
  characterId: string;
  attacks: CharacterAttack[];
  resources: CharacterResource[];
  features: CharacterFeature[];
  abilityScores: CharacterAbilityScores;
  proficiencyBonus: number;
}) {
  const [showAddAttack, setShowAddAttack] = useState(false);
  const [showAddResource, setShowAddResource] = useState(false);
  const [importModal, setImportModal] = useState<ImportTarget | null>(null);
  const createAttackMutation = useCreateAttack(characterId);
  const deleteAttackMutation = useDeleteAttack(characterId);
  const createResourceMutation = useCreateResource(characterId);
  const updateResourceMutation = useUpdateResource(characterId);
  const deleteResourceMutation = useDeleteResource(characterId);
  const createFeatureMutation = useCreateFeature(characterId);

  const [atkName, setAtkName] = useState('');
  const [atkType, setAtkType] = useState('melee_weapon');
  const [atkAbility, setAtkAbility] = useState('str');
  const [atkProficient, setAtkProficient] = useState(true);
  const [atkDmgDice, setAtkDmgDice] = useState('1d6');
  const [atkDmgType, setAtkDmgType] = useState('');
  const [atkMagicBonus, setAtkMagicBonus] = useState(0);

  const [resName, setResName] = useState('');
  const [resMax, setResMax] = useState(1);
  const [resRecharge, setResRecharge] = useState<'short_rest' | 'long_rest' | 'dawn'>('long_rest');

  const scores: Record<string, number> = {
    str: abilityScores.strength,
    dex: abilityScores.dexterity,
    con: abilityScores.constitution,
    int: abilityScores.intelligence,
    wis: abilityScores.wisdom,
    cha: abilityScores.charisma,
  };
  const calcAttackBonus = (atk: CharacterAttack) =>
    abilityModifier(scores[atk.ability] ?? 10) +
    (atk.proficient ? proficiencyBonus : 0) +
    atk.magicBonus;

  const handleAddAttack = async () => {
    if (!atkName) return;
    const input: CreateAttackInput = {
      name: atkName,
      attackType: atkType,
      ability: atkAbility,
      proficient: atkProficient,
      damageDice: atkDmgDice,
      damageType: atkDmgType || undefined,
      magicBonus: atkMagicBonus,
    };
    await createAttackMutation.mutateAsync(input);
    setAtkName('');
    setShowAddAttack(false);
  };

  const handleAddResource = async () => {
    if (!resName) return;
    const input: CreateResourceInput = {
      name: resName,
      max: resMax,
      current: resMax,
      recharge: resRecharge,
    };
    await createResourceMutation.mutateAsync(input);
    setResName('');
    setShowAddResource(false);
  };

  return (
    <div>
      {/* Attacks */}
      <PanelSection title="Attacks" icon="⚔">
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginBottom: '0.75rem' }}>
          <ImportJsonButton onClick={() => setImportModal('attack')} title="Import attacks from 5e.tools JSON" />
          <button
            onClick={() => setShowAddAttack(!showAddAttack)}
            className="btn-fantasy-ghost"
            style={{ fontSize: '0.75rem', padding: '0.4rem 0.875rem' }}
          >
            + Add Attack
          </button>
        </div>

        {showAddAttack && (
          <div style={{ ...S.card, marginBottom: '1rem' }}>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, 1fr)',
                gap: '0.5rem',
                marginBottom: '0.625rem',
              }}
            >
              <input
                placeholder="Attack name"
                value={atkName}
                onChange={(e) => setAtkName(e.target.value)}
                style={{ ...S.input, gridColumn: '1 / -1' }}
              />
              <select value={atkType} onChange={(e) => setAtkType(e.target.value)} style={S.input}>
                <option value="melee_weapon">Melee Weapon</option>
                <option value="ranged_weapon">Ranged Weapon</option>
                <option value="melee_spell">Melee Spell</option>
                <option value="ranged_spell">Ranged Spell</option>
              </select>
              <select
                value={atkAbility}
                onChange={(e) => setAtkAbility(e.target.value)}
                style={S.input}
              >
                {['str', 'dex', 'con', 'int', 'wis', 'cha'].map((a) => (
                  <option key={a} value={a}>
                    {a.toUpperCase()}
                  </option>
                ))}
              </select>
              <input
                placeholder="Damage (1d8)"
                value={atkDmgDice}
                onChange={(e) => setAtkDmgDice(e.target.value)}
                style={S.input}
              />
              <input
                placeholder="Damage type"
                value={atkDmgType}
                onChange={(e) => setAtkDmgType(e.target.value)}
                style={S.input}
              />
              <input
                type="number"
                placeholder="Magic bonus"
                value={atkMagicBonus}
                onChange={(e) => setAtkMagicBonus(Number(e.target.value))}
                style={S.input}
              />
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  fontSize: '0.82rem',
                  color: 'var(--color-text-muted)',
                }}
              >
                <input
                  type="checkbox"
                  checked={atkProficient}
                  onChange={(e) => setAtkProficient(e.target.checked)}
                />
                Proficient
              </label>
            </div>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button
                onClick={handleAddAttack}
                disabled={createAttackMutation.isPending}
                className="btn-fantasy"
                style={{ fontSize: '0.75rem', padding: '0.4rem 0.875rem' }}
              >
                Add
              </button>
              <button
                onClick={() => setShowAddAttack(false)}
                className="btn-fantasy-ghost"
                style={{ fontSize: '0.75rem', padding: '0.4rem 0.875rem' }}
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {attacks.length === 0 ? (
          <p
            style={{
              fontSize: '0.85rem',
              color: 'var(--color-text-muted)',
              fontFamily: 'var(--font-body)',
              fontStyle: 'italic',
            }}
          >
            No attacks configured.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {attacks.map((atk) => (
              <div
                key={atk.id}
                style={{
                  ...S.card,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '1rem',
                  flexWrap: 'wrap',
                }}
              >
                <span
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: '0.88rem',
                    fontWeight: 600,
                    flex: 1,
                    minWidth: 120,
                  }}
                >
                  {atk.name}
                </span>
                <span
                  style={{
                    fontSize: '0.72rem',
                    color: 'var(--color-text-dim)',
                    fontFamily: 'var(--font-display)',
                    letterSpacing: '0.06em',
                    textTransform: 'capitalize',
                  }}
                >
                  {atk.attackType.replace(/_/g, ' ')}
                </span>
                <span
                  style={{
                    fontSize: '0.9rem',
                    fontWeight: 700,
                    color: 'var(--color-primary-hover)',
                    fontFamily: 'var(--font-display)',
                    minWidth: 36,
                    textAlign: 'center',
                  }}
                >
                  {formatModifier(calcAttackBonus(atk))}
                </span>
                <span style={{ fontSize: '0.82rem', color: 'var(--color-text-muted)' }}>
                  {atk.damageDice}
                  {atk.damageType && ` ${atk.damageType}`}
                </span>
                <button
                  onClick={() => deleteAttackMutation.mutate(atk.id)}
                  style={{
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    color: 'var(--color-danger)',
                    fontSize: '0.75rem',
                    opacity: 0.6,
                    transition: 'opacity 0.15s',
                  }}
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}
      </PanelSection>

      {/* Resources */}
      <PanelSection title="Class Resources" icon="⟡">
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginBottom: '0.75rem' }}>
          <ImportJsonButton onClick={() => setImportModal('resource')} title="Import resources from 5e.tools JSON" />
          <button
            onClick={() => setShowAddResource(!showAddResource)}
            className="btn-fantasy-ghost"
            style={{ fontSize: '0.75rem', padding: '0.4rem 0.875rem' }}
          >
            + Add Resource
          </button>
        </div>

        {showAddResource && (
          <div style={{ ...S.card, marginBottom: '1rem' }}>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, 1fr)',
                gap: '0.5rem',
                marginBottom: '0.625rem',
              }}
            >
              <input
                placeholder="Resource name (Ki Points…)"
                value={resName}
                onChange={(e) => setResName(e.target.value)}
                style={{ ...S.input, gridColumn: '1 / -1' }}
              />
              <input
                type="number"
                placeholder="Max"
                value={resMax}
                onChange={(e) => setResMax(Number(e.target.value))}
                style={S.input}
                min={1}
              />
              <select
                value={resRecharge}
                onChange={(e) =>
                  setResRecharge(e.target.value as 'short_rest' | 'long_rest' | 'dawn')
                }
                style={S.input}
              >
                <option value="short_rest">Short Rest</option>
                <option value="long_rest">Long Rest</option>
                <option value="dawn">Dawn</option>
              </select>
            </div>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button
                onClick={handleAddResource}
                disabled={createResourceMutation.isPending}
                className="btn-fantasy"
                style={{ fontSize: '0.75rem', padding: '0.4rem 0.875rem' }}
              >
                Add
              </button>
              <button
                onClick={() => setShowAddResource(false)}
                className="btn-fantasy-ghost"
                style={{ fontSize: '0.75rem', padding: '0.4rem 0.875rem' }}
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {resources.length === 0 ? (
          <p
            style={{
              fontSize: '0.85rem',
              color: 'var(--color-text-muted)',
              fontFamily: 'var(--font-body)',
              fontStyle: 'italic',
            }}
          >
            No resources tracked.
          </p>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
              gap: '0.75rem',
            }}
          >
            {resources.map((res) => (
              <ResourceCard
                key={res.id}
                resource={res}
                onUse={() =>
                  updateResourceMutation.mutate({
                    resourceId: res.id,
                    input: { current: Math.max(0, res.current - 1) },
                  })
                }
                onRestore={() =>
                  updateResourceMutation.mutate({
                    resourceId: res.id,
                    input: { current: Math.min(res.max, res.current + 1) },
                  })
                }
                onDelete={() => deleteResourceMutation.mutate(res.id)}
              />
            ))}
          </div>
        )}
      </PanelSection>

      {/* Action-categorized features */}
      {((['action', 'bonus_action', 'reaction', 'passive'] as ActionType[]).some(
        (t) => features.filter((f) => f.actionType === t).length > 0,
      ) ||
        features.some((f) => !f.actionType)) && (
        <PanelSection title="Combat Abilities" icon="◈">
          {(['action', 'bonus_action', 'reaction', 'passive'] as ActionType[]).map((type) => {
            const group = features.filter((f) => f.actionType === type);
            if (group.length === 0) return null;
            return (
              <div key={type} style={{ marginBottom: '1rem' }}>
                <div
                  style={{
                    fontSize: '0.6rem',
                    fontFamily: 'var(--font-display)',
                    letterSpacing: '0.22em',
                    textTransform: 'uppercase' as const,
                    color: ACTION_TYPE_COLORS[type],
                    marginBottom: '0.5rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                  }}
                >
                  <div
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: '50%',
                      background: ACTION_TYPE_COLORS[type],
                      flexShrink: 0,
                    }}
                  />
                  {ACTION_TYPE_LABELS[type]}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {group.map((feat) => (
                    <CombatFeatureRow key={feat.id} feature={feat} />
                  ))}
                </div>
              </div>
            );
          })}
          {/* Uncategorized features */}
          {features.filter((f) => !f.actionType).length > 0 && (
            <div>
              <div
                style={{
                  fontSize: '0.6rem',
                  fontFamily: 'var(--font-display)',
                  letterSpacing: '0.22em',
                  textTransform: 'uppercase' as const,
                  color: 'var(--color-text-dim)',
                  marginBottom: '0.5rem',
                  opacity: 0.6,
                }}
              >
                Uncategorized
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {features
                  .filter((f) => !f.actionType)
                  .map((feat) => (
                    <CombatFeatureRow key={feat.id} feature={feat} />
                  ))}
              </div>
            </div>
          )}
          <p
            style={{
              marginTop: '0.75rem',
              fontSize: '0.68rem',
              fontFamily: 'var(--font-body)',
              color: 'var(--color-text-dim)',
              fontStyle: 'italic',
            }}
          >
            Set action type on features in the Features tab.
          </p>
        </PanelSection>
      )}

      {/* Import JSON modal */}
      {importModal && (
        <ImportJsonModal
          target={importModal}
          onClose={() => setImportModal(null)}
          onImportAttacks={async (items) => {
            for (const item of items) await createAttackMutation.mutateAsync(item);
          }}
          onImportResources={async (items) => {
            for (const item of items) await createResourceMutation.mutateAsync(item);
          }}
          onImportFeatures={async (items) => {
            for (const item of items) await createFeatureMutation.mutateAsync(item);
          }}
        />
      )}
    </div>
  );
}

function CombatFeatureRow({ feature }: { feature: CharacterFeature }) {
  return (
    <div
      style={{
        ...S.card,
        padding: '0.6rem 0.875rem',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '0.75rem',
      }}
    >
      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            flexWrap: 'wrap',
          }}
        >
          <span
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: '0.85rem',
              fontWeight: 600,
            }}
          >
            {feature.name}
          </span>
          {feature.source && (
            <span
              style={{
                fontSize: '0.62rem',
                fontFamily: 'var(--font-display)',
                color: 'var(--color-text-dim)',
                background: 'rgba(255,255,255,0.04)',
                border: '1px solid var(--color-border)',
                borderRadius: 999,
                padding: '0.05rem 0.4rem',
              }}
            >
              {feature.source}
            </span>
          )}
        </div>
        {feature.description && (
          <p
            style={{
              marginTop: '0.3rem',
              fontSize: '0.78rem',
              color: 'var(--color-text-muted)',
              fontFamily: 'var(--font-body)',
              lineHeight: 1.5,
              whiteSpace: 'pre-wrap',
            }}
          >
            {feature.description}
          </p>
        )}
      </div>
      {feature.usesMax !== null && (
        <div
          style={{
            display: 'flex',
            gap: '0.2rem',
            flexShrink: 0,
          }}
        >
          {Array.from({ length: feature.usesMax }).map((_, i) => (
            <div
              key={i}
              style={{
                width: 12,
                height: 12,
                borderRadius: 3,
                border: `1px solid ${i < (feature.usesRemaining ?? 0) ? 'var(--color-primary)' : 'var(--color-border)'}`,
                background:
                  i < (feature.usesRemaining ?? 0) ? 'var(--color-primary)' : 'transparent',
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function ResourceCard({
  resource,
  onUse,
  onRestore,
  onDelete,
}: {
  resource: CharacterResource;
  onUse: () => void;
  onRestore: () => void;
  onDelete: () => void;
}) {
  const pct = resource.max > 0 ? (resource.current / resource.max) * 100 : 0;
  return (
    <div style={{ ...S.card }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '0.625rem',
        }}
      >
        <div>
          <span style={{ fontFamily: 'var(--font-display)', fontSize: '0.85rem', fontWeight: 600 }}>
            {resource.name}
          </span>
          <span
            style={{
              marginLeft: '0.5rem',
              fontSize: '0.62rem',
              fontFamily: 'var(--font-display)',
              letterSpacing: '0.1em',
              color: 'var(--color-text-dim)',
            }}
          >
            ({resource.recharge.replace(/_/g, ' ')})
          </span>
        </div>
        <button
          onClick={onDelete}
          style={{
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            color: 'var(--color-danger)',
            fontSize: '0.75rem',
            opacity: 0.5,
          }}
        >
          ✕
        </button>
      </div>
      {/* Pips */}
      <div style={{ display: 'flex', gap: '0.25rem', marginBottom: '0.5rem', flexWrap: 'wrap' }}>
        {Array.from({ length: Math.min(resource.max, 20) }).map((_, i) => (
          <div
            key={i}
            style={{
              width: 14,
              height: 14,
              borderRadius: 3,
              border: `1px solid ${i < resource.current ? 'var(--color-primary)' : 'var(--color-border)'}`,
              background: i < resource.current ? 'var(--color-primary)' : 'transparent',
              transition: 'all 0.2s ease',
            }}
          />
        ))}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span
          style={{
            fontSize: '0.8rem',
            fontFamily: 'var(--font-display)',
            color: 'var(--color-primary-hover)',
          }}
        >
          {resource.current}/{resource.max}
        </span>
        <div style={{ display: 'flex', gap: '0.35rem' }}>
          <button
            onClick={onUse}
            disabled={resource.current === 0}
            className="btn-fantasy-ghost"
            style={{ fontSize: '0.75rem', padding: '0.2rem 0.6rem' }}
          >
            −
          </button>
          <button
            onClick={onRestore}
            disabled={resource.current >= resource.max}
            className="btn-fantasy-ghost"
            style={{ fontSize: '0.75rem', padding: '0.2rem 0.6rem' }}
          >
            +
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Spells Panel ──────────────────────────────────────────────────────────────

function SpellsPanel({
  characterId,
  spells,
  srdSpellMap,
  spellSlots,
  abilityScores,
  proficiencyBonus,
  classes,
}: {
  characterId: string;
  spells: CharacterSpell[];
  srdSpellMap: Record<string, SrdSpell>;
  spellSlots: CharacterSpellSlot[];
  abilityScores: CharacterAbilityScores;
  proficiencyBonus: number;
  classes: CharacterClass[];
}) {
  const removeSpellMutation = useRemoveSpell(characterId);
  const updateSlotMutation = useUpdateSpellSlot(characterId);
  const addSpellMutation = useAddSpell(characterId);

  const [showSpellSearch, setShowSpellSearch] = useState(false);
  const [spellSearchQuery, setSpellSearchQuery] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [importModal, setImportModal] = useState<ImportTarget | null>(null);

  const classNames = useMemo(
    () => Array.from(new Set(classes.map((c) => c.className).filter(Boolean))),
    [classes],
  );

  const alreadyAddedIds = useMemo(() => new Set(spells.map((s) => s.spellId)), [spells]);

  // Filter SRD spells by search query and optional class filter
  const filteredSrdSpells = useMemo(() => {
    if (!spellSearchQuery.trim() && !classFilter) return [];
    const q = spellSearchQuery.trim().toLowerCase();
    return Object.values(srdSpellMap)
      .filter((s) => {
        if (alreadyAddedIds.has(s.id)) return false;
        const matchesName = !q || s.name.toLowerCase().includes(q);
        const matchesClass =
          !classFilter || s.classes.some((c) => c.toLowerCase() === classFilter.toLowerCase());
        return matchesName && matchesClass;
      })
      .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name))
      .slice(0, 15);
  }, [spellSearchQuery, classFilter, srdSpellMap, alreadyAddedIds]);

  const handleAddSpell = async (spellId: string) => {
    const input: AddSpellInput = {
      spellId,
      prepared: false,
      inSpellbook: true,
      known: true,
    };
    await addSpellMutation.mutateAsync(input);
    setSpellSearchQuery('');
  };

  const slotMap = Object.fromEntries(spellSlots.map((s) => [s.slotLevel, s])) as Record<
    number,
    CharacterSpellSlot
  >;
  const byLevel: Record<number, CharacterSpell[]> = {};
  for (const spell of spells) {
    const lvl = srdSpellMap[spell.spellId]?.level ?? 0;
    if (!byLevel[lvl]) byLevel[lvl] = [];
    byLevel[lvl].push(spell);
  }
  const levels = Object.keys(byLevel)
    .map(Number)
    .sort((a, b) => a - b);

  // ── Compute spellcasting stats ──
  const primaryClass = classes.find((c) => c.isPrimary) ?? classes[0];
  const classData = primaryClass ? getClassProficiencies(primaryClass.className) : null;
  const scAbility = classData?.spellProgression !== 'none'
    ? (() => {
        // Determine spellcasting ability from class data
        const SPELLCASTING_ABILITIES: Record<string, string> = {
          Bard: 'charisma', Cleric: 'wisdom', Druid: 'wisdom', Paladin: 'charisma',
          Ranger: 'wisdom', Sorcerer: 'charisma', Warlock: 'charisma', Wizard: 'intelligence',
          Artificer: 'intelligence',
        };
        return SPELLCASTING_ABILITIES[primaryClass?.className ?? ''];
      })()
    : undefined;
  const scAbilityScore = scAbility
    ? abilityScores[scAbility as keyof typeof abilityScores] as number
    : undefined;

  return (
    <div>
      {/* Spellcasting info bar */}
      {scAbility && scAbilityScore !== undefined && (
        <div style={{
          display: 'flex',
          gap: '1.5rem',
          marginBottom: '1rem',
          padding: '0.75rem 1rem',
          background: 'var(--color-bg)',
          border: '1px solid var(--color-border)',
          borderRadius: 6,
          flexWrap: 'wrap',
          alignItems: 'center',
        }}>
          <div>
            <div style={{ fontSize: '0.58rem', fontFamily: 'var(--font-display)', letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--color-text-dim)', marginBottom: 2 }}>
              Spellcasting Ability
            </div>
            <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--color-text)', fontFamily: 'var(--font-display)', textTransform: 'capitalize' }}>
              {scAbility.slice(0, 3).toUpperCase()}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.58rem', fontFamily: 'var(--font-display)', letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--color-text-dim)', marginBottom: 2 }}>
              Spell Save DC
            </div>
            <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--color-gold)', fontFamily: 'var(--font-display)' }}>
              {spellSaveDC(scAbilityScore, proficiencyBonus)}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.58rem', fontFamily: 'var(--font-display)', letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--color-text-dim)', marginBottom: 2 }}>
              Spell Attack
            </div>
            <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--color-primary-hover)', fontFamily: 'var(--font-display)' }}>
              +{spellAttackBonus(scAbilityScore, proficiencyBonus)}
            </div>
          </div>
        </div>
      )}

      {spellSlots.length > 0 && (
        <PanelSection title="Spell Slots" icon="✦">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
            {spellSlots.map((slot) => {
              const remaining = slot.total - slot.used;
              const pct = slot.total > 0 ? (remaining / slot.total) * 100 : 0;
              return (
                <div
                  key={slot.slotLevel}
                  style={{ ...S.card, minWidth: 70, textAlign: 'center', padding: '0.75rem' }}
                >
                  <div
                    style={{
                      fontSize: '0.6rem',
                      fontFamily: 'var(--font-display)',
                      letterSpacing: '0.15em',
                      color: 'var(--color-text-dim)',
                      textTransform: 'uppercase',
                      marginBottom: '0.3rem',
                    }}
                  >
                    {slot.slotLevel === 0 ? 'Cantrip' : `Lv ${slot.slotLevel}`}
                  </div>
                  <div
                    style={{
                      fontSize: '1.25rem',
                      fontWeight: 700,
                      fontFamily: 'var(--font-display)',
                      color: remaining > 0 ? 'var(--color-primary-hover)' : 'var(--color-text-dim)',
                    }}
                  >
                    {remaining}
                    <span style={{ fontSize: '0.7rem', color: 'var(--color-text-dim)' }}>
                      /{slot.total}
                    </span>
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      gap: '0.2rem',
                      justifyContent: 'center',
                      marginTop: '0.35rem',
                    }}
                  >
                    <button
                      onClick={() =>
                        updateSlotMutation.mutate({
                          slotLevel: slot.slotLevel,
                          used: Math.min(slot.total, slot.used + 1),
                        })
                      }
                      disabled={slot.used >= slot.total}
                      style={{
                        background: 'none',
                        border: '1px solid var(--color-border)',
                        borderRadius: 4,
                        width: 22,
                        height: 22,
                        cursor: 'pointer',
                        fontSize: '0.7rem',
                        color: 'var(--color-text-muted)',
                        transition: 'all 0.15s',
                      }}
                    >
                      −
                    </button>
                    <button
                      onClick={() =>
                        updateSlotMutation.mutate({
                          slotLevel: slot.slotLevel,
                          used: Math.max(0, slot.used - 1),
                        })
                      }
                      disabled={slot.used === 0}
                      style={{
                        background: 'none',
                        border: '1px solid var(--color-border)',
                        borderRadius: 4,
                        width: 22,
                        height: 22,
                        cursor: 'pointer',
                        fontSize: '0.7rem',
                        color: 'var(--color-text-muted)',
                        transition: 'all 0.15s',
                      }}
                    >
                      +
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </PanelSection>
      )}

      <PanelSection title="Spellbook" icon="◈">
        {/* ── Import & Add spell ── */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '0.5rem' }}>
          <ImportJsonButton onClick={() => setImportModal('spell')} title="Import spells from 5e.tools JSON" />
        </div>
        <div style={{ marginBottom: '1rem' }}>
          <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.5rem' }}>
            <input
              placeholder="Search for a spell to add…"
              value={spellSearchQuery}
              onChange={(e) => {
                setSpellSearchQuery(e.target.value);
                setShowSpellSearch(true);
              }}
              onFocus={() => setShowSpellSearch(true)}
              style={{ ...S.input, flex: 1 }}
            />
            {(spellSearchQuery || classFilter) && (
              <button
                onClick={() => {
                  setSpellSearchQuery('');
                  setClassFilter('');
                  setShowSpellSearch(false);
                }}
                className="btn-fantasy-ghost"
                style={{ fontSize: '0.75rem', padding: '0.4rem 0.7rem', flexShrink: 0 }}
              >
                ✕
              </button>
            )}
          </div>

          {/* Class filter chips */}
          {classNames.length > 0 && (
            <div
              style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginBottom: '0.5rem' }}
            >
              <button
                onClick={() => setClassFilter('')}
                style={{
                  fontSize: '0.7rem',
                  fontFamily: 'var(--font-display)',
                  letterSpacing: '0.06em',
                  padding: '0.25rem 0.6rem',
                  borderRadius: 12,
                  border: '1px solid var(--color-border)',
                  background: !classFilter ? 'var(--color-primary-hover)' : 'transparent',
                  color: !classFilter ? '#fff' : 'var(--color-text-muted)',
                  cursor: 'pointer',
                  transition: 'all 0.15s',
                }}
              >
                All
              </button>
              {classNames.map((cn) => (
                <button
                  key={cn}
                  onClick={() => {
                    setClassFilter(cn);
                    setShowSpellSearch(true);
                  }}
                  style={{
                    fontSize: '0.7rem',
                    fontFamily: 'var(--font-display)',
                    letterSpacing: '0.06em',
                    padding: '0.25rem 0.6rem',
                    borderRadius: 12,
                    border: '1px solid var(--color-border)',
                    background:
                      classFilter.toLowerCase() === cn.toLowerCase()
                        ? 'var(--color-primary-hover)'
                        : 'transparent',
                    color:
                      classFilter.toLowerCase() === cn.toLowerCase()
                        ? '#fff'
                        : 'var(--color-text-muted)',
                    cursor: 'pointer',
                    transition: 'all 0.15s',
                  }}
                >
                  {cn}
                </button>
              ))}
            </div>
          )}

          {showSpellSearch && filteredSrdSpells.length > 0 && (
            <div
              style={{
                ...S.card,
                padding: '0.5rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.25rem',
                maxHeight: 280,
                overflowY: 'auto',
              }}
            >
              {filteredSrdSpells.map((s) => (
                <button
                  key={s.id}
                  onClick={() => handleAddSpell(s.id)}
                  disabled={addSpellMutation.isPending}
                  style={{
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    textAlign: 'left',
                    padding: '0.375rem 0.625rem',
                    borderRadius: 5,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.625rem',
                    color: 'var(--color-text)',
                    fontSize: '0.85rem',
                    fontFamily: 'var(--font-ui)',
                    transition: 'background 0.1s',
                  }}
                  className="skill-row"
                >
                  <span
                    style={{
                      fontSize: '0.65rem',
                      fontFamily: 'var(--font-display)',
                      color: 'var(--color-text-dim)',
                      minWidth: 48,
                    }}
                  >
                    {s.level === 0 ? 'Cantrip' : `Lv ${s.level}`}
                  </span>
                  <span style={{ flex: 1 }}>{s.name}</span>
                  {s.school && (
                    <span
                      style={{
                        fontSize: '0.6rem',
                        color: 'var(--color-text-dim)',
                        fontFamily: 'var(--font-display)',
                        letterSpacing: '0.08em',
                      }}
                    >
                      {s.school}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
          {showSpellSearch && spellSearchQuery && filteredSrdSpells.length === 0 && (
            <p
              style={{
                fontSize: '0.8rem',
                color: 'var(--color-text-dim)',
                fontFamily: 'var(--font-body)',
                padding: '0.25rem 0',
              }}
            >
              No spells found.
            </p>
          )}
        </div>

        {levels.length === 0 ? (
          <p
            style={{
              fontSize: '0.85rem',
              color: 'var(--color-text-muted)',
              fontFamily: 'var(--font-body)',
              fontStyle: 'italic',
            }}
          >
            No spells in spellbook yet. Search above to add spells.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            {levels.map((lvl) => (
              <div key={lvl}>
                <p
                  style={{
                    fontSize: '0.65rem',
                    fontFamily: 'var(--font-display)',
                    letterSpacing: '0.2em',
                    color: 'var(--color-text-dim)',
                    textTransform: 'uppercase',
                    marginBottom: '0.5rem',
                  }}
                >
                  {lvl === 0 ? 'Cantrips' : `Level ${lvl}`}
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  {(byLevel[lvl] ?? []).map((spell) => {
                    const srd = srdSpellMap[spell.spellId];
                    return (
                      <div
                        key={spell.id}
                        style={{
                          ...S.card,
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.875rem',
                          flexWrap: 'wrap',
                        }}
                      >
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.4rem',
                              flexWrap: 'wrap',
                            }}
                          >
                            <span
                              style={{
                                fontFamily: 'var(--font-display)',
                                fontSize: '0.88rem',
                                fontWeight: 600,
                              }}
                            >
                              {srd?.name ?? spell.spellId}
                            </span>
                            {srd?.concentration && (
                              <span
                                style={{
                                  fontSize: '0.6rem',
                                  padding: '0.05rem 0.35rem',
                                  borderRadius: 3,
                                  background: 'rgba(61,107,191,0.15)',
                                  color: '#6b9ce0',
                                  border: '1px solid rgba(61,107,191,0.3)',
                                }}
                              >
                                C
                              </span>
                            )}
                            {srd?.ritual && (
                              <span
                                style={{
                                  fontSize: '0.6rem',
                                  padding: '0.05rem 0.35rem',
                                  borderRadius: 3,
                                  background: 'rgba(124,92,191,0.15)',
                                  color: 'var(--color-primary-hover)',
                                  border: '1px solid rgba(124,92,191,0.3)',
                                }}
                              >
                                R
                              </span>
                            )}
                            {spell.prepared && (
                              <span
                                style={{
                                  fontSize: '0.6rem',
                                  padding: '0.05rem 0.35rem',
                                  borderRadius: 3,
                                  background: 'rgba(61,184,122,0.12)',
                                  color: 'var(--color-success)',
                                  border: '1px solid rgba(61,184,122,0.3)',
                                }}
                              >
                                Prep
                              </span>
                            )}
                          </div>
                          {srd && (
                            <div
                              style={{
                                fontSize: '0.72rem',
                                color: 'var(--color-text-dim)',
                                fontFamily: 'var(--font-display)',
                                letterSpacing: '0.04em',
                                marginTop: '0.15rem',
                              }}
                            >
                              {srd.castingTime} · {srd.range} · {srd.duration}
                              {srd.school ? ` · ${srd.school}` : ''}
                            </div>
                          )}
                        </div>

                        <button
                          onClick={() => removeSpellMutation.mutate(spell.id)}
                          style={{
                            background: 'none',
                            border: 'none',
                            cursor: 'pointer',
                            color: 'var(--color-danger)',
                            fontSize: '0.75rem',
                            opacity: 0.5,
                          }}
                        >
                          ✕
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </PanelSection>

      {/* Import JSON modal */}
      {importModal && (
        <ImportJsonModal
          target={importModal}
          onClose={() => setImportModal(null)}
          onImportSpells={async (items) => {
            for (const item of items) await addSpellMutation.mutateAsync(item);
          }}
        />
      )}
    </div>
  );
}

// ── Inventory Panel ───────────────────────────────────────────────────────────

function InventoryPanel({
  characterId,
  items,
  currencies,
}: {
  characterId: string;
  items: CharacterItem[];
  currencies?: CharacterCurrencies;
}) {
  const addItemMutation = useAddItem(characterId);
  const updateItemMutation = useUpdateItem(characterId);
  const deleteItemMutation = useDeleteItem(characterId);
  const updateCurrenciesMutation = useUpdateCurrencies(characterId);

  const [showAddItem, setShowAddItem] = useState(false);
  const [customName, setCustomName] = useState('');
  const [qty, setQty] = useState(1);
  const [importModal, setImportModal] = useState<ImportTarget | null>(null);
  const [editCurrencies, setEditCurrencies] = useState(false);
  const [cp, setCp] = useState(currencies?.copper ?? 0);
  const [sp, setSp] = useState(currencies?.silver ?? 0);
  const [ep, setEp] = useState(currencies?.electrum ?? 0);
  const [gp, setGp] = useState(currencies?.gold ?? 0);
  const [pp, setPp] = useState(currencies?.platinum ?? 0);

  const handleAddItem = async () => {
    if (!customName) return;
    await addItemMutation.mutateAsync({ customName, quantity: qty } as AddItemInput);
    setCustomName('');
    setQty(1);
    setShowAddItem(false);
  };
  const handleSaveCurrencies = async () => {
    await updateCurrenciesMutation.mutateAsync({
      copper: cp,
      silver: sp,
      electrum: ep,
      gold: gp,
      platinum: pp,
    } as UpdateCurrenciesInput);
    setEditCurrencies(false);
  };

  const currencyFields = [
    { key: 'cp', label: 'CP', value: cp, set: setCp, actual: currencies?.copper, color: '#b87333' },
    { key: 'sp', label: 'SP', value: sp, set: setSp, actual: currencies?.silver, color: '#aaa' },
    { key: 'ep', label: 'EP', value: ep, set: setEp, actual: currencies?.electrum, color: '#7a9' },
    {
      key: 'gp',
      label: 'GP',
      value: gp,
      set: setGp,
      actual: currencies?.gold,
      color: 'var(--color-gold)',
    },
    {
      key: 'pp',
      label: 'PP',
      value: pp,
      set: setPp,
      actual: currencies?.platinum,
      color: '#c0c0ff',
    },
  ];

  return (
    <div>
      <PanelSection title="Currency" icon="◆">
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: '0.75rem', flexWrap: 'wrap' }}>
          {currencyFields.map(({ key, label, value, set, actual, color }) => (
            <div
              key={key}
              style={{ ...S.card, minWidth: 64, textAlign: 'center', padding: '0.625rem 0.875rem' }}
            >
              <div
                style={{
                  fontSize: '0.6rem',
                  fontFamily: 'var(--font-display)',
                  letterSpacing: '0.15em',
                  color,
                  textTransform: 'uppercase',
                  marginBottom: '0.25rem',
                  opacity: 0.8,
                }}
              >
                {label}
              </div>
              {editCurrencies ? (
                <input
                  type="number"
                  value={value}
                  onChange={(e) => set(Number(e.target.value))}
                  style={{ ...S.input, width: 56, textAlign: 'center', padding: '0.2rem' }}
                  min={0}
                />
              ) : (
                <div
                  style={{
                    fontSize: '1.15rem',
                    fontWeight: 700,
                    fontFamily: 'var(--font-display)',
                    color,
                  }}
                >
                  {actual ?? 0}
                </div>
              )}
            </div>
          ))}
          <div style={{ display: 'flex', gap: '0.5rem', paddingBottom: '2px' }}>
            {editCurrencies ? (
              <>
                <button
                  onClick={handleSaveCurrencies}
                  className="btn-fantasy"
                  style={{ fontSize: '0.75rem', padding: '0.4rem 0.875rem' }}
                >
                  Save
                </button>
                <button
                  onClick={() => setEditCurrencies(false)}
                  className="btn-fantasy-ghost"
                  style={{ fontSize: '0.75rem', padding: '0.4rem 0.875rem' }}
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                onClick={() => setEditCurrencies(true)}
                className="btn-fantasy-ghost"
                style={{ fontSize: '0.75rem', padding: '0.4rem 0.875rem' }}
              >
                Edit
              </button>
            )}
          </div>
        </div>
      </PanelSection>

      <PanelSection title="Inventory" icon="⬡">
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginBottom: '0.75rem' }}>
          <ImportJsonButton onClick={() => setImportModal('item')} title="Import items from 5e.tools JSON" />
          <button
            onClick={() => setShowAddItem(!showAddItem)}
            className="btn-fantasy-ghost"
            style={{ fontSize: '0.75rem', padding: '0.4rem 0.875rem' }}
          >
            + Add Item
          </button>
        </div>
        {showAddItem && (
          <div
            style={{
              ...S.card,
              marginBottom: '1rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.5rem',
            }}
          >
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <input
                placeholder="Item name"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                style={{ ...S.input, flex: 1 }}
              />
              <input
                type="number"
                placeholder="Qty"
                value={qty}
                onChange={(e) => setQty(Number(e.target.value))}
                style={{ ...S.input, width: 64 }}
                min={1}
              />
            </div>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button
                onClick={handleAddItem}
                disabled={addItemMutation.isPending}
                className="btn-fantasy"
                style={{ fontSize: '0.75rem', padding: '0.4rem 0.875rem' }}
              >
                Add
              </button>
              <button
                onClick={() => setShowAddItem(false)}
                className="btn-fantasy-ghost"
                style={{ fontSize: '0.75rem', padding: '0.4rem 0.875rem' }}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
        {items.length === 0 ? (
          <p
            style={{
              fontSize: '0.85rem',
              color: 'var(--color-text-muted)',
              fontFamily: 'var(--font-body)',
              fontStyle: 'italic',
            }}
          >
            Inventory is empty.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
            {items.map((item) => (
              <div
                key={item.id}
                style={{
                  ...S.card,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '1rem',
                  flexWrap: 'wrap',
                  padding: '0.625rem 1rem',
                }}
              >
                <span
                  style={{
                    flex: 1,
                    fontFamily: 'var(--font-display)',
                    fontSize: '0.85rem',
                    fontWeight: 500,
                    minWidth: 120,
                  }}
                >
                  {item.customName ?? item.srdItemName ?? '—'}
                </span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <button
                    onClick={() =>
                      updateItemMutation.mutate({
                        itemId: item.id,
                        input: { quantity: Math.max(0, item.quantity - 1) },
                      })
                    }
                    style={{
                      background: 'none',
                      border: '1px solid var(--color-border)',
                      borderRadius: 4,
                      width: 22,
                      height: 22,
                      cursor: 'pointer',
                      fontSize: '0.7rem',
                      color: 'var(--color-text-muted)',
                    }}
                  >
                    −
                  </button>
                  <span
                    style={{
                      fontSize: '0.85rem',
                      fontFamily: 'var(--font-display)',
                      width: 28,
                      textAlign: 'center',
                    }}
                  >
                    {item.quantity}
                  </span>
                  <button
                    onClick={() =>
                      updateItemMutation.mutate({
                        itemId: item.id,
                        input: { quantity: item.quantity + 1 },
                      })
                    }
                    style={{
                      background: 'none',
                      border: '1px solid var(--color-border)',
                      borderRadius: 4,
                      width: 22,
                      height: 22,
                      cursor: 'pointer',
                      fontSize: '0.7rem',
                      color: 'var(--color-text-muted)',
                    }}
                  >
                    +
                  </button>
                </div>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.3rem',
                    fontSize: '0.72rem',
                    color: 'var(--color-text-dim)',
                    fontFamily: 'var(--font-display)',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={item.equipped}
                    onChange={(e) =>
                      updateItemMutation.mutate({
                        itemId: item.id,
                        input: { equipped: e.target.checked },
                      })
                    }
                  />{' '}
                  Equipped
                </label>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.3rem',
                    fontSize: '0.72rem',
                    color: 'var(--color-text-dim)',
                    fontFamily: 'var(--font-display)',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={item.attuned}
                    onChange={(e) =>
                      updateItemMutation.mutate({
                        itemId: item.id,
                        input: { attuned: e.target.checked },
                      })
                    }
                  />{' '}
                  Attuned
                </label>
                <button
                  onClick={() => deleteItemMutation.mutate(item.id)}
                  style={{
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    color: 'var(--color-danger)',
                    fontSize: '0.75rem',
                    opacity: 0.5,
                  }}
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}
      </PanelSection>

      {/* Import JSON modal */}
      {importModal && (
        <ImportJsonModal
          target={importModal}
          onClose={() => setImportModal(null)}
          onImportItems={async (items) => {
            for (const item of items) await addItemMutation.mutateAsync(item);
          }}
        />
      )}
    </div>
  );
}

// ── Features Panel ────────────────────────────────────────────────────────────

function EditableFeatureCard({
  feature,
  onUpdate,
  onDelete,
}: {
  feature: CharacterFeature;
  onUpdate: (featureId: string, input: import('../../types').UpdateFeatureInput) => void;
  onDelete: (featureId: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [ename, setEname] = useState(feature.name);
  const [edesc, setEdesc] = useState(feature.description ?? '');
  const [esource, setEsource] = useState(feature.source ?? '');
  const [eusesMax, setEusesMax] = useState<number | ''>(feature.usesMax ?? '');
  const [erecharge, setErecharge] = useState<'short_rest' | 'long_rest' | 'dawn'>(
    (feature.recharge as 'short_rest' | 'long_rest' | 'dawn') ?? 'long_rest',
  );
  const [eactionType, setEactionType] = useState<ActionType | ''>(feature.actionType ?? '');

  const handleSaveEdit = () => {
    onUpdate(feature.id, {
      description: edesc || undefined,
      source: esource || undefined,
      usesMax: eusesMax !== '' ? Number(eusesMax) : undefined,
      recharge: erecharge,
      actionType: (eactionType as ActionType) || null,
    });
    setEditing(false);
  };

  return (
    <div style={S.card}>
      {editing ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          <input
            value={ename}
            onChange={(e) => setEname(e.target.value)}
            placeholder="Feature name"
            style={{ ...S.input, fontWeight: 600 }}
            disabled
          />
          <textarea
            value={edesc}
            onChange={(e) => setEdesc(e.target.value)}
            placeholder="Description"
            rows={3}
            style={{ ...S.input, resize: 'vertical', fontFamily: 'var(--font-body)' }}
          />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.5rem' }}>
            <input
              value={esource}
              onChange={(e) => setEsource(e.target.value)}
              placeholder="Source"
              style={S.input}
            />
            <select
              value={eactionType}
              onChange={(e) => setEactionType(e.target.value as ActionType | '')}
              style={S.input}
            >
              <option value="">No action type</option>
              <option value="action">Action</option>
              <option value="bonus_action">Bonus Action</option>
              <option value="reaction">Reaction</option>
              <option value="passive">Passive</option>
            </select>
            <input
              type="number"
              value={eusesMax}
              onChange={(e) => setEusesMax(e.target.value === '' ? '' : Number(e.target.value))}
              placeholder="Max uses"
              style={S.input}
              min={1}
            />
            <select
              value={erecharge}
              onChange={(e) => setErecharge(e.target.value as 'short_rest' | 'long_rest' | 'dawn')}
              style={S.input}
            >
              <option value="short_rest">Short Rest</option>
              <option value="long_rest">Long Rest</option>
              <option value="dawn">Dawn</option>
            </select>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button
              onClick={handleSaveEdit}
              className="btn-fantasy"
              style={{ fontSize: '0.75rem', padding: '0.4rem 0.875rem' }}
            >
              Save
            </button>
            <button
              onClick={() => setEditing(false)}
              className="btn-fantasy-ghost"
              style={{ fontSize: '0.75rem', padding: '0.4rem 0.875rem' }}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <>
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: '0.75rem',
            }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}
              >
                <span
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: '0.88rem',
                    fontWeight: 600,
                  }}
                >
                  {feature.name}
                </span>
                {feature.source && (
                  <span
                    style={{
                      fontSize: '0.65rem',
                      fontFamily: 'var(--font-display)',
                      letterSpacing: '0.08em',
                      color: 'var(--color-text-dim)',
                      background: 'rgba(255,255,255,0.04)',
                      border: '1px solid var(--color-border)',
                      borderRadius: 999,
                      padding: '0.05rem 0.45rem',
                    }}
                  >
                    {feature.source}
                  </span>
                )}
                {feature.actionType && (
                  <span
                    style={{
                      fontSize: '0.6rem',
                      fontFamily: 'var(--font-display)',
                      letterSpacing: '0.08em',
                      color: ACTION_TYPE_COLORS[feature.actionType],
                      background: `${ACTION_TYPE_COLORS[feature.actionType]}15`,
                      border: `1px solid ${ACTION_TYPE_COLORS[feature.actionType]}40`,
                      borderRadius: 999,
                      padding: '0.05rem 0.45rem',
                    }}
                  >
                    {ACTION_TYPE_LABELS[feature.actionType]}
                  </span>
                )}
                {feature.recharge !== 'none' && (
                  <span
                    style={{
                      fontSize: '0.6rem',
                      fontFamily: 'var(--font-display)',
                      color: 'var(--color-text-dim)',
                      opacity: 0.7,
                    }}
                  >
                    {feature.recharge === 'short_rest'
                      ? 'SR'
                      : feature.recharge === 'long_rest'
                        ? 'LR'
                        : 'Dawn'}
                  </span>
                )}
              </div>
              {feature.description && (
                <p
                  style={{
                    marginTop: '0.35rem',
                    fontSize: '0.82rem',
                    color: 'var(--color-text-muted)',
                    fontFamily: 'var(--font-body)',
                    lineHeight: 1.6,
                    whiteSpace: 'pre-wrap',
                  }}
                >
                  {feature.description}
                </p>
              )}
            </div>
            <div style={{ display: 'flex', gap: '0.4rem', flexShrink: 0 }}>
              <button
                onClick={() => setEditing(true)}
                style={{
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  color: 'var(--color-primary)',
                  fontSize: '0.7rem',
                  opacity: 0.6,
                }}
                title="Edit feature"
              >
                ✎
              </button>
              <button
                onClick={() => onDelete(feature.id)}
                style={{
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  color: 'var(--color-danger)',
                  fontSize: '0.75rem',
                  opacity: 0.5,
                }}
                title="Delete feature"
              >
                ✕
              </button>
            </div>
          </div>
          {feature.usesMax !== null && (
            <div
              style={{
                marginTop: '0.625rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.75rem',
                flexWrap: 'wrap',
              }}
            >
              <div style={{ display: 'flex', gap: '0.2rem' }}>
                {Array.from({ length: feature.usesMax }).map((_, i) => (
                  <div
                    key={i}
                    style={{
                      width: 14,
                      height: 14,
                      borderRadius: 3,
                      border: `1px solid ${i < (feature.usesRemaining ?? 0) ? 'var(--color-primary)' : 'var(--color-border)'}`,
                      background:
                        i < (feature.usesRemaining ?? 0) ? 'var(--color-primary)' : 'transparent',
                    }}
                  />
                ))}
              </div>
              <span
                style={{
                  fontSize: '0.75rem',
                  fontFamily: 'var(--font-display)',
                  color: 'var(--color-text-muted)',
                }}
              >
                {feature.usesRemaining ?? 0}/{feature.usesMax}
              </span>
              <div style={{ display: 'flex', gap: '0.3rem', marginLeft: 'auto' }}>
                <button
                  onClick={() =>
                    onUpdate(feature.id, {
                      usesRemaining: Math.max(0, (feature.usesRemaining ?? 0) - 1),
                    })
                  }
                  disabled={(feature.usesRemaining ?? 0) === 0}
                  className="btn-fantasy-ghost"
                  style={{ fontSize: '0.72rem', padding: '0.15rem 0.5rem' }}
                >
                  −
                </button>
                <button
                  onClick={() =>
                    onUpdate(feature.id, {
                      usesRemaining: Math.min(feature.usesMax!, (feature.usesRemaining ?? 0) + 1),
                    })
                  }
                  disabled={(feature.usesRemaining ?? 0) >= feature.usesMax!}
                  className="btn-fantasy-ghost"
                  style={{ fontSize: '0.72rem', padding: '0.15rem 0.5rem' }}
                >
                  +
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function FeaturesPanel({
  characterId,
  features,
}: {
  characterId: string;
  features: CharacterFeature[];
}) {
  const createFeatureMutation = useCreateFeature(characterId);
  const updateFeatureMutation = useUpdateFeature(characterId);
  const deleteFeatureMutation = useDeleteFeature(characterId);
  const [showAdd, setShowAdd] = useState(false);
  const [importModal, setImportModal] = useState<ImportTarget | null>(null);
  const [fname, setFname] = useState('');
  const [fdesc, setFdesc] = useState('');
  const [fsource, setFsource] = useState('');
  const [fusesMax, setFusesMax] = useState<number | ''>('');
  const [frecharge, setFrecharge] = useState<'short_rest' | 'long_rest' | 'dawn'>('long_rest');
  const [factionType, setFactionType] = useState<ActionType | ''>('');

  const handleAdd = async () => {
    if (!fname) return;
    const input: CreateFeatureInput = {
      name: fname,
      description: fdesc || undefined,
      source: fsource || undefined,
      usesMax: fusesMax !== '' ? Number(fusesMax) : undefined,
      recharge: frecharge,
      actionType: factionType || undefined,
    };
    await createFeatureMutation.mutateAsync(input);
    setFname('');
    setFdesc('');
    setFsource('');
    setFusesMax('');
    setFactionType('');
    setShowAdd(false);
  };

  return (
    <PanelSection title="Features & Traits" icon="⟡">
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginBottom: '0.75rem' }}>
        <ImportJsonButton onClick={() => setImportModal('feature')} title="Import features from 5e.tools JSON" />
        <button
          onClick={() => setShowAdd(!showAdd)}
          className="btn-fantasy-ghost"
          style={{ fontSize: '0.75rem', padding: '0.4rem 0.875rem' }}
        >
          + Add Feature
        </button>
      </div>

      {showAdd && (
        <div
          style={{
            ...S.card,
            marginBottom: '1rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.5rem',
          }}
        >
          <input
            placeholder="Feature name"
            value={fname}
            onChange={(e) => setFname(e.target.value)}
            style={S.input}
          />
          <textarea
            placeholder="Description (optional)"
            value={fdesc}
            onChange={(e) => setFdesc(e.target.value)}
            rows={2}
            style={{ ...S.input, resize: 'vertical', fontFamily: 'var(--font-body)' }}
          />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.5rem' }}>
            <input
              placeholder="Source (class/race/feat)"
              value={fsource}
              onChange={(e) => setFsource(e.target.value)}
              style={S.input}
            />
            <select
              value={factionType}
              onChange={(e) => setFactionType(e.target.value as ActionType | '')}
              style={S.input}
            >
              <option value="">No action type</option>
              <option value="action">Action</option>
              <option value="bonus_action">Bonus Action</option>
              <option value="reaction">Reaction</option>
              <option value="passive">Passive</option>
            </select>
            <input
              type="number"
              placeholder="Max uses"
              value={fusesMax}
              onChange={(e) => setFusesMax(e.target.value === '' ? '' : Number(e.target.value))}
              style={S.input}
              min={1}
            />
            <select
              value={frecharge}
              onChange={(e) => setFrecharge(e.target.value as 'short_rest' | 'long_rest' | 'dawn')}
              style={S.input}
            >
              <option value="short_rest">Short Rest</option>
              <option value="long_rest">Long Rest</option>
              <option value="dawn">Dawn</option>
            </select>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button
              onClick={handleAdd}
              disabled={createFeatureMutation.isPending}
              className="btn-fantasy"
              style={{ fontSize: '0.75rem', padding: '0.4rem 0.875rem' }}
            >
              Add
            </button>
            <button
              onClick={() => setShowAdd(false)}
              className="btn-fantasy-ghost"
              style={{ fontSize: '0.75rem', padding: '0.4rem 0.875rem' }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {features.length === 0 ? (
        <p
          style={{
            fontSize: '0.85rem',
            color: 'var(--color-text-muted)',
            fontFamily: 'var(--font-body)',
            fontStyle: 'italic',
          }}
        >
          No features tracked.
        </p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {features.map((feat) => (
            <EditableFeatureCard
              key={feat.id}
              feature={feat}
              onUpdate={(featureId, input) => updateFeatureMutation.mutate({ featureId, input })}
              onDelete={(featureId) => deleteFeatureMutation.mutate(featureId)}
            />
          ))}
        </div>
      )}
      {/* Import JSON modal */}
      {importModal && (
        <ImportJsonModal
          target={importModal}
          onClose={() => setImportModal(null)}
          onImportFeatures={async (items) => {
            for (const item of items) await createFeatureMutation.mutateAsync(item);
          }}
        />
      )}
    </PanelSection>
  );
}

// ── Notes & Proficiencies Panel ───────────────────────────────────────────────

function NotesPanel({
  character,
  notes,
  setNotes,
  editing,
  proficiencies,
  characterId,
}: {
  character: Character;
  notes: string;
  setNotes: (v: string) => void;
  editing: boolean;
  proficiencies: CharacterProficiency[];
  characterId: string;
}) {
  const deleteProf = useDeleteProficiency(characterId);
  const byType = proficiencies.reduce<Record<string, CharacterProficiency[]>>((acc, p) => {
    if (!acc[p.type]) acc[p.type] = [];
    (acc[p.type] as CharacterProficiency[]).push(p);
    return acc;
  }, {});

  return (
    <div>
      <PanelSection title="Notes" icon="᚛">
        {editing ? (
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={7}
            style={{
              ...S.input,
              resize: 'vertical',
              fontFamily: 'var(--font-body)',
              fontSize: '0.9rem',
              lineHeight: 1.7,
            }}
          />
        ) : (
          <p
            style={{
              fontSize: '0.9rem',
              color: character.notes ? 'var(--color-text-muted)' : 'var(--color-text-dim)',
              fontFamily: 'var(--font-body)',
              lineHeight: 1.7,
              fontStyle: character.notes ? 'normal' : 'italic',
              whiteSpace: 'pre-wrap',
            }}
          >
            {character.notes || 'No notes yet. Click Edit in the header to add notes.'}
          </p>
        )}
      </PanelSection>

      <PanelSection title="Proficiencies & Languages" icon="⟡">
        {proficiencies.length === 0 ? (
          <p
            style={{
              fontSize: '0.85rem',
              color: 'var(--color-text-muted)',
              fontFamily: 'var(--font-body)',
              fontStyle: 'italic',
            }}
          >
            None listed.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {Object.entries(byType).map(([type, profs]) => (
              <div key={type}>
                <p
                  style={{
                    fontSize: '0.62rem',
                    fontFamily: 'var(--font-display)',
                    letterSpacing: '0.2em',
                    color: 'var(--color-text-dim)',
                    textTransform: 'capitalize' as const,
                    marginBottom: '0.5rem',
                  }}
                >
                  {type}
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                  {profs.map((p) => (
                    <span
                      key={p.id}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                        borderRadius: 999,
                        border: '1px solid var(--color-border)',
                        background: 'var(--color-surface)',
                        padding: '0.2rem 0.75rem',
                        fontSize: '0.78rem',
                        fontFamily: 'var(--font-display)',
                        letterSpacing: '0.04em',
                        color: 'var(--color-text-muted)',
                      }}
                    >
                      {p.name}
                      <button
                        onClick={() => deleteProf.mutate(p.id)}
                        style={{
                          background: 'none',
                          border: 'none',
                          cursor: 'pointer',
                          color: 'var(--color-danger)',
                          fontSize: '0.7rem',
                          opacity: 0.5,
                          padding: 0,
                          lineHeight: 1,
                        }}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </PanelSection>
    </div>
  );
}
