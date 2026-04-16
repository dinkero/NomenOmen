// ---------------------------------------------------------------------------
// GameplayHud — Compact, always-visible gameplay overlay (Phase A–E)
//
// Anchored top-right of the map viewport.
// Collapsed → micro-bar (portrait + name + HP + AC, click to expand).
// Expanded  → identity strip, vitals, ability badges, skills, attacks,
//             spell-slot pips, resources, prepared spells, equipped items,
//             rest actions, inventory panel.
//
// Visual: dark-fantasy glassmorphism — matches FloatingPanel / SessionTopBar
//   aesthetic with Cinzel headers, violet/gold accent line, glow effects.
// ---------------------------------------------------------------------------

import { useState, useRef, useCallback } from 'react';
import type {
  Character,
  CharacterAbilityScores,
  CharacterClass,
  CharacterAttack,
  CharacterSpellSlot,
  CharacterResource,
  CharacterSpell,
  CharacterItem,
  CharacterCurrencies,
  CharacterSkill,
  UpdateCurrenciesInput,
  AddItemInput,
  UpdateItemInput,
  SrdSpell,
} from '../../types';
import {
  ABILITY_NAMES,
  ABILITY_ABBREVIATIONS,
  abilityModifier,
  SKILL_NAMES,
  SKILL_ABILITY,
  skillBonus,
} from '@nomenomen/shared';
import { formatModifier } from '../../utils/format';

// ── Types ────────────────────────────────────────────────────────────────────

export interface GameplayHudProps {
  /** The character to display. Undefined while loading. */
  character?: Character;
  abilityScores?: CharacterAbilityScores;
  classes?: CharacterClass[];
  /** Attacks from CharacterFullDetailResponse — shown in quick list. */
  attacks?: CharacterAttack[];
  /** Spell slots from CharacterFullDetailResponse — shown as pip bubbles. */
  spellSlots?: CharacterSpellSlot[];
  /** Class resources (Ki, Rage, etc.) from CharacterFullDetailResponse. */
  resources?: CharacterResource[];
  /** All spells from CharacterFullDetailResponse — filtered to prepared/known. */
  spells?: CharacterSpell[];
  /** All inventory items — filtered to equipped only. */
  items?: CharacterItem[];
  /**
   * SRD spell lookup map keyed by spell UUID.
   * Used to resolve spell names, school, concentration, ritual tags.
   * Falls back to spellId string when not supplied.
   */
  srdSpellMap?: Record<string, SrdSpell>;
  /** Character skill proficiencies — used to compute skill check bonuses. */
  skills?: CharacterSkill[];
  /** Whether the current user is the DM — adjusts label and close behaviour. */
  isDm?: boolean;
  /** Called when the DM closes the HUD (clears active character selection). */
  onClose?: () => void;
  /** Whether the HUD is loading data. */
  isLoading?: boolean;

  /**
   * Called when the player clicks a skill, ability modifier, or initiative badge
   * to roll a d20 with the precomputed modifier.
   * `notation` is a standard dice notation string e.g. "1d20+3".
   * `label` is the human-readable name of the roll (e.g. "Perception check").
   */
  onRollDice?: (notation: string, label: string) => void;

  /**
   * Called when the player clicks the initiative badge to roll initiative.
   * The server-authoritative roll total (from dice:roll_ack) will be used to
   * update the initiative panel — this is just a signal that initiative was rolled.
   */
  onRollInitiative?: () => void;

  /**
   * Called when the player manually overrides HP current or temp HP.
   * `current` is the new current HP value; `temp` is the new temp HP value.
   * Only provided when the viewer can edit the character (own character or DM).
   */
  onHpChange?: (current: number, temp: number) => void;

  // ── Phase D: interaction callbacks ──────────────────────────────────────

  /**
   * Called when a spell slot pip is clicked to expend or restore a slot.
   * `newUsed` is the new used count after the interaction.
   */
  onSpellSlotChange?: (slotLevel: number, newUsed: number) => void;

  /**
   * Called when a resource pip is clicked to expend or restore a resource.
   * `newCurrent` is the new current count after the interaction.
   */
  onResourceChange?: (resourceId: string, newCurrent: number) => void;

  /**
   * Called when the player clicks the cast button on a prepared spell.
   * `slotLevel` is 0 for cantrips; for leveled spells the caller chose the level.
   */
  onCastSpell?: (spellId: string, slotLevel: number) => void;

  /** Called when Short Rest is confirmed. */
  onShortRest?: () => void;

  /** Called when Long Rest is confirmed. */
  onLongRest?: () => void;

  /** True while a spell-slot / resource mutation is in flight. */
  isMutating?: boolean;

  // ── Phase E: inventory / currency props ─────────────────────────────────

  /** Current character currencies. */
  currencies?: CharacterCurrencies;

  /**
   * Called when the player edits currency amounts.
   * Only passed for the player's own character (undefined → read-only).
   */
  onCurrencyChange?: (input: UpdateCurrenciesInput) => void;

  /**
   * Called when the player adds an item.
   * Only passed for the player's own character.
   */
  onAddItem?: (input: AddItemInput) => void;

  /**
   * Called when the player updates an existing item (equip, quantity, etc.).
   * Only passed for the player's own character.
   */
  onUpdateItem?: (itemId: string, input: UpdateItemInput) => void;

  /**
   * Called when the player deletes an item.
   * Only passed for the player's own character.
   */
  onDeleteItem?: (itemId: string) => void;
}

// ── Constants ─────────────────────────────────────────────────────────────────

/**
 * Standard D&D 5e (2024) spellcasting ability per class.
 * Used to add the correct ability modifier to spell damage rolls.
 */
const SPELLCASTING_ABILITY_BY_CLASS: Record<string, keyof CharacterAbilityScores> = {
  Bard: 'charisma',
  Cleric: 'wisdom',
  Druid: 'wisdom',
  Paladin: 'charisma',
  Ranger: 'wisdom',
  Sorcerer: 'charisma',
  Warlock: 'charisma',
  Wizard: 'intelligence',
  Artificer: 'intelligence',
  // Subclasses that grant spellcasting (Fighter/Rogue archetypes)
  'Eldritch Knight': 'intelligence',
  'Arcane Trickster': 'intelligence',
};

// ── Helpers ──────────────────────────────────────────────────────────────────

function hpPercent(current: number, max: number): number {
  if (max <= 0) return 0;
  return Math.min(100, Math.max(0, (current / max) * 100));
}

function hpBarColor(pct: number): string {
  if (pct > 60) return 'gameplay-hud-hp-fill--high';
  if (pct > 30) return 'gameplay-hud-hp-fill--mid';
  return 'gameplay-hud-hp-fill--low';
}

/** Short school abbreviation for overlay badges. */
function schoolAbbr(school: string | null | undefined): string {
  if (!school) return '';
  const map: Record<string, string> = {
    Abjuration: 'Abj',
    Conjuration: 'Conj',
    Divination: 'Div',
    Enchantment: 'Ench',
    Evocation: 'Evoc',
    Illusion: 'Illu',
    Necromancy: 'Nec',
    Transmutation: 'Trans',
  };
  return map[school] ?? school.slice(0, 4);
}

// ── Sub-components ────────────────────────────────────────────────────────────

/** Collapsed micro-bar: portrait + name + HP + AC. */
function MicroBar({
  character,
  classes,
  onExpand,
}: {
  character: Character;
  classes?: CharacterClass[];
  onExpand: () => void;
}) {
  const pct = hpPercent(character.hitPointsCurrent, character.hitPointsMax);
  const primaryClass = classes?.[0];
  const classLabel = primaryClass ? `${primaryClass.className} ${primaryClass.level}` : '';

  return (
    <button
      onClick={onExpand}
      className="gameplay-hud-micro w-full text-left"
      aria-label="Expand character HUD"
    >
      {/* Portrait */}
      <div
        className="gameplay-hud-portrait flex-shrink-0"
        style={{ width: 32, height: 32, fontSize: 13, border: '2px solid rgba(124,92,191,0.4)' }}
      >
        {character.portraitUrl ? (
          <img
            src={character.portraitUrl}
            alt={character.name}
            className="h-full w-full rounded-full object-cover"
          />
        ) : (
          <span style={{ fontFamily: 'var(--font-display)' }}>
            {character.name.charAt(0).toUpperCase()}
          </span>
        )}
      </div>

      {/* Name + class + HP */}
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-1.5">
          <span
            className="truncate text-xs font-semibold"
            style={{ color: 'var(--color-text)', fontFamily: 'var(--font-ui)' }}
          >
            {character.name}
          </span>
          {classLabel && (
            <span
              style={{
                fontSize: 10,
                color: 'var(--color-text-muted)',
                fontFamily: 'var(--font-ui)',
              }}
            >
              {classLabel}
            </span>
          )}
        </div>
        <div className="mt-1 flex items-center gap-1.5">
          <div className="gameplay-hud-hp-track flex-1" style={{ height: 4 }}>
            <div
              className={`gameplay-hud-hp-fill ${hpBarColor(pct)}`}
              style={{ width: `${pct}%` }}
            />
          </div>
          <span
            style={{ fontSize: 10, color: 'var(--color-text-muted)', fontFamily: 'var(--font-ui)' }}
          >
            {character.hitPointsCurrent}/{character.hitPointsMax}
          </span>
        </div>
      </div>

      {/* AC */}
      <div
        className="gameplay-hud-stat-box flex-shrink-0 flex-col"
        style={{ gap: 0, padding: '3px 8px' }}
      >
        <span className="gameplay-hud-stat-value" style={{ fontSize: 13 }}>
          {character.armorClass}
        </span>
        <span className="gameplay-hud-stat-label">AC</span>
      </div>

      {/* Expand chevron */}
      <svg
        viewBox="0 0 10 6"
        fill="none"
        className="h-2 w-2.5 flex-shrink-0"
        style={{ color: 'var(--color-text-muted)' }}
      >
        <path
          d="M1 1L5 5L9 1"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}

/** Identity strip: portrait, name, race, primary class + level. */
function IdentityStrip({
  character,
  classes,
  isDm,
}: {
  character: Character;
  classes?: CharacterClass[];
  isDm?: boolean;
}) {
  const primaryClass = classes?.[0];
  const classLabel = primaryClass
    ? `${primaryClass.className}${primaryClass.subclassName ? ` (${primaryClass.subclassName})` : ''} ${primaryClass.level}`
    : '—';

  return (
    <div className="flex items-center gap-2.5">
      {/* Portrait */}
      <div className="gameplay-hud-portrait flex-shrink-0">
        {character.portraitUrl ? (
          <img
            src={character.portraitUrl}
            alt={character.name}
            className="h-full w-full rounded-full object-cover"
          />
        ) : (
          <span style={{ fontFamily: 'var(--font-display)' }}>
            {character.name.charAt(0).toUpperCase()}
          </span>
        )}
      </div>

      {/* Identity text */}
      <div className="min-w-0 flex-1">
        {isDm && (
          <div
            className="mb-0.5"
            style={{
              fontSize: 8,
              letterSpacing: '0.14em',
              textTransform: 'uppercase',
              fontFamily: 'var(--font-ui)',
              color: 'rgba(201,168,76,0.75)',
            }}
          >
            Inspecting
          </div>
        )}
        <div
          className="truncate font-bold"
          style={{ fontSize: 14, color: 'var(--color-text)', fontFamily: 'var(--font-display)' }}
        >
          {character.name}
        </div>
        <div
          style={{
            fontSize: 10,
            color: 'var(--color-text-muted)',
            fontFamily: 'var(--font-body)',
            fontStyle: 'italic',
          }}
        >
          {[character.race, classLabel].filter(Boolean).join(' · ')}
        </div>
      </div>
    </div>
  );
}

/** HP bar, temp HP, AC shield, speed. */
function VitalsBar({
  character,
  onRollInitiative,
  onRollDice,
  onHpChange,
}: {
  character: Character;
  onRollInitiative?: () => void;
  onRollDice?: (notation: string, label: string) => void;
  onHpChange?: (current: number, temp: number) => void;
}) {
  const pct = hpPercent(character.hitPointsCurrent, character.hitPointsMax);
  const walkSpeed = character.speed?.walk ?? 30;

  // ── Inline HP editing state ─────────────────────────────────────────────
  const [editingHp, setEditingHp] = useState(false);
  const [hpCurrentDraft, setHpCurrentDraft] = useState('');
  const [editingTemp, setEditingTemp] = useState(false);
  const [hpTempDraft, setHpTempDraft] = useState('');
  const hpCurrentInputRef = useRef<HTMLInputElement>(null);
  const hpTempInputRef = useRef<HTMLInputElement>(null);

  const startEditHp = useCallback(() => {
    if (!onHpChange) return;
    setHpCurrentDraft(String(character.hitPointsCurrent));
    setEditingHp(true);
    setTimeout(() => hpCurrentInputRef.current?.select(), 0);
  }, [onHpChange, character.hitPointsCurrent]);

  const commitEditHp = useCallback(() => {
    const parsed = parseInt(hpCurrentDraft, 10);
    const newCurrent = isNaN(parsed)
      ? character.hitPointsCurrent
      : Math.max(0, Math.min(parsed, character.hitPointsMax));
    onHpChange?.(newCurrent, character.hitPointsTemp);
    setEditingHp(false);
  }, [
    hpCurrentDraft,
    character.hitPointsCurrent,
    character.hitPointsMax,
    character.hitPointsTemp,
    onHpChange,
  ]);

  const startEditTemp = useCallback(() => {
    if (!onHpChange) return;
    setHpTempDraft(String(character.hitPointsTemp));
    setEditingTemp(true);
    setTimeout(() => hpTempInputRef.current?.select(), 0);
  }, [onHpChange, character.hitPointsTemp]);

  const commitEditTemp = useCallback(() => {
    const parsed = parseInt(hpTempDraft, 10);
    const newTemp = isNaN(parsed) ? 0 : Math.max(0, parsed);
    onHpChange?.(character.hitPointsCurrent, newTemp);
    setEditingTemp(false);
  }, [hpTempDraft, character.hitPointsCurrent, character.hitPointsTemp, onHpChange]);

  const handleInitiativeClick = () => {
    const initBonus = character.initiativeBonus ?? 0;
    const notation = initBonus >= 0 ? `1d20+${initBonus}` : `1d20${initBonus}`;
    // Signal initiative roll — server will roll authoritatively via onRollDice
    onRollDice?.(notation, 'Initiative');
    // Notify MapPage that the next dice:roll_ack should update the initiative panel
    onRollInitiative?.();
  };

  return (
    <div
      className="rounded-md space-y-1.5"
      style={{
        padding: '8px 10px',
        background: 'rgba(10,14,24,0.5)',
        border: '1px solid rgba(30,40,64,0.7)',
      }}
    >
      {/* HP row */}
      <div className="flex items-center gap-2">
        <span
          className="w-5 shrink-0"
          style={{
            fontSize: 8,
            letterSpacing: '0.1em',
            textTransform: 'uppercase',
            color: 'var(--color-text-muted)',
            fontFamily: 'var(--font-ui)',
          }}
        >
          HP
        </span>
        <div className="flex-1">
          <div
            className="mb-1 flex justify-between items-center"
            style={{ fontSize: 10, fontFamily: 'var(--font-ui)' }}
          >
            {/* Current / Max HP — click current to edit */}
            <span className="flex items-center gap-0.5">
              {editingHp ? (
                <input
                  ref={hpCurrentInputRef}
                  type="number"
                  value={hpCurrentDraft}
                  onChange={(e) => setHpCurrentDraft(e.target.value)}
                  onBlur={commitEditHp}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitEditHp();
                    if (e.key === 'Escape') setEditingHp(false);
                  }}
                  className="w-10 rounded px-0.5 text-center font-bold outline-none"
                  style={{
                    fontSize: 10,
                    background: 'rgba(10,14,24,0.9)',
                    border: '1px solid rgba(40,168,70,0.6)',
                    color: 'var(--color-text)',
                  }}
                />
              ) : (
                <span
                  className={onHpChange ? 'cursor-pointer hover:underline' : ''}
                  style={{ fontWeight: 700, color: 'var(--color-text)' }}
                  title={onHpChange ? 'Click to edit HP' : undefined}
                  onClick={onHpChange ? startEditHp : undefined}
                >
                  {character.hitPointsCurrent}
                </span>
              )}
              <span style={{ color: 'var(--color-text-muted)' }}>/{character.hitPointsMax}</span>
            </span>

            {/* Temp HP — click to edit, always show edit affordance when editable */}
            {editingTemp ? (
              <span className="flex items-center gap-0.5">
                <span style={{ color: '#60a5fa', fontSize: 10 }}>+</span>
                <input
                  ref={hpTempInputRef}
                  type="number"
                  value={hpTempDraft}
                  onChange={(e) => setHpTempDraft(e.target.value)}
                  onBlur={commitEditTemp}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitEditTemp();
                    if (e.key === 'Escape') setEditingTemp(false);
                  }}
                  className="w-10 rounded px-0.5 text-center font-semibold outline-none"
                  style={{
                    fontSize: 10,
                    background: 'rgba(10,14,24,0.9)',
                    border: '1px solid rgba(96,165,250,0.6)',
                    color: '#60a5fa',
                  }}
                />
                <span style={{ color: '#60a5fa', fontSize: 10 }}>THP</span>
              </span>
            ) : character.hitPointsTemp > 0 ? (
              <span
                className={onHpChange ? 'cursor-pointer hover:underline' : ''}
                style={{ color: '#60a5fa', fontWeight: 600 }}
                title={onHpChange ? 'Click to edit temp HP' : undefined}
                onClick={onHpChange ? startEditTemp : undefined}
              >
                +{character.hitPointsTemp} THP
              </span>
            ) : onHpChange ? (
              <button
                type="button"
                onClick={startEditTemp}
                className="rounded px-1 transition-opacity opacity-40 hover:opacity-100"
                style={{
                  fontSize: 9,
                  border: '1px dashed rgba(96,165,250,0.4)',
                  color: '#60a5fa',
                  background: 'transparent',
                  fontFamily: 'var(--font-ui)',
                }}
                title="Add temp HP"
              >
                +THP
              </button>
            ) : null}
          </div>
          <div className="gameplay-hud-hp-track">
            <div
              className={`gameplay-hud-hp-fill ${hpBarColor(pct)}`}
              style={{ width: `${pct}%` }}
            />
          </div>
          {character.hitPointsTemp > 0 && (
            <div className="mt-0.5 gameplay-hud-hp-track" style={{ height: 3 }}>
              <div
                className="gameplay-hud-hp-fill"
                style={{
                  width: `${Math.min(100, (character.hitPointsTemp / character.hitPointsMax) * 100)}%`,
                  background: 'linear-gradient(90deg,#3b82f6,#60a5fa)',
                  boxShadow: '0 0 6px rgba(96,165,250,0.4)',
                }}
              />
            </div>
          )}
        </div>
      </div>

      {/* Stat boxes row: AC · Speed · Initiative · PB */}
      <div className="flex gap-1.5">
        {/* AC */}
        <div className="gameplay-hud-stat-box flex-col" style={{ gap: 1, flex: 1 }}>
          <svg
            viewBox="0 0 16 18"
            fill="none"
            className="h-3 w-3"
            style={{ color: 'rgba(201,168,76,0.65)' }}
          >
            <path
              d="M8 1L1 4V9C1 13.4 4.1 16.7 8 18C11.9 16.7 15 13.4 15 9V4L8 1Z"
              fill="currentColor"
              opacity="0.15"
              stroke="currentColor"
              strokeWidth="1.2"
            />
          </svg>
          <span className="gameplay-hud-stat-value">{character.armorClass}</span>
          <span className="gameplay-hud-stat-label">AC</span>
        </div>

        {/* Speed */}
        <div className="gameplay-hud-stat-box flex-col" style={{ gap: 1, flex: 1 }}>
          <svg
            viewBox="0 0 16 16"
            fill="none"
            className="h-3 w-3"
            style={{ color: 'rgba(124,92,191,0.65)' }}
          >
            <path
              d="M2 8C2 4.7 4.7 2 8 2C11.3 2 14 4.7 14 8"
              stroke="currentColor"
              strokeWidth="1.3"
              strokeLinecap="round"
            />
            <path d="M8 8L11 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            <circle cx="8" cy="8" r="1" fill="currentColor" />
          </svg>
          <span className="gameplay-hud-stat-value">{walkSpeed}ft</span>
          <span className="gameplay-hud-stat-label">Spd</span>
        </div>

        {/* Initiative — clickable */}
        <button
          type="button"
          onClick={onRollInitiative || onRollDice ? handleInitiativeClick : undefined}
          title={onRollInitiative || onRollDice ? 'Click to roll initiative' : undefined}
          className={`gameplay-hud-stat-box flex-col ${onRollInitiative || onRollDice ? 'gameplay-hud-stat-box--clickable' : ''}`}
          style={{ gap: 1, flex: 1 }}
        >
          <svg
            viewBox="0 0 16 16"
            fill="none"
            className="h-3 w-3"
            style={{ color: 'rgba(201,168,76,0.65)' }}
          >
            <polygon
              points="8,1 10,6 15,6 11,10 13,15 8,12 3,15 5,10 1,6 6,6"
              fill="currentColor"
              opacity="0.15"
              stroke="currentColor"
              strokeWidth="1.1"
            />
          </svg>
          <span className="gameplay-hud-stat-value">
            {formatModifier(character.initiativeBonus ?? 0)}
          </span>
          <span className="gameplay-hud-stat-label">Init</span>
        </button>

        {/* Proficiency Bonus */}
        <div className="gameplay-hud-stat-box flex-col" style={{ gap: 1, flex: 1 }}>
          <span
            style={{
              fontSize: 8,
              fontWeight: 700,
              fontFamily: 'var(--font-display)',
              color: 'rgba(124,92,191,0.65)',
              letterSpacing: '0.06em',
            }}
          >
            PB
          </span>
          <span className="gameplay-hud-stat-value">
            {formatModifier(character.proficiencyBonus ?? 2)}
          </span>
          <span className="gameplay-hud-stat-label">Prof</span>
        </div>
      </div>
    </div>
  );
}

/** 6 compact ability mod badges. */
function AbilityModBadges({
  abilityScores,
  onRollDice,
}: {
  abilityScores: CharacterAbilityScores;
  onRollDice?: (notation: string, label: string) => void;
}) {
  return (
    <div className="flex gap-1">
      {ABILITY_NAMES.map((ability) => {
        const score = abilityScores[ability];
        const mod = abilityModifier(score);
        const abbr = ABILITY_ABBREVIATIONS[ability];
        const label = ability.charAt(0).toUpperCase() + ability.slice(1);
        const notation = mod >= 0 ? `1d20+${mod}` : `1d20${mod}`;
        return (
          <button
            key={ability}
            type="button"
            onClick={onRollDice ? () => onRollDice(notation, `${label} check`) : undefined}
            title={
              onRollDice ? `${label}: ${score} — click to roll ${notation}` : `${label}: ${score}`
            }
            className={`gameplay-hud-ability-badge ${onRollDice ? '' : 'cursor-default'}`}
          >
            <span
              className="text-xs font-bold leading-none"
              style={{ color: mod >= 0 ? '#4ade80' : '#f87171', fontFamily: 'var(--font-display)' }}
            >
              {formatModifier(mod)}
            </span>
            <span
              style={{
                fontSize: 7,
                letterSpacing: '0.1em',
                textTransform: 'uppercase',
                color: 'var(--color-text-muted)',
                fontFamily: 'var(--font-ui)',
              }}
            >
              {abbr}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Collapsible skills list with click-to-roll for each skill. */
function SkillsList({
  abilityScores,
  skills,
  proficiencyBonus,
  onRollDice,
}: {
  abilityScores: CharacterAbilityScores;
  skills: CharacterSkill[];
  proficiencyBonus: number;
  onRollDice?: (notation: string, label: string) => void;
}) {
  const [open, setOpen] = useState(false);

  // Build a proficiency lookup by skillName
  const profMap = new Map(skills.map((s) => [s.skillName, s]));

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="mb-1 flex w-full items-center justify-between transition-colors"
      >
        <span
          style={{
            fontSize: 8,
            fontWeight: 600,
            letterSpacing: '0.14em',
            textTransform: 'uppercase',
            color: 'var(--color-text-muted)',
            fontFamily: 'var(--font-ui)',
          }}
        >
          Skills
        </span>
        <span
          style={{
            fontSize: 8,
            color: 'var(--color-text-muted)',
            opacity: 0.6,
            fontFamily: 'var(--font-ui)',
          }}
        >
          {open ? '▲ hide' : '▼ show'}
        </span>
      </button>
      {open && (
        <div className="max-h-[180px] space-y-px overflow-y-auto">
          {SKILL_NAMES.map((skillName) => {
            const entry = profMap.get(skillName);
            const proficient = entry?.proficient ?? false;
            const expertise = entry?.expertise ?? false;
            const ability = SKILL_ABILITY[skillName];
            const score = abilityScores[ability];
            const bonus = skillBonus(
              skillName,
              abilityScores,
              proficient,
              expertise,
              proficiencyBonus,
            );
            const notation = bonus >= 0 ? `1d20+${bonus}` : `1d20${bonus}`;
            return (
              <button
                key={skillName}
                type="button"
                onClick={onRollDice ? () => onRollDice(notation, `${skillName} check`) : undefined}
                title={onRollDice ? `Click to roll ${skillName} (${notation})` : undefined}
                className={`flex w-full items-center justify-between rounded px-1.5 py-0.5 transition-colors ${onRollDice ? 'cursor-pointer hover:bg-[rgba(30,40,64,0.5)]' : 'cursor-default'}`}
              >
                <div className="flex items-center gap-1.5">
                  <span
                    className="inline-block h-1.5 w-1.5 flex-shrink-0 rounded-full"
                    style={{
                      background: expertise
                        ? '#fcd34d'
                        : proficient
                          ? 'var(--color-primary)'
                          : 'transparent',
                      border: expertise || proficient ? 'none' : '1px solid rgba(30,40,64,0.8)',
                      boxShadow: expertise
                        ? '0 0 4px rgba(252,211,77,0.5)'
                        : proficient
                          ? '0 0 4px rgba(124,92,191,0.4)'
                          : 'none',
                    }}
                    title={expertise ? 'Expertise' : proficient ? 'Proficient' : 'Not proficient'}
                  />
                  <span
                    style={{
                      fontSize: 10,
                      color: 'var(--color-text)',
                      fontFamily: 'var(--font-ui)',
                    }}
                  >
                    {skillName}
                  </span>
                </div>
                <span
                  className="font-bold tabular-nums"
                  style={{
                    fontSize: 10,
                    fontFamily: 'var(--font-display)',
                    color: bonus >= 0 ? '#4ade80' : '#f87171',
                  }}
                >
                  {formatModifier(bonus)}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── Attack roll helpers ────────────────────────────────────────────────────

/** Numeric ability score keys on CharacterAbilityScores (excludes boolean save flags). */
type AbilityScoreKey =
  | 'strength'
  | 'dexterity'
  | 'constitution'
  | 'intelligence'
  | 'wisdom'
  | 'charisma';

/** Map from short ability abbreviation (stored on attacks) to full ability score key. */
const ABILITY_KEY_MAP: Record<string, AbilityScoreKey> = {
  str: 'strength',
  dex: 'dexterity',
  con: 'constitution',
  int: 'intelligence',
  wis: 'wisdom',
  cha: 'charisma',
  // Full names (fallback)
  strength: 'strength',
  dexterity: 'dexterity',
  constitution: 'constitution',
  intelligence: 'intelligence',
  wisdom: 'wisdom',
  charisma: 'charisma',
};

/**
 * Build the to-hit notation for an attack.
 * to-hit = 1d20 + abilityMod + (proficient ? profBonus : 0) + magicBonus
 */
function attackToHitNotation(
  atk: CharacterAttack,
  abilityScores: CharacterAbilityScores,
  profBonus: number,
): string {
  const abilityKey = ABILITY_KEY_MAP[atk.ability ?? 'str'] ?? 'strength';
  const score: number = abilityScores[abilityKey] ?? 10;
  const mod = abilityModifier(score);
  const profAdd = atk.proficient ? profBonus : 0;
  const total = mod + profAdd + (atk.magicBonus ?? 0);
  return total >= 0 ? `1d20+${total}` : `1d20${total}`;
}

/**
 * Build the damage notation for an attack.
 * damage = damageDice + damageAbility modifier (if not "none")
 */
function attackDamageNotation(
  atk: CharacterAttack,
  abilityScores: CharacterAbilityScores,
): string | null {
  if (!atk.damageDice) return null;
  const dmgAbilityRaw = atk.damageAbility ?? 'none';
  let mod = atk.magicBonus ?? 0;
  if (dmgAbilityRaw !== 'none') {
    const abilityKey = ABILITY_KEY_MAP[dmgAbilityRaw] ?? 'strength';
    const score: number = abilityScores[abilityKey] ?? 10;
    mod += abilityModifier(score);
  }
  if (mod === 0) return atk.damageDice;
  return mod > 0 ? `${atk.damageDice}+${mod}` : `${atk.damageDice}${mod}`;
}

/** Quick attack list with clickable attack-roll and damage-roll buttons. */
function AttacksList({
  attacks,
  abilityScores,
  proficiencyBonus: profBonus,
  onRollDice,
}: {
  attacks: CharacterAttack[];
  abilityScores?: CharacterAbilityScores;
  proficiencyBonus?: number;
  onRollDice?: (notation: string, label: string) => void;
}) {
  if (attacks.length === 0) return null;

  return (
    <div>
      <div
        className="mb-1"
        style={{
          fontSize: 8,
          fontWeight: 600,
          letterSpacing: '0.14em',
          textTransform: 'uppercase',
          color: 'var(--color-text-muted)',
          fontFamily: 'var(--font-ui)',
        }}
      >
        Attacks
      </div>
      <div className="space-y-px">
        {attacks.slice(0, 8).map((atk) => {
          const canRoll = !!(onRollDice && abilityScores);
          const toHitNotation = canRoll
            ? attackToHitNotation(atk, abilityScores!, profBonus ?? 2)
            : null;
          const dmgNotation = canRoll ? attackDamageNotation(atk, abilityScores!) : null;

          return (
            <div
              key={atk.id}
              className="rounded px-1.5 py-0.5 transition-colors hover:bg-[rgba(30,40,64,0.5)]"
              title={
                [atk.attackType, atk.reachRange, atk.damageType, atk.notes]
                  .filter(Boolean)
                  .join(' · ') || undefined
              }
            >
              {/* Attack name row */}
              <div className="flex items-center justify-between gap-1">
                <span
                  style={{
                    fontSize: 10,
                    fontWeight: 500,
                    color: 'var(--color-text)',
                    fontFamily: 'var(--font-ui)',
                    flexShrink: 1,
                    minWidth: 0,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {atk.name}
                </span>
                {atk.damageType && (
                  <span
                    style={{
                      fontSize: 8,
                      color: 'var(--color-text-muted)',
                      opacity: 0.6,
                      flexShrink: 0,
                    }}
                  >
                    {atk.damageType}
                  </span>
                )}
              </div>

              {/* Roll buttons row */}
              <div className="mt-0.5 flex items-center gap-1">
                {/* Attack roll button (to-hit) */}
                {toHitNotation && (
                  <button
                    type="button"
                    onClick={() => onRollDice!(toHitNotation, `${atk.name} attack`)}
                    className="flex items-center gap-0.5 rounded px-1.5 py-0.5 transition-all active:scale-95"
                    style={{
                      fontSize: 9,
                      fontWeight: 700,
                      fontFamily: 'var(--font-display)',
                      background: 'rgba(124,92,191,0.12)',
                      border: '1px solid rgba(124,92,191,0.35)',
                      color: '#c4b5fd',
                      cursor: 'pointer',
                    }}
                    title={`Roll attack: ${toHitNotation}`}
                    onMouseEnter={(e) => {
                      (e.currentTarget as HTMLElement).style.background = 'rgba(124,92,191,0.25)';
                      (e.currentTarget as HTMLElement).style.borderColor = 'rgba(124,92,191,0.6)';
                    }}
                    onMouseLeave={(e) => {
                      (e.currentTarget as HTMLElement).style.background = 'rgba(124,92,191,0.12)';
                      (e.currentTarget as HTMLElement).style.borderColor = 'rgba(124,92,191,0.35)';
                    }}
                  >
                    🎯 {toHitNotation.replace('1d20', 'd20')}
                  </button>
                )}

                {/* Damage roll button */}
                {dmgNotation && (
                  <button
                    type="button"
                    onClick={() => onRollDice!(dmgNotation, `${atk.name} damage`)}
                    className="flex items-center gap-0.5 rounded px-1.5 py-0.5 transition-all active:scale-95"
                    style={{
                      fontSize: 9,
                      fontWeight: 700,
                      fontFamily: 'var(--font-display)',
                      background: 'rgba(220,80,80,0.12)',
                      border: '1px solid rgba(220,80,80,0.35)',
                      color: '#fca5a5',
                      cursor: 'pointer',
                    }}
                    title={`Roll damage: ${dmgNotation}`}
                    onMouseEnter={(e) => {
                      (e.currentTarget as HTMLElement).style.background = 'rgba(220,80,80,0.25)';
                      (e.currentTarget as HTMLElement).style.borderColor = 'rgba(220,80,80,0.6)';
                    }}
                    onMouseLeave={(e) => {
                      (e.currentTarget as HTMLElement).style.background = 'rgba(220,80,80,0.12)';
                      (e.currentTarget as HTMLElement).style.borderColor = 'rgba(220,80,80,0.35)';
                    }}
                  >
                    ⚔ {dmgNotation}
                  </button>
                )}

                {/* Fallback: show static dice when no roll handler */}
                {!canRoll && atk.damageDice && (
                  <span
                    style={{
                      fontSize: 9,
                      color: '#fcd34d',
                      fontFamily: 'var(--font-display)',
                      fontWeight: 600,
                    }}
                  >
                    {atk.damageDice}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Interactive pip helpers ───────────────────────────────────────────────────

/**
 * A single clickable spell-slot pip.
 * Left-click on a filled pip expends it; left-click on an empty pip + Shift
 * (or right-click) restores it.
 */
function SpellSlotPip({
  filled,
  slotLevel,
  remaining,
  total,
  disabled,
  onExpend,
  onRestore,
}: {
  filled: boolean;
  slotLevel: number;
  remaining: number;
  total: number;
  disabled?: boolean;
  onExpend: () => void;
  onRestore: () => void;
}) {
  const handleClick = (e: React.MouseEvent) => {
    if (disabled) return;
    if (filled) {
      onExpend();
    } else if (e.shiftKey) {
      onRestore();
    }
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    if (disabled || filled) return;
    onRestore();
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      onContextMenu={handleContextMenu}
      disabled={disabled}
      title={
        filled
          ? `Level ${slotLevel} slot (${remaining}/${total}) — click to expend`
          : `Level ${slotLevel} slot (${remaining}/${total}) — Shift+click or right-click to restore`
      }
      className={`gameplay-hud-pip ${filled ? 'gameplay-hud-pip--filled' : ''} ${disabled ? 'cursor-not-allowed opacity-50' : ''}`}
    />
  );
}

/**
 * A single clickable resource pip.
 * Left-click on a filled pip expends it; Shift+click or right-click on an empty pip restores it.
 */
function ResourcePip({
  filled,
  resourceName,
  current,
  max,
  disabled,
  onExpend,
  onRestore,
}: {
  filled: boolean;
  resourceName: string;
  current: number;
  max: number;
  disabled?: boolean;
  onExpend: () => void;
  onRestore: () => void;
}) {
  const handleClick = (e: React.MouseEvent) => {
    if (disabled) return;
    if (filled) {
      onExpend();
    } else if (e.shiftKey) {
      onRestore();
    }
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    if (disabled || filled) return;
    onRestore();
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      onContextMenu={handleContextMenu}
      disabled={disabled}
      title={
        filled
          ? `${resourceName} (${current}/${max}) — click to expend`
          : `${resourceName} (${current}/${max}) — Shift+click or right-click to restore`
      }
      className={`gameplay-hud-resource-pip ${filled ? 'gameplay-hud-resource-pip--filled' : ''} ${disabled ? 'cursor-not-allowed opacity-50' : ''}`}
    />
  );
}

/** Interactive spell slot pips grouped by level. */
function SpellSlotsDisplay({
  spellSlots,
  onSpellSlotChange,
  disabled,
}: {
  spellSlots: CharacterSpellSlot[];
  onSpellSlotChange?: (slotLevel: number, newUsed: number) => void;
  disabled?: boolean;
}) {
  // Only show levels with at least 1 total slot
  const activeSlots = spellSlots.filter((s) => s.total > 0);
  if (activeSlots.length === 0) return null;

  const isInteractive = !!onSpellSlotChange;

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <span
          style={{
            fontSize: 8,
            fontWeight: 600,
            letterSpacing: '0.14em',
            textTransform: 'uppercase',
            color: 'var(--color-text-muted)',
            fontFamily: 'var(--font-ui)',
          }}
        >
          Spell Slots
        </span>
        {isInteractive && (
          <span
            style={{
              fontSize: 8,
              color: 'var(--color-text-muted)',
              opacity: 0.5,
              fontFamily: 'var(--font-ui)',
            }}
          >
            click=expend · ⇧click=restore
          </span>
        )}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {activeSlots.map((slot) => {
          const remaining = slot.total - slot.used;
          return (
            <div key={slot.slotLevel} className="flex items-center gap-0.5">
              <span
                style={{
                  fontSize: 8,
                  color: 'var(--color-text-muted)',
                  fontFamily: 'var(--font-display)',
                  fontWeight: 600,
                }}
              >
                {slot.slotLevel}
              </span>
              {Array.from({ length: slot.total }).map((_, i) => {
                const filled = i < remaining;
                if (isInteractive) {
                  return (
                    <SpellSlotPip
                      key={i}
                      filled={filled}
                      slotLevel={slot.slotLevel}
                      remaining={remaining}
                      total={slot.total}
                      disabled={disabled}
                      onExpend={() => onSpellSlotChange!(slot.slotLevel, slot.used + 1)}
                      onRestore={() =>
                        onSpellSlotChange!(slot.slotLevel, Math.max(0, slot.used - 1))
                      }
                    />
                  );
                }
                return (
                  <span
                    key={i}
                    className="gameplay-hud-pip"
                    style={
                      filled
                        ? {
                            background: 'rgba(124,92,191,0.7)',
                            borderColor: 'rgba(124,92,191,0.9)',
                            boxShadow: '0 0 6px rgba(124,92,191,0.4)',
                          }
                        : {}
                    }
                    title={`Level ${slot.slotLevel}: ${remaining}/${slot.total}`}
                  />
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Prepared Spells List ──────────────────────────────────────────────────────

// ── Spell damage roll helper ───────────────────────────────────────────────

/**
 * Build a damage notation string for a spell, optionally adding a spellcasting
 * ability modifier for attack spells.
 *
 * Returns null when the SRD spell has no damage field.
 */
function spellDamageNotation(
  srd: SrdSpell,
  abilityScores?: CharacterAbilityScores,
  spellcastingAbility?: string,
): string | null {
  if (!srd.damage) return null;
  // Damage field may already contain modifier (e.g. "2d6+3") or be bare dice.
  // Only add spellcasting mod for spells with an attack roll (ranged/melee spell attack).
  if (srd.attackType && spellcastingAbility && abilityScores) {
    const abilityKey = ABILITY_KEY_MAP[spellcastingAbility] ?? undefined;
    if (abilityKey) {
      const score: number = abilityScores[abilityKey] ?? 10;
      const mod = abilityModifier(score);
      if (mod !== 0) {
        return mod > 0 ? `${srd.damage}+${mod}` : `${srd.damage}${mod}`;
      }
    }
  }
  return srd.damage;
}

/**
 * Compact list of prepared / known spells grouped by level.
 * When `onCastSpell` is provided, each spell row shows a ▶ Cast button.
 * When `onRollDice` is provided, damage spells show a ⚔ Dmg roll button.
 * Cantrips cast immediately (slotLevel=0). Leveled spells show a slot-level
 * picker inline (from slotLevel=spellLevel up to the highest slot with
 * remaining uses).
 */
function PreparedSpellsList({
  spells,
  srdSpellMap,
  spellSlots,
  onCastSpell,
  disabled,
  onRollDice,
  abilityScores,
  spellcastingAbility,
}: {
  spells: CharacterSpell[];
  srdSpellMap: Record<string, SrdSpell>;
  spellSlots?: CharacterSpellSlot[];
  onCastSpell?: (spellId: string, slotLevel: number) => void;
  disabled?: boolean;
  onRollDice?: (notation: string, label: string) => void;
  abilityScores?: CharacterAbilityScores;
  spellcastingAbility?: string;
}) {
  // Track which spell's slot picker is open (spellId or null)
  const [slotPickerSpellId, setSlotPickerSpellId] = useState<string | null>(null);

  // Filter to actionable spells only: prepared, known, or always-prepared
  const active = spells.filter((s) => s.prepared || s.known || s.alwaysPrepared);
  if (active.length === 0) return null;

  // Group by spell level (fallback 0 = cantrip when not resolvable)
  const byLevel: Record<number, CharacterSpell[]> = {};
  for (const spell of active) {
    const srd = srdSpellMap[spell.spellId];
    const lvl = srd?.level ?? 0;
    if (!byLevel[lvl]) byLevel[lvl] = [];
    byLevel[lvl].push(spell);
  }

  const levels = Object.keys(byLevel)
    .map(Number)
    .sort((a, b) => a - b);

  // Available slot levels (have remaining uses) — used for slot picker
  const availableSlotLevels = (spellSlots ?? []).filter((s) => s.total > 0 && s.used < s.total);

  const handleCastClick = (spell: CharacterSpell, spellLevel: number) => {
    if (!onCastSpell) return;
    if (spellLevel === 0) {
      // Cantrip — cast immediately, no slot consumed
      onCastSpell(spell.spellId, 0);
    } else {
      // Leveled spell — show slot picker if multiple options, or cast directly
      const slots = availableSlotLevels.filter((s) => s.slotLevel >= spellLevel);
      if (slots.length === 0) {
        // No slots available — cast anyway (server will return an error)
        onCastSpell(spell.spellId, spellLevel);
      } else if (slots.length === 1 && slots[0]) {
        // Only one valid slot level — cast directly without picker
        onCastSpell(spell.spellId, slots[0].slotLevel);
        setSlotPickerSpellId(null);
      } else {
        // Multiple valid levels — show inline slot picker
        setSlotPickerSpellId((prev) => (prev === spell.spellId ? null : spell.spellId));
      }
    }
  };

  return (
    <div>
      <div
        className="mb-1"
        style={{
          fontSize: 8,
          fontWeight: 600,
          letterSpacing: '0.14em',
          textTransform: 'uppercase',
          color: 'var(--color-text-muted)',
          fontFamily: 'var(--font-ui)',
        }}
      >
        Spells
      </div>
      <div className="max-h-[160px] space-y-1 overflow-y-auto">
        {levels.map((lvl) => (
          <div key={lvl}>
            <div
              className="mb-0.5"
              style={{
                fontSize: 8,
                letterSpacing: '0.12em',
                textTransform: 'uppercase',
                color: 'var(--color-text-muted)',
                opacity: 0.6,
                fontFamily: 'var(--font-display)',
              }}
            >
              {lvl === 0 ? 'Cantrips' : `Level ${lvl}`}
            </div>
            {(byLevel[lvl] ?? []).map((spell) => {
              const srd = srdSpellMap[spell.spellId];
              const name = srd?.name ?? spell.spellId;
              const school = schoolAbbr(srd?.school);
              const tooltipParts = [
                srd?.school,
                srd?.castingTime,
                srd?.range,
                srd?.duration,
              ].filter(Boolean);
              const isPickerOpen = slotPickerSpellId === spell.spellId;
              // Compute spell damage notation (for attack/damage spells)
              const dmgNotation = srd
                ? spellDamageNotation(srd, abilityScores, spellcastingAbility)
                : null;
              return (
                <div key={spell.id}>
                  <div
                    className="flex items-center justify-between rounded px-1.5 py-0.5 transition-colors hover:bg-[rgba(30,40,64,0.5)]"
                    title={tooltipParts.join(' · ') || undefined}
                  >
                    <span
                      style={{
                        fontSize: 10,
                        fontWeight: 500,
                        color: 'var(--color-text)',
                        fontFamily: 'var(--font-ui)',
                        minWidth: 0,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        flex: 1,
                      }}
                    >
                      {name}
                    </span>
                    <div className="ml-1 flex shrink-0 items-center gap-0.5">
                      {school && (
                        <span
                          style={{ fontSize: 8, color: 'var(--color-text-muted)', opacity: 0.7 }}
                        >
                          {school}
                        </span>
                      )}
                      {srd?.concentration && (
                        <span
                          className="inline-block rounded px-0.5"
                          style={{
                            fontSize: 8,
                            fontWeight: 700,
                            background: 'rgba(59,130,246,0.15)',
                            color: '#93c5fd',
                            border: '1px solid rgba(59,130,246,0.25)',
                          }}
                          title="Concentration"
                        >
                          C
                        </span>
                      )}
                      {srd?.ritual && (
                        <span
                          className="inline-block rounded px-0.5"
                          style={{
                            fontSize: 8,
                            fontWeight: 700,
                            background: 'rgba(124,92,191,0.15)',
                            color: '#c4b5fd',
                            border: '1px solid rgba(124,92,191,0.25)',
                          }}
                          title="Ritual"
                        >
                          R
                        </span>
                      )}
                      {spell.alwaysPrepared && (
                        <span
                          className="inline-block rounded px-0.5"
                          style={{
                            fontSize: 8,
                            fontWeight: 700,
                            background: 'rgba(201,168,76,0.15)',
                            color: '#fcd34d',
                            border: '1px solid rgba(201,168,76,0.25)',
                          }}
                          title="Always prepared"
                        >
                          ★
                        </span>
                      )}
                      {/* Damage roll button — shown for spells that deal damage */}
                      {dmgNotation && onRollDice && (
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={(e) => {
                            e.stopPropagation();
                            onRollDice(dmgNotation, `${name} damage`);
                          }}
                          className={`ml-0.5 rounded px-1 py-px transition-all active:scale-95 ${disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}
                          style={{
                            fontSize: 8,
                            fontWeight: 700,
                            fontFamily: 'var(--font-display)',
                            background: 'rgba(220,80,80,0.12)',
                            border: '1px solid rgba(220,80,80,0.35)',
                            color: '#fca5a5',
                          }}
                          title={`Roll spell damage: ${dmgNotation}`}
                          onMouseEnter={(e) => {
                            (e.currentTarget as HTMLElement).style.background =
                              'rgba(220,80,80,0.25)';
                            (e.currentTarget as HTMLElement).style.borderColor =
                              'rgba(220,80,80,0.6)';
                          }}
                          onMouseLeave={(e) => {
                            (e.currentTarget as HTMLElement).style.background =
                              'rgba(220,80,80,0.12)';
                            (e.currentTarget as HTMLElement).style.borderColor =
                              'rgba(220,80,80,0.35)';
                          }}
                        >
                          ⚔ {dmgNotation}
                        </button>
                      )}
                      {onCastSpell && (
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => handleCastClick(spell, lvl)}
                          className={`ml-0.5 rounded px-1 py-px transition-all ${disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}
                          style={{
                            fontSize: 8,
                            fontWeight: 700,
                            border: isPickerOpen
                              ? '1px solid rgba(124,92,191,0.7)'
                              : '1px solid rgba(30,40,64,0.7)',
                            background: isPickerOpen ? 'rgba(124,92,191,0.15)' : 'transparent',
                            color: isPickerOpen
                              ? 'var(--color-primary)'
                              : 'var(--color-text-muted)',
                          }}
                          title={lvl === 0 ? 'Cast cantrip' : 'Cast — choose slot level'}
                        >
                          {lvl === 0 ? 'Cast' : isPickerOpen ? '▾' : '▶'}
                        </button>
                      )}
                    </div>
                  </div>

                  {isPickerOpen && onCastSpell && lvl > 0 && (
                    <div
                      className="mb-1 ml-3 flex flex-wrap gap-1 rounded p-1"
                      style={{
                        border: '1px solid rgba(30,40,64,0.7)',
                        background: 'rgba(10,14,24,0.7)',
                      }}
                    >
                      <span
                        className="w-full"
                        style={{ fontSize: 8, color: 'var(--color-text-muted)' }}
                      >
                        Cast at level:
                      </span>
                      {availableSlotLevels
                        .filter((s) => s.slotLevel >= lvl)
                        .map((s) => (
                          <button
                            key={s.slotLevel}
                            type="button"
                            disabled={disabled}
                            onClick={() => {
                              onCastSpell(spell.spellId, s.slotLevel);
                              setSlotPickerSpellId(null);
                            }}
                            className="rounded px-1.5 py-0.5 transition-all active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
                            style={{
                              fontSize: 9,
                              fontWeight: 700,
                              fontFamily: 'var(--font-display)',
                              border: '1px solid rgba(124,92,191,0.4)',
                              background: 'rgba(124,92,191,0.1)',
                              color: 'var(--color-primary)',
                            }}
                          >
                            Lv {s.slotLevel}
                          </button>
                        ))}
                      {availableSlotLevels.filter((s) => s.slotLevel >= lvl).length === 0 && (
                        <span style={{ fontSize: 8, color: '#f87171' }}>No slots available</span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Equipped Items List ───────────────────────────────────────────────────────

/**
 * Compact strip of equipped items.
 * Shows display name (customName > itemId fallback), quantity when > 1,
 * and attuned badge.
 * Read-only — no equip/unequip actions.
 */
function EquippedItemsList({ items }: { items: CharacterItem[] }) {
  const equipped = items.filter((i) => i.equipped);
  if (equipped.length === 0) return null;

  return (
    <div>
      <div
        className="mb-1"
        style={{
          fontSize: 8,
          fontWeight: 600,
          letterSpacing: '0.14em',
          textTransform: 'uppercase',
          color: 'var(--color-text-muted)',
          fontFamily: 'var(--font-ui)',
        }}
      >
        Equipped
      </div>
      <div className="max-h-[80px] space-y-px overflow-y-auto">
        {equipped.map((item) => {
          const displayName = item.customName ?? item.itemId ?? 'Unknown item';
          return (
            <div
              key={item.id}
              className="flex items-center justify-between rounded px-1.5 py-0.5 transition-colors hover:bg-[rgba(30,40,64,0.5)]"
              title={item.notes ?? undefined}
            >
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 500,
                  color: 'var(--color-text)',
                  fontFamily: 'var(--font-ui)',
                }}
              >
                {displayName}
                {item.quantity > 1 && (
                  <span style={{ color: 'var(--color-text-muted)' }}> ×{item.quantity}</span>
                )}
              </span>
              {item.attuned && (
                <span
                  className="ml-1 shrink-0 inline-block rounded px-1"
                  style={{
                    fontSize: 8,
                    fontWeight: 700,
                    background: 'rgba(124,92,191,0.15)',
                    color: '#c4b5fd',
                    border: '1px solid rgba(124,92,191,0.25)',
                  }}
                  title="Attuned"
                >
                  Att
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Interactive class resource pips (Ki, Rage, Bardic Inspiration, etc.). */
function ResourceTracker({
  resources,
  onResourceChange,
  disabled,
}: {
  resources: CharacterResource[];
  onResourceChange?: (resourceId: string, newCurrent: number) => void;
  disabled?: boolean;
}) {
  if (resources.length === 0) return null;

  const isInteractive = !!onResourceChange;

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <span
          style={{
            fontSize: 8,
            fontWeight: 600,
            letterSpacing: '0.14em',
            textTransform: 'uppercase',
            color: 'var(--color-text-muted)',
            fontFamily: 'var(--font-ui)',
          }}
        >
          Resources
        </span>
        {isInteractive && (
          <span
            style={{
              fontSize: 8,
              color: 'var(--color-text-muted)',
              opacity: 0.5,
              fontFamily: 'var(--font-ui)',
            }}
          >
            click=expend · ⇧click=restore
          </span>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {resources.map((res) => (
          <div key={res.id} className="flex items-center gap-1.5">
            <span
              style={{
                fontSize: 10,
                color: 'var(--color-text-muted)',
                fontFamily: 'var(--font-ui)',
              }}
            >
              {res.name}
            </span>
            <div className="flex gap-0.5">
              {Array.from({ length: Math.min(res.max, 10) }).map((_, i) => {
                const filled = i < res.current;
                if (isInteractive) {
                  return (
                    <ResourcePip
                      key={i}
                      filled={filled}
                      resourceName={res.name}
                      current={res.current}
                      max={res.max}
                      disabled={disabled}
                      onExpend={() => onResourceChange!(res.id, Math.max(0, res.current - 1))}
                      onRestore={() =>
                        onResourceChange!(res.id, Math.min(res.max, res.current + 1))
                      }
                    />
                  );
                }
                return (
                  <span
                    key={i}
                    className="gameplay-hud-resource-pip"
                    style={
                      filled
                        ? {
                            background: 'rgba(201,168,76,0.65)',
                            borderColor: 'rgba(201,168,76,0.9)',
                            boxShadow: '0 0 6px rgba(201,168,76,0.3)',
                          }
                        : {}
                    }
                    title={`${res.name}: ${res.current}/${res.max}`}
                  />
                );
              })}
              {res.max > 10 && (
                <span
                  style={{
                    fontSize: 9,
                    color: 'var(--color-text-muted)',
                    fontFamily: 'var(--font-ui)',
                  }}
                >
                  {res.current}/{res.max}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Rest Actions ──────────────────────────────────────────────────────────────

/**
 * Short Rest / Long Rest buttons with confirmation.
 * Shown only when the callbacks are supplied (player's own character).
 */
function RestActions({
  onShortRest,
  onLongRest,
  disabled,
}: {
  onShortRest?: () => void;
  onLongRest?: () => void;
  disabled?: boolean;
}) {
  const [confirm, setConfirm] = useState<'short' | 'long' | null>(null);

  if (!onShortRest && !onLongRest) return null;

  const handleConfirm = () => {
    if (confirm === 'short') onShortRest?.();
    if (confirm === 'long') onLongRest?.();
    setConfirm(null);
  };

  return (
    <div>
      <div
        className="mb-1"
        style={{
          fontSize: 8,
          fontWeight: 600,
          letterSpacing: '0.14em',
          textTransform: 'uppercase',
          color: 'var(--color-text-muted)',
          fontFamily: 'var(--font-ui)',
        }}
      >
        Rest
      </div>

      {confirm ? (
        <div
          className="flex items-center gap-1.5 rounded p-1.5"
          style={{ border: '1px solid rgba(30,40,64,0.7)', background: 'rgba(10,14,24,0.6)' }}
        >
          <span
            className="flex-1"
            style={{
              fontSize: 9,
              color: 'var(--color-text-muted)',
              fontFamily: 'var(--font-body)',
              fontStyle: 'italic',
            }}
          >
            {confirm === 'short' ? '🌙 Take a short rest?' : '💤 Take a long rest?'}
          </span>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={disabled}
            className="rounded px-2 py-0.5 transition-all disabled:cursor-not-allowed disabled:opacity-50"
            style={{
              fontSize: 9,
              fontWeight: 700,
              background: 'rgba(124,92,191,0.8)',
              color: 'white',
              border: '1px solid rgba(124,92,191,0.6)',
            }}
          >
            Yes
          </button>
          <button
            type="button"
            onClick={() => setConfirm(null)}
            className="rounded px-2 py-0.5 transition-all"
            style={{
              fontSize: 9,
              border: '1px solid rgba(30,40,64,0.7)',
              color: 'var(--color-text-muted)',
              background: 'transparent',
            }}
          >
            No
          </button>
        </div>
      ) : (
        <div className="flex gap-1.5">
          {onShortRest && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => setConfirm('short')}
              className="flex-1 rounded px-2 py-1 transition-all disabled:cursor-not-allowed disabled:opacity-50"
              style={{
                fontSize: 9,
                fontWeight: 500,
                fontFamily: 'var(--font-ui)',
                border: '1px solid rgba(30,40,64,0.7)',
                color: 'var(--color-text-muted)',
                background: 'transparent',
              }}
              title="Short Rest — recover short-rest resources"
              onMouseEnter={(e) => {
                (e.currentTarget as HTMLElement).style.borderColor = 'rgba(124,92,191,0.4)';
                (e.currentTarget as HTMLElement).style.color = 'var(--color-text)';
              }}
              onMouseLeave={(e) => {
                (e.currentTarget as HTMLElement).style.borderColor = 'rgba(30,40,64,0.7)';
                (e.currentTarget as HTMLElement).style.color = 'var(--color-text-muted)';
              }}
            >
              🌙 Short Rest
            </button>
          )}
          {onLongRest && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => setConfirm('long')}
              className="flex-1 rounded px-2 py-1 transition-all disabled:cursor-not-allowed disabled:opacity-50"
              style={{
                fontSize: 9,
                fontWeight: 500,
                fontFamily: 'var(--font-ui)',
                border: '1px solid rgba(30,40,64,0.7)',
                color: 'var(--color-text-muted)',
                background: 'transparent',
              }}
              title="Long Rest — recover all HP, slots and resources"
              onMouseEnter={(e) => {
                (e.currentTarget as HTMLElement).style.borderColor = 'rgba(201,168,76,0.4)';
                (e.currentTarget as HTMLElement).style.color = 'var(--color-text)';
              }}
              onMouseLeave={(e) => {
                (e.currentTarget as HTMLElement).style.borderColor = 'rgba(30,40,64,0.7)';
                (e.currentTarget as HTMLElement).style.color = 'var(--color-text-muted)';
              }}
            >
              💤 Long Rest
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ── Currency sub-components ──────────────────────────────────────────────────

/** Currency denomination labels and emoji icons */
const CURRENCY_DENOM = [
  { key: 'copper', label: 'CP', title: 'Copper Pieces', color: 'text-orange-400' },
  { key: 'silver', label: 'SP', title: 'Silver Pieces', color: 'text-slate-300' },
  { key: 'electrum', label: 'EP', title: 'Electrum Pieces', color: 'text-cyan-300' },
  { key: 'gold', label: 'GP', title: 'Gold Pieces', color: 'text-yellow-400' },
  { key: 'platinum', label: 'PP', title: 'Platinum Pieces', color: 'text-violet-300' },
] as const;

type CurrencyKey = (typeof CURRENCY_DENOM)[number]['key'];

/** Read-only horizontal currency strip. */
function CurrencyDisplay({ currencies }: { currencies: CharacterCurrencies }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {CURRENCY_DENOM.map(({ key, label, title, color }) => (
        <div
          key={key}
          title={title}
          className="flex items-center gap-0.5 rounded px-1.5 py-0.5"
          style={{ border: '1px solid rgba(30,40,64,0.7)', background: 'rgba(10,14,24,0.5)' }}
        >
          <span style={{ fontSize: 10, fontWeight: 700, color, fontFamily: 'var(--font-display)' }}>
            {currencies[key as CurrencyKey] ?? 0}
          </span>
          <span
            style={{
              fontSize: 8,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: 'var(--color-text-muted)',
              fontFamily: 'var(--font-ui)',
            }}
          >
            {label}
          </span>
        </div>
      ))}
    </div>
  );
}

/** Editable currency row — one number input per denomination. */
function CurrencyEditor({
  currencies,
  onSave,
  disabled,
}: {
  currencies: CharacterCurrencies;
  onSave: (input: UpdateCurrenciesInput) => void;
  disabled?: boolean;
}) {
  const [draft, setDraft] = useState<Record<CurrencyKey, number>>({
    copper: currencies.copper ?? 0,
    silver: currencies.silver ?? 0,
    electrum: currencies.electrum ?? 0,
    gold: currencies.gold ?? 0,
    platinum: currencies.platinum ?? 0,
  });
  const [editing, setEditing] = useState(false);

  // Keep draft in sync if the prop changes (e.g. server refetch)
  const prevRef = useRef(currencies);
  if (prevRef.current !== currencies) {
    prevRef.current = currencies;
    if (!editing) {
      setDraft({
        copper: currencies.copper ?? 0,
        silver: currencies.silver ?? 0,
        electrum: currencies.electrum ?? 0,
        gold: currencies.gold ?? 0,
        platinum: currencies.platinum ?? 0,
      });
    }
  }

  const handleSave = () => {
    onSave(draft);
    setEditing(false);
  };

  const handleCancel = () => {
    setDraft({
      copper: currencies.copper ?? 0,
      silver: currencies.silver ?? 0,
      electrum: currencies.electrum ?? 0,
      gold: currencies.gold ?? 0,
      platinum: currencies.platinum ?? 0,
    });
    setEditing(false);
  };

  if (!editing) {
    return (
      <div className="flex items-center gap-2">
        <div className="flex flex-1 flex-wrap gap-1.5">
          {CURRENCY_DENOM.map(({ key, label, title, color }) => (
            <div
              key={key}
              title={title}
              className="flex items-center gap-0.5 rounded px-1.5 py-0.5"
              style={{ border: '1px solid rgba(30,40,64,0.7)', background: 'rgba(10,14,24,0.5)' }}
            >
              <span
                style={{ fontSize: 10, fontWeight: 700, color, fontFamily: 'var(--font-display)' }}
              >
                {currencies[key as CurrencyKey] ?? 0}
              </span>
              <span
                style={{
                  fontSize: 8,
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                  color: 'var(--color-text-muted)',
                  fontFamily: 'var(--font-ui)',
                }}
              >
                {label}
              </span>
            </div>
          ))}
        </div>
        <button
          type="button"
          disabled={disabled}
          onClick={() => setEditing(true)}
          className="shrink-0 rounded px-1.5 py-0.5 transition-colors disabled:cursor-not-allowed disabled:opacity-50"
          style={{
            fontSize: 9,
            border: '1px solid rgba(30,40,64,0.7)',
            color: 'var(--color-text-muted)',
            background: 'transparent',
          }}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLElement).style.borderColor = 'rgba(124,92,191,0.4)';
            (e.currentTarget as HTMLElement).style.color = 'var(--color-primary)';
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.borderColor = 'rgba(30,40,64,0.7)';
            (e.currentTarget as HTMLElement).style.color = 'var(--color-text-muted)';
          }}
        >
          ✎
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap gap-1.5">
        {CURRENCY_DENOM.map(({ key, label, color }) => (
          <div key={key} className="flex flex-col items-center gap-0.5">
            <span
              style={{
                fontSize: 8,
                fontWeight: 700,
                textTransform: 'uppercase',
                color,
                fontFamily: 'var(--font-display)',
              }}
            >
              {label}
            </span>
            <input
              type="number"
              min={0}
              value={draft[key as CurrencyKey]}
              onChange={(e) =>
                setDraft((d) => ({ ...d, [key]: Math.max(0, parseInt(e.target.value, 10) || 0) }))
              }
              className="w-14 rounded px-1 py-0.5 text-center"
              style={{
                fontSize: 10,
                color: 'var(--color-text)',
                background: 'rgba(10,14,24,0.7)',
                border: '1px solid rgba(30,40,64,0.8)',
                outline: 'none',
                fontFamily: 'var(--font-ui)',
              }}
            />
          </div>
        ))}
      </div>
      <div className="flex gap-1.5">
        <button
          type="button"
          disabled={disabled}
          onClick={handleSave}
          className="flex-1 rounded py-0.5 transition-all disabled:cursor-not-allowed disabled:opacity-50"
          style={{
            fontSize: 9,
            fontWeight: 700,
            background: 'rgba(124,92,191,0.8)',
            color: 'white',
            border: '1px solid rgba(124,92,191,0.6)',
          }}
        >
          Save
        </button>
        <button
          type="button"
          onClick={handleCancel}
          className="rounded px-2 py-0.5 transition-all"
          style={{
            fontSize: 9,
            border: '1px solid rgba(30,40,64,0.7)',
            color: 'var(--color-text-muted)',
            background: 'transparent',
          }}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

// ── FullItemList sub-component ────────────────────────────────────────────────

/**
 * Scrollable list of ALL character items (not just equipped).
 * Shows equipped/attuned badges; supports equip toggle, quantity edit, delete.
 */
function FullItemList({
  items,
  onUpdateItem,
  onDeleteItem,
  disabled,
}: {
  items: CharacterItem[];
  onUpdateItem?: (itemId: string, input: UpdateItemInput) => void;
  onDeleteItem?: (itemId: string) => void;
  disabled?: boolean;
}) {
  const [editingQtyId, setEditingQtyId] = useState<string | null>(null);
  const [qtyDraft, setQtyDraft] = useState<number>(1);

  if (items.length === 0) {
    return (
      <p className="text-[10px] italic text-[var(--color-text-muted)]">No items in inventory.</p>
    );
  }

  return (
    <div className="max-h-[200px] space-y-px overflow-y-auto">
      {items.map((item) => {
        const displayName = item.customName ?? item.itemId ?? 'Unknown item';
        const isEditingQty = editingQtyId === item.id;
        const isWritable = !!(onUpdateItem || onDeleteItem);

        return (
          <div
            key={item.id}
            className="rounded px-1.5 py-1 transition-colors hover:bg-[rgba(30,40,64,0.5)]"
          >
            <div className="flex items-center gap-1">
              {/* Equip toggle */}
              {onUpdateItem && (
                <button
                  type="button"
                  disabled={disabled}
                  title={item.equipped ? 'Unequip' : 'Equip'}
                  onClick={() => onUpdateItem(item.id, { equipped: !item.equipped })}
                  className="shrink-0 rounded px-1 py-0.5 transition-all disabled:cursor-not-allowed disabled:opacity-50"
                  style={{
                    fontSize: 8,
                    fontWeight: 700,
                    background: item.equipped ? 'rgba(34,197,94,0.15)' : 'transparent',
                    border: item.equipped
                      ? '1px solid rgba(34,197,94,0.35)'
                      : '1px solid rgba(30,40,64,0.7)',
                    color: item.equipped ? '#86efac' : 'var(--color-text-muted)',
                  }}
                >
                  {item.equipped ? 'Eq' : '—'}
                </button>
              )}

              {/* Item name */}
              <span
                className="min-w-0 flex-1 truncate font-medium"
                style={{
                  fontSize: 10,
                  fontFamily: 'var(--font-ui)',
                  color: item.equipped ? 'var(--color-text)' : 'var(--color-text-muted)',
                }}
                title={item.notes ?? displayName}
              >
                {displayName}
              </span>

              {/* Attuned badge */}
              {item.attuned && (
                <span
                  className="shrink-0 rounded px-1"
                  style={{
                    fontSize: 8,
                    fontWeight: 700,
                    background: 'rgba(124,92,191,0.15)',
                    color: '#c4b5fd',
                    border: '1px solid rgba(124,92,191,0.25)',
                  }}
                >
                  Att
                </span>
              )}

              {/* Quantity */}
              {isEditingQty ? (
                <input
                  type="number"
                  min={1}
                  autoFocus
                  value={qtyDraft}
                  onChange={(e) => setQtyDraft(Math.max(1, parseInt(e.target.value, 10) || 1))}
                  onBlur={() => {
                    onUpdateItem?.(item.id, { quantity: qtyDraft });
                    setEditingQtyId(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      onUpdateItem?.(item.id, { quantity: qtyDraft });
                      setEditingQtyId(null);
                    } else if (e.key === 'Escape') setEditingQtyId(null);
                  }}
                  className="w-10 rounded px-1 py-0.5 text-center"
                  style={{
                    fontSize: 10,
                    color: 'var(--color-text)',
                    background: 'rgba(10,14,24,0.7)',
                    border: '1px solid rgba(124,92,191,0.5)',
                    outline: 'none',
                    fontFamily: 'var(--font-ui)',
                  }}
                />
              ) : (
                <button
                  type="button"
                  disabled={disabled || !onUpdateItem}
                  title={isWritable && onUpdateItem ? 'Click to edit quantity' : undefined}
                  onClick={() => {
                    if (onUpdateItem) {
                      setQtyDraft(item.quantity);
                      setEditingQtyId(item.id);
                    }
                  }}
                  className={`shrink-0 ${onUpdateItem ? 'cursor-pointer' : 'cursor-default'} disabled:opacity-50`}
                  style={{ fontSize: 10, color: 'var(--color-text-muted)' }}
                >
                  ×{item.quantity}
                </button>
              )}

              {/* Delete */}
              {onDeleteItem && (
                <button
                  type="button"
                  disabled={disabled}
                  title="Remove item"
                  onClick={() => onDeleteItem(item.id)}
                  className="shrink-0 rounded px-1 py-0.5 transition-all disabled:cursor-not-allowed disabled:opacity-50"
                  style={{ fontSize: 8, color: 'var(--color-text-muted)' }}
                  onMouseEnter={(e) => {
                    (e.currentTarget as HTMLElement).style.background = 'rgba(224,82,82,0.2)';
                    (e.currentTarget as HTMLElement).style.color = '#f87171';
                  }}
                  onMouseLeave={(e) => {
                    (e.currentTarget as HTMLElement).style.background = 'transparent';
                    (e.currentTarget as HTMLElement).style.color = 'var(--color-text-muted)';
                  }}
                >
                  ✕
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── AddItemForm sub-component ─────────────────────────────────────────────────

/** Collapsible inline form for adding a custom-named item to the inventory. */
function AddItemForm({
  onAddItem,
  disabled,
}: {
  onAddItem: (input: AddItemInput) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [qty, setQty] = useState(1);

  const handleSubmit = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    onAddItem({ customName: trimmed, quantity: qty, equipped: false });
    setName('');
    setQty(1);
    setOpen(false);
  };

  return (
    <div>
      {open ? (
        <div
          className="rounded p-2 space-y-1.5"
          style={{ border: '1px solid rgba(30,40,64,0.8)', background: 'rgba(10,14,24,0.6)' }}
        >
          <p
            style={{
              fontSize: 9,
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
              color: 'var(--color-text-muted)',
              fontFamily: 'var(--font-display)',
            }}
          >
            Add Item
          </p>
          <input
            type="text"
            placeholder="Item name…"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSubmit();
              if (e.key === 'Escape') setOpen(false);
            }}
            className="w-full rounded px-2 py-1"
            style={{
              fontSize: 10,
              color: 'var(--color-text)',
              background: 'rgba(14,19,32,0.8)',
              border: '1px solid rgba(30,40,64,0.8)',
              outline: 'none',
              fontFamily: 'var(--font-ui)',
            }}
          />
          <div className="flex items-center gap-1.5">
            <label style={{ fontSize: 9, color: 'var(--color-text-muted)' }}>Qty</label>
            <input
              type="number"
              min={1}
              value={qty}
              onChange={(e) => setQty(Math.max(1, parseInt(e.target.value, 10) || 1))}
              className="w-14 rounded px-1 py-0.5 text-center"
              style={{
                fontSize: 10,
                color: 'var(--color-text)',
                background: 'rgba(10,14,24,0.7)',
                border: '1px solid rgba(30,40,64,0.8)',
                outline: 'none',
              }}
            />
          </div>
          <div className="flex gap-1.5">
            <button
              type="button"
              disabled={disabled || !name.trim()}
              onClick={handleSubmit}
              className="flex-1 rounded py-0.5 transition-all disabled:cursor-not-allowed disabled:opacity-50"
              style={{
                fontSize: 9,
                fontWeight: 700,
                background: 'rgba(124,92,191,0.8)',
                color: 'white',
                border: '1px solid rgba(124,92,191,0.6)',
              }}
            >
              Add
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded px-2 py-0.5 transition-all"
              style={{
                fontSize: 9,
                border: '1px solid rgba(30,40,64,0.7)',
                color: 'var(--color-text-muted)',
                background: 'transparent',
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={disabled}
          onClick={() => setOpen(true)}
          className="flex w-full items-center gap-1 rounded px-2 py-1 transition-colors disabled:cursor-not-allowed disabled:opacity-50"
          style={{
            fontSize: 9,
            color: 'var(--color-text-muted)',
            border: '1px dashed rgba(30,40,64,0.7)',
            background: 'transparent',
          }}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLElement).style.borderColor = 'rgba(124,92,191,0.4)';
            (e.currentTarget as HTMLElement).style.color = 'var(--color-primary)';
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.borderColor = 'rgba(30,40,64,0.7)';
            (e.currentTarget as HTMLElement).style.color = 'var(--color-text-muted)';
          }}
        >
          <span>＋</span> Add item
        </button>
      )}
    </div>
  );
}

// ── InventoryPanel sub-component ─────────────────────────────────────────────

/**
 * The full inventory panel view shown when the user clicks "Inventory" in the
 * expanded HUD. Contains currency display/editor, full item list, and add-item form.
 */
function InventoryPanel({
  items,
  currencies,
  onCurrencyChange,
  onAddItem,
  onUpdateItem,
  onDeleteItem,
  disabled,
}: {
  items: CharacterItem[];
  currencies?: CharacterCurrencies;
  onCurrencyChange?: (input: UpdateCurrenciesInput) => void;
  onAddItem?: (input: AddItemInput) => void;
  onUpdateItem?: (itemId: string, input: UpdateItemInput) => void;
  onDeleteItem?: (itemId: string) => void;
  disabled?: boolean;
}) {
  const isOwner = !!(onCurrencyChange || onAddItem);

  return (
    <div className="space-y-2.5">
      {/* Currency section */}
      <div>
        <div
          className="mb-1"
          style={{
            fontSize: 8,
            fontWeight: 600,
            letterSpacing: '0.14em',
            textTransform: 'uppercase',
            color: 'var(--color-text-muted)',
            fontFamily: 'var(--font-ui)',
          }}
        >
          Currency
        </div>
        {currencies ? (
          onCurrencyChange ? (
            <CurrencyEditor currencies={currencies} onSave={onCurrencyChange} disabled={disabled} />
          ) : (
            <CurrencyDisplay currencies={currencies} />
          )
        ) : (
          <p
            className="italic"
            style={{
              fontSize: 10,
              color: 'var(--color-text-muted)',
              fontFamily: 'var(--font-body)',
            }}
          >
            No currency data.
          </p>
        )}
      </div>

      {/* Divider */}
      <div
        style={{
          height: 1,
          background:
            'linear-gradient(90deg,transparent 0%,rgba(30,40,64,0.8) 20%,rgba(30,40,64,0.8) 80%,transparent 100%)',
        }}
      />

      {/* Items section */}
      <div>
        <div className="mb-1 flex items-center justify-between">
          <span
            style={{
              fontSize: 8,
              fontWeight: 600,
              letterSpacing: '0.14em',
              textTransform: 'uppercase',
              color: 'var(--color-text-muted)',
              fontFamily: 'var(--font-ui)',
            }}
          >
            All Items ({items.length})
          </span>
          {isOwner && (
            <span style={{ fontSize: 8, color: 'var(--color-text-muted)', opacity: 0.5 }}>
              {items.filter((i) => i.equipped).length} equipped
            </span>
          )}
        </div>
        <FullItemList
          items={items}
          onUpdateItem={onUpdateItem}
          onDeleteItem={onDeleteItem}
          disabled={disabled}
        />
      </div>

      {/* Add item form — players only */}
      {onAddItem && (
        <>
          <div
            style={{
              height: 1,
              background:
                'linear-gradient(90deg,transparent 0%,rgba(30,40,64,0.8) 20%,rgba(30,40,64,0.8) 80%,transparent 100%)',
            }}
          />
          <AddItemForm onAddItem={onAddItem} disabled={disabled} />
        </>
      )}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

/**
 * Compact gameplay HUD overlay anchored to top-right of the map viewport.
 *
 * Collapsed state (micro-bar): portrait initial + name + HP bar + AC.
 * Expanded state: identity strip, vitals bar, ability mod badges,
 *                 attack quick-list, interactive spell slot pips,
 *                 interactive resource pips, prepared spells list with
 *                 cast buttons, rest actions.
 */
export function GameplayHud({
  character,
  abilityScores,
  classes,
  attacks = [],
  spellSlots = [],
  resources = [],
  spells = [],
  items = [],
  currencies,
  skills = [],
  srdSpellMap = {},
  isDm = false,
  onClose,
  isLoading = false,
  onSpellSlotChange,
  onResourceChange,
  onCastSpell,
  onShortRest,
  onLongRest,
  isMutating = false,
  onCurrencyChange,
  onAddItem,
  onUpdateItem,
  onDeleteItem,
  onRollDice,
  onRollInitiative,
  onHpChange,
}: GameplayHudProps) {
  // DM inspect mode starts expanded so the full character sheet is immediately
  // visible after clicking a party member.  Players start collapsed (micro-bar).
  const [collapsed, setCollapsed] = useState(!isDm);
  /** When true, the HUD body shows the InventoryPanel instead of the standard expanded view. */
  const [showInventory, setShowInventory] = useState(false);

  // Collapse → also reset to the standard expanded view
  const handleCollapse = () => {
    setCollapsed(true);
    setShowInventory(false);
  };

  // DM: don't render at all when there is no active character
  if (!isDm && !character && !isLoading) return null;
  if (isDm && !character && !isLoading) return null;

  // Loading skeleton
  if (isLoading) {
    return (
      <div className="pointer-events-none absolute right-3 top-3 z-20 w-[320px] animate-pulse">
        <div
          className="h-12 rounded-xl"
          style={{ border: '1px solid rgba(30,40,64,0.8)', background: 'rgba(14,19,32,0.9)' }}
        />
      </div>
    );
  }

  if (!character) return null;

  // Derived booleans for conditional divider rendering
  const hasCombatData =
    attacks.length > 0 || spellSlots.some((s) => s.total > 0) || resources.length > 0;
  const hasPreparedSpells = spells.some((s) => s.prepared || s.known || s.alwaysPrepared);
  const hasEquipped = items.some((i) => i.equipped);
  const hasRestActions = !!(onShortRest || onLongRest);
  // Show the Inventory button if the character has items/currencies or the player can add items
  const hasInventoryData = items.length > 0 || !!currencies || !!onAddItem;

  // Shared divider element
  const Divider = () => (
    <div
      style={{
        height: 1,
        background:
          'linear-gradient(90deg,transparent 0%,rgba(30,40,64,0.8) 20%,rgba(30,40,64,0.8) 80%,transparent 100%)',
        flexShrink: 0,
      }}
    />
  );

  return (
    <div className="absolute right-3 top-3 z-20 w-[320px] max-w-[calc(100vw-1.5rem)]">
      {collapsed ? (
        // ── Micro-bar ──────────────────────────────────────────────────────
        <MicroBar character={character} classes={classes} onExpand={() => setCollapsed(false)} />
      ) : (
        // ── Expanded HUD ──────────────────────────────────────────────────
        <div className="gameplay-hud">
          {/* Header */}
          <div
            className="gameplay-hud-header"
            onClick={handleCollapse}
            role="button"
            aria-label="Collapse character HUD"
          >
            {/* Cinzel title */}
            <span className={`gameplay-hud-title flex-1 ${isDm ? 'gameplay-hud-title--dm' : ''}`}>
              {showInventory ? 'Inventory' : isDm ? 'Inspecting' : 'Character'}
            </span>

            <div className="flex items-center gap-2">
              {/* Mutating indicator */}
              {isMutating && <span className="gameplay-hud-spinner" title="Saving…" />}

              {showInventory ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowInventory(false);
                  }}
                  className="rounded px-1.5 py-0.5 transition-all"
                  style={{
                    fontSize: 9,
                    border: '1px solid rgba(30,40,64,0.7)',
                    color: 'var(--color-text-muted)',
                    background: 'transparent',
                  }}
                  aria-label="Back to character HUD"
                >
                  ← Back
                </button>
              ) : (
                <svg
                  viewBox="0 0 10 6"
                  fill="none"
                  className="h-2 w-2.5"
                  style={{ color: 'var(--color-text-muted)' }}
                >
                  <path
                    d="M9 1L5 5L1 1"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              )}

              {/* DM close button */}
              {isDm && onClose && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onClose();
                  }}
                  className="rounded px-1.5 py-0.5 transition-all"
                  style={{
                    fontSize: 10,
                    color: 'var(--color-text-muted)',
                    background: 'transparent',
                  }}
                  aria-label="Close HUD"
                  onMouseEnter={(e) => {
                    (e.currentTarget as HTMLElement).style.background = 'rgba(224,82,82,0.2)';
                    (e.currentTarget as HTMLElement).style.color = '#f87171';
                  }}
                  onMouseLeave={(e) => {
                    (e.currentTarget as HTMLElement).style.background = 'transparent';
                    (e.currentTarget as HTMLElement).style.color = 'var(--color-text-muted)';
                  }}
                >
                  ✕
                </button>
              )}
            </div>
          </div>

          {/* Accent gradient line */}
          <div className="gameplay-hud-accent" />

          {/* Body */}
          <div className="flex max-h-[70vh] flex-col gap-2.5 overflow-y-auto p-3">
            {showInventory ? (
              // ── Inventory panel view ───────────────────────────────────
              <InventoryPanel
                items={items}
                currencies={currencies}
                onCurrencyChange={onCurrencyChange}
                onAddItem={onAddItem}
                onUpdateItem={onUpdateItem}
                onDeleteItem={onDeleteItem}
                disabled={isMutating}
              />
            ) : (
              // ── Standard expanded view ─────────────────────────────────
              <>
                {/* Identity */}
                <IdentityStrip character={character} classes={classes} isDm={isDm} />

                {/* Vitals */}
                <VitalsBar
                  character={character}
                  onRollInitiative={onRollInitiative}
                  onRollDice={onRollDice}
                  onHpChange={onHpChange}
                />

                {/* Ability mod badges */}
                {abilityScores && (
                  <AbilityModBadges abilityScores={abilityScores} onRollDice={onRollDice} />
                )}

                {/* Skills collapsible */}
                {abilityScores && (
                  <SkillsList
                    abilityScores={abilityScores}
                    skills={skills}
                    proficiencyBonus={character.proficiencyBonus ?? 2}
                    onRollDice={onRollDice}
                  />
                )}

                {/* ── Equipment ────────────────────────────────────────── */}
                {(hasEquipped || hasInventoryData) && (
                  <>
                    <Divider />
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        {hasEquipped ? (
                          <EquippedItemsList items={items} />
                        ) : (
                          <span
                            className="italic"
                            style={{
                              fontSize: 10,
                              color: 'var(--color-text-muted)',
                              fontFamily: 'var(--font-body)',
                            }}
                          >
                            No equipped items
                          </span>
                        )}
                      </div>
                      {hasInventoryData && (
                        <button
                          type="button"
                          onClick={() => setShowInventory(true)}
                          className="shrink-0 rounded px-2 py-0.5 transition-all"
                          style={{
                            fontSize: 9,
                            fontWeight: 500,
                            border: '1px solid rgba(30,40,64,0.7)',
                            color: 'var(--color-text-muted)',
                            background: 'transparent',
                          }}
                          title="Open full inventory"
                          onMouseEnter={(e) => {
                            (e.currentTarget as HTMLElement).style.borderColor =
                              'rgba(124,92,191,0.4)';
                            (e.currentTarget as HTMLElement).style.color = 'var(--color-primary)';
                          }}
                          onMouseLeave={(e) => {
                            (e.currentTarget as HTMLElement).style.borderColor =
                              'rgba(30,40,64,0.7)';
                            (e.currentTarget as HTMLElement).style.color =
                              'var(--color-text-muted)';
                          }}
                        >
                          🎒 Inventory
                        </button>
                      )}
                    </div>
                  </>
                )}

                {/* ── Combat ───────────────────────────────────────────── */}
                {hasCombatData && <Divider />}

                {attacks.length > 0 && (
                  <AttacksList
                    attacks={attacks}
                    abilityScores={abilityScores}
                    proficiencyBonus={character.proficiencyBonus ?? 2}
                    onRollDice={onRollDice}
                  />
                )}

                {spellSlots.length > 0 && (
                  <SpellSlotsDisplay
                    spellSlots={spellSlots}
                    onSpellSlotChange={onSpellSlotChange}
                    disabled={isMutating}
                  />
                )}

                {resources.length > 0 && (
                  <ResourceTracker
                    resources={resources}
                    onResourceChange={onResourceChange}
                    disabled={isMutating}
                  />
                )}

                {/* ── Prepared spells ───────────────────────────────────── */}
                {hasPreparedSpells && (
                  <>
                    <Divider />
                    <PreparedSpellsList
                      spells={spells}
                      srdSpellMap={srdSpellMap}
                      spellSlots={spellSlots}
                      onCastSpell={onCastSpell}
                      disabled={isMutating}
                      onRollDice={onRollDice}
                      abilityScores={abilityScores}
                      spellcastingAbility={
                        SPELLCASTING_ABILITY_BY_CLASS[classes?.[0]?.className ?? ''] ?? undefined
                      }
                    />
                  </>
                )}

                {/* ── Rest ─────────────────────────────────────────────── */}
                {hasRestActions && (
                  <>
                    <Divider />
                    <RestActions
                      onShortRest={onShortRest}
                      onLongRest={onLongRest}
                      disabled={isMutating}
                    />
                  </>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
