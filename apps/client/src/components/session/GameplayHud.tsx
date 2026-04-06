// ---------------------------------------------------------------------------
// GameplayHud — Compact, always-visible gameplay overlay — Phase A + B + C + D
//
// Anchored top-right of the map viewport.
// Shows identity strip, HP/THP bar, AC, speed, ability modifier badges,
// attack quick-list, spell-slot pips (clickable), prepared spells list
// (with cast button), equipped items, class resource pips (clickable),
// and rest actions.
// Collapsible to a micro-bar (portrait + HP + AC inline).
//
// Role behaviour:
//   Player  — auto-visible once `activeCharacterId` resolves; dismissible
//              to micro-bar but never fully hidden while a character is active.
//   DM      — renders only when `activeCharacterId` is non-null (i.e. DM has
//              selected a character via token click or party row); closable
//              (sets `activeCharacterId` to null via `onClose`).
//
// Phase D additions (HUD interactions):
//   • Spell-slot pips: left-click to expend, right-click / Shift+click to restore.
//   • Resource pips:   left-click to expend, right-click / Shift+click to restore.
//   • Prepared-spell cast button: click to cast (cantrip = no slot; leveled =
//     slot-level picker popover).
//   • Rest buttons (Short / Long) with confirmation.
// ---------------------------------------------------------------------------

import { useState, useRef } from 'react';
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

// ── Helpers ──────────────────────────────────────────────────────────────────

function hpPercent(current: number, max: number): number {
  if (max <= 0) return 0;
  return Math.min(100, Math.max(0, (current / max) * 100));
}

function hpBarColor(pct: number): string {
  if (pct > 60) return 'bg-green-500';
  if (pct > 30) return 'bg-yellow-500';
  return 'bg-red-500';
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

/** Large collapsed state: portrait initial + name + HP bar + AC + Speed. */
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
      className="flex w-full items-center gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] bg-opacity-95 px-3 py-2 text-left shadow-xl transition hover:border-[var(--color-primary)] hover:border-opacity-60"
      aria-label="Expand character HUD"
    >
      {/* Portrait initial */}
      <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] text-sm font-bold text-[var(--color-primary)]">
        {character.portraitUrl ? (
          <img
            src={character.portraitUrl}
            alt={character.name}
            className="h-full w-full rounded-full object-cover"
          />
        ) : (
          character.name.charAt(0).toUpperCase()
        )}
      </div>

      {/* Name + class */}
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-1.5">
          <span className="truncate text-xs font-semibold text-[var(--color-text)]">
            {character.name}
          </span>
          {classLabel && (
            <span className="text-[10px] text-[var(--color-text-muted)]">{classLabel}</span>
          )}
        </div>
        {/* HP bar */}
        <div className="mt-1 flex items-center gap-1.5">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--color-border)]">
            <div
              className={`h-full rounded-full transition-all ${hpBarColor(pct)}`}
              style={{ width: `${pct}%` }}
            />
          </div>
          <span className="text-[10px] tabular-nums text-[var(--color-text-muted)]">
            {character.hitPointsCurrent}/{character.hitPointsMax}
          </span>
        </div>
      </div>

      {/* AC badge */}
      <div className="flex flex-shrink-0 flex-col items-center rounded border border-[var(--color-border)] bg-[var(--color-bg)] px-1.5 py-0.5">
        <span className="text-xs font-bold text-[var(--color-text)]">{character.armorClass}</span>
        <span className="text-[8px] uppercase tracking-wide text-[var(--color-text-muted)]">
          AC
        </span>
      </div>

      {/* Chevron expand hint */}
      <span className="text-[10px] text-[var(--color-text-muted)]">▲</span>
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
    <div className="flex items-center gap-2.5 pb-2.5">
      {/* Portrait */}
      <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full border-2 border-[var(--color-primary)] border-opacity-40 bg-[var(--color-bg)] text-base font-bold text-[var(--color-primary)]">
        {character.portraitUrl ? (
          <img
            src={character.portraitUrl}
            alt={character.name}
            className="h-full w-full rounded-full object-cover"
          />
        ) : (
          character.name.charAt(0).toUpperCase()
        )}
      </div>

      {/* Identity text */}
      <div className="min-w-0 flex-1">
        {isDm && (
          <div className="mb-0.5 text-[9px] uppercase tracking-widest text-amber-400 opacity-80">
            Inspecting
          </div>
        )}
        <div className="truncate text-sm font-bold text-[var(--color-text)]">{character.name}</div>
        <div className="text-[10px] text-[var(--color-text-muted)]">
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
}: {
  character: Character;
  onRollInitiative?: () => void;
  onRollDice?: (notation: string, label: string) => void;
}) {
  const pct = hpPercent(character.hitPointsCurrent, character.hitPointsMax);
  const walkSpeed = character.speed?.walk ?? 30;

  const handleInitiativeClick = () => {
    const initBonus = character.initiativeBonus ?? 0;
    const notation = initBonus >= 0 ? `1d20+${initBonus}` : `1d20${initBonus}`;
    // Signal initiative roll — server will roll authoritatively via onRollDice
    onRollDice?.(notation, 'Initiative');
    // Notify MapPage that the next dice:roll_ack should update the initiative panel
    onRollInitiative?.();
  };

  return (
    <div className="space-y-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-bg)] bg-opacity-50 px-2.5 py-2">
      {/* HP row */}
      <div className="flex items-center gap-2">
        <span className="w-5 text-[9px] uppercase tracking-wide text-[var(--color-text-muted)]">
          HP
        </span>
        <div className="flex-1">
          <div className="mb-0.5 flex justify-between text-[10px] tabular-nums text-[var(--color-text-muted)]">
            <span className="font-semibold text-[var(--color-text)]">
              {character.hitPointsCurrent}
              <span className="font-normal text-[var(--color-text-muted)]">
                /{character.hitPointsMax}
              </span>
            </span>
            {character.hitPointsTemp > 0 && (
              <span className="text-blue-400">+{character.hitPointsTemp} THP</span>
            )}
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-[var(--color-border)]">
            <div
              className={`h-full rounded-full transition-all ${hpBarColor(pct)}`}
              style={{ width: `${pct}%` }}
            />
          </div>
          {/* Temp HP bar overlay */}
          {character.hitPointsTemp > 0 && (
            <div className="mt-0.5 h-1 overflow-hidden rounded-full bg-[var(--color-border)]">
              <div
                className="h-full rounded-full bg-blue-500 transition-all"
                style={{
                  width: `${Math.min(100, (character.hitPointsTemp / character.hitPointsMax) * 100)}%`,
                }}
              />
            </div>
          )}
        </div>
      </div>

      {/* AC + Speed row */}
      <div className="flex gap-2">
        <div className="flex items-center gap-1.5 rounded border border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-1">
          <span className="text-base leading-none">🛡</span>
          <div className="flex flex-col">
            <span className="text-sm font-bold leading-none text-[var(--color-text)]">
              {character.armorClass}
            </span>
            <span className="text-[8px] uppercase tracking-wide text-[var(--color-text-muted)]">
              AC
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 rounded border border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-1">
          <span className="text-base leading-none">💨</span>
          <div className="flex flex-col">
            <span className="text-sm font-bold leading-none text-[var(--color-text)]">
              {walkSpeed}ft
            </span>
            <span className="text-[8px] uppercase tracking-wide text-[var(--color-text-muted)]">
              Speed
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onRollInitiative || onRollDice ? handleInitiativeClick : undefined}
          title={onRollInitiative || onRollDice ? 'Click to roll initiative' : undefined}
          className={`flex items-center gap-1.5 rounded border border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-1 ${onRollInitiative || onRollDice ? 'cursor-pointer hover:border-amber-400 hover:bg-amber-900 hover:bg-opacity-20 transition-colors' : ''}`}
        >
          <span className="text-base leading-none">⚡</span>
          <div className="flex flex-col">
            <span className="text-sm font-bold leading-none text-[var(--color-text)]">
              {formatModifier(character.initiativeBonus ?? 0)}
            </span>
            <span className="text-[8px] uppercase tracking-wide text-[var(--color-text-muted)]">
              Init
            </span>
          </div>
        </button>

        <div className="flex items-center gap-1.5 rounded border border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-1">
          <span className="text-[9px] font-bold text-[var(--color-text-muted)]">PB</span>
          <span className="text-sm font-bold leading-none text-[var(--color-text)]">
            {formatModifier(character.proficiencyBonus ?? 2)}
          </span>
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
    <div className="flex gap-1.5">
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
            className={`flex flex-1 flex-col items-center rounded border border-[var(--color-border)] bg-[var(--color-bg)] py-1 ${onRollDice ? 'cursor-pointer hover:border-[var(--color-primary)] hover:bg-[var(--color-surface-alt)] transition-colors' : ''}`}
          >
            <span
              className={`text-xs font-bold leading-none ${
                mod >= 0 ? 'text-green-400' : 'text-red-400'
              }`}
            >
              {formatModifier(mod)}
            </span>
            <span className="mt-0.5 text-[8px] uppercase tracking-wide text-[var(--color-text-muted)]">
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
        className="mb-1 flex w-full items-center justify-between text-[9px] uppercase tracking-widest text-[var(--color-text-muted)] hover:text-[var(--color-text)] transition-colors"
      >
        <span>Skills</span>
        <span className="text-[8px] opacity-60">{open ? '▲ hide' : '▼ show'}</span>
      </button>
      {open && (
        <div className="max-h-[180px] space-y-0.5 overflow-y-auto">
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
                className={`flex w-full items-center justify-between rounded px-1.5 py-0.5 text-[10px] ${onRollDice ? 'cursor-pointer hover:bg-[var(--color-surface-alt)]' : 'cursor-default'} transition-colors`}
              >
                <div className="flex items-center gap-1">
                  {/* Proficiency / expertise dot */}
                  <span
                    className={`inline-block h-1.5 w-1.5 flex-shrink-0 rounded-full ${
                      expertise
                        ? 'bg-amber-400'
                        : proficient
                          ? 'bg-[var(--color-primary)]'
                          : 'border border-[var(--color-border)] bg-transparent'
                    }`}
                    title={expertise ? 'Expertise' : proficient ? 'Proficient' : 'Not proficient'}
                  />
                  <span className="text-[var(--color-text)]">{skillName}</span>
                </div>
                <span
                  className={`font-bold tabular-nums ${
                    bonus >= 0 ? 'text-green-400' : 'text-red-400'
                  }`}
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

/** Quick attack list — max 4 rows, scrollable. */
function AttacksList({ attacks }: { attacks: CharacterAttack[] }) {
  if (attacks.length === 0) return null;

  return (
    <div>
      <div className="mb-1 text-[9px] uppercase tracking-widest text-[var(--color-text-muted)]">
        Attacks
      </div>
      <div className="max-h-[80px] space-y-0.5 overflow-y-auto">
        {attacks.slice(0, 8).map((atk) => (
          <div
            key={atk.id}
            className="flex items-center justify-between rounded px-1.5 py-0.5 text-[10px] hover:bg-[var(--color-surface-alt)]"
            title={
              [atk.attackType, atk.reachRange, atk.damageType, atk.notes]
                .filter(Boolean)
                .join(' · ') || undefined
            }
          >
            <span className="truncate font-medium text-[var(--color-text)]">{atk.name}</span>
            <div className="ml-2 flex shrink-0 items-center gap-1.5 text-[var(--color-text-muted)]">
              {atk.damageDice && <span className="text-amber-400">{atk.damageDice}</span>}
              {atk.damageType && <span className="text-[9px] opacity-70">{atk.damageType}</span>}
            </div>
          </div>
        ))}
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
      className={`h-3 w-3 rounded-full border transition-all ${
        filled
          ? 'border-[var(--color-primary)] bg-[var(--color-primary)] bg-opacity-70 hover:bg-opacity-100 active:scale-90'
          : 'border-[var(--color-border)] bg-transparent hover:border-[var(--color-primary)] hover:border-opacity-50'
      } ${disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}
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
      className={`h-3 w-3 rounded-sm border transition-all ${
        filled
          ? 'border-amber-500 bg-amber-500 bg-opacity-70 hover:bg-opacity-100 active:scale-90'
          : 'border-[var(--color-border)] bg-transparent hover:border-amber-500 hover:border-opacity-50'
      } ${disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}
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
      <div className="mb-1 flex items-center justify-between text-[9px] uppercase tracking-widest text-[var(--color-text-muted)]">
        <span>Spell Slots</span>
        {isInteractive && (
          <span className="text-[8px] opacity-50">click=expend · ⇧click=restore</span>
        )}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {activeSlots.map((slot) => {
          const remaining = slot.total - slot.used;
          return (
            <div key={slot.slotLevel} className="flex items-center gap-0.5">
              <span className="text-[9px] text-[var(--color-text-muted)]">{slot.slotLevel}</span>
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
                    className={`inline-block h-2.5 w-2.5 rounded-full border ${
                      filled
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary)] bg-opacity-70'
                        : 'border-[var(--color-border)] bg-transparent'
                    }`}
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

/**
 * Compact list of prepared / known spells grouped by level.
 * When `onCastSpell` is provided, each spell row shows a ▶ Cast button.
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
}: {
  spells: CharacterSpell[];
  srdSpellMap: Record<string, SrdSpell>;
  spellSlots?: CharacterSpellSlot[];
  onCastSpell?: (spellId: string, slotLevel: number) => void;
  disabled?: boolean;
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
      <div className="mb-1 text-[9px] uppercase tracking-widest text-[var(--color-text-muted)]">
        Spells
      </div>
      <div className="max-h-[160px] space-y-1 overflow-y-auto">
        {levels.map((lvl) => (
          <div key={lvl}>
            {/* Level header */}
            <div className="mb-0.5 text-[8px] uppercase tracking-wider text-[var(--color-text-muted)] opacity-70">
              {lvl === 0 ? 'Cantrips' : `Lv ${lvl}`}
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
              return (
                <div key={spell.id}>
                  <div
                    className="flex items-center justify-between rounded px-1.5 py-0.5 text-[10px] hover:bg-[var(--color-surface-alt)]"
                    title={tooltipParts.join(' · ') || undefined}
                  >
                    <span className="truncate font-medium text-[var(--color-text)]">{name}</span>
                    <div className="ml-1 flex shrink-0 items-center gap-0.5">
                      {school && (
                        <span className="text-[8px] text-[var(--color-text-muted)] opacity-70">
                          {school}
                        </span>
                      )}
                      {srd?.concentration && (
                        <span
                          className="inline-block rounded bg-blue-900 bg-opacity-50 px-0.5 text-[8px] font-semibold text-blue-300"
                          title="Concentration"
                        >
                          C
                        </span>
                      )}
                      {srd?.ritual && (
                        <span
                          className="inline-block rounded bg-purple-900 bg-opacity-50 px-0.5 text-[8px] font-semibold text-purple-300"
                          title="Ritual"
                        >
                          R
                        </span>
                      )}
                      {spell.alwaysPrepared && (
                        <span
                          className="inline-block rounded bg-amber-900 bg-opacity-50 px-0.5 text-[8px] font-semibold text-amber-300"
                          title="Always prepared"
                        >
                          ★
                        </span>
                      )}
                      {onCastSpell && (
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => handleCastClick(spell, lvl)}
                          className={`ml-1 rounded border px-1 py-0.5 text-[8px] font-semibold transition-all ${
                            isPickerOpen
                              ? 'border-[var(--color-primary)] bg-[var(--color-primary)] bg-opacity-20 text-[var(--color-primary)]'
                              : 'border-[var(--color-border)] text-[var(--color-text-muted)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]'
                          } ${disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}
                          title={lvl === 0 ? 'Cast cantrip' : 'Cast — choose slot level'}
                        >
                          {lvl === 0 ? 'Cast' : isPickerOpen ? '▾' : '▶'}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Slot level picker — shown inline below the spell row */}
                  {isPickerOpen && onCastSpell && lvl > 0 && (
                    <div className="mb-1 ml-3 flex flex-wrap gap-1 rounded border border-[var(--color-border)] bg-[var(--color-bg)] p-1">
                      <span className="w-full text-[8px] text-[var(--color-text-muted)]">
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
                            className="rounded border border-[var(--color-primary)] border-opacity-50 bg-[var(--color-primary)] bg-opacity-10 px-1.5 py-0.5 text-[9px] font-semibold text-[var(--color-primary)] transition hover:bg-opacity-25 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            Lv {s.slotLevel}
                          </button>
                        ))}
                      {availableSlotLevels.filter((s) => s.slotLevel >= lvl).length === 0 && (
                        <span className="text-[8px] text-red-400">No slots available</span>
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
      <div className="mb-1 text-[9px] uppercase tracking-widest text-[var(--color-text-muted)]">
        Equipped
      </div>
      <div className="max-h-[80px] space-y-0.5 overflow-y-auto">
        {equipped.map((item) => {
          const displayName = item.customName ?? item.itemId ?? 'Unknown item';
          return (
            <div
              key={item.id}
              className="flex items-center justify-between rounded px-1.5 py-0.5 text-[10px] hover:bg-[var(--color-surface-alt)]"
              title={item.notes ?? undefined}
            >
              <span className="truncate font-medium text-[var(--color-text)]">
                {displayName}
                {item.quantity > 1 && (
                  <span className="ml-1 text-[var(--color-text-muted)]">×{item.quantity}</span>
                )}
              </span>
              {item.attuned && (
                <span
                  className="ml-1 shrink-0 inline-block rounded bg-violet-900 bg-opacity-50 px-1 text-[8px] font-semibold text-violet-300"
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
      <div className="mb-1 flex items-center justify-between text-[9px] uppercase tracking-widest text-[var(--color-text-muted)]">
        <span>Resources</span>
        {isInteractive && (
          <span className="text-[8px] opacity-50">click=expend · ⇧click=restore</span>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {resources.map((res) => (
          <div key={res.id} className="flex items-center gap-1">
            <span className="text-[10px] text-[var(--color-text-muted)]">{res.name}</span>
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
                    className={`inline-block h-2.5 w-2.5 rounded-sm border ${
                      filled
                        ? 'border-amber-500 bg-amber-500 bg-opacity-70'
                        : 'border-[var(--color-border)] bg-transparent'
                    }`}
                    title={`${res.name}: ${res.current}/${res.max}`}
                  />
                );
              })}
              {res.max > 10 && (
                <span className="text-[9px] text-[var(--color-text-muted)]">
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
      <div className="mb-1 text-[9px] uppercase tracking-widest text-[var(--color-text-muted)]">
        Rest
      </div>

      {confirm ? (
        // Confirmation mini-dialog
        <div className="flex items-center gap-1.5 rounded border border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-1.5">
          <span className="flex-1 text-[9px] text-[var(--color-text-muted)]">
            {confirm === 'short' ? '🌙 Take a short rest?' : '💤 Take a long rest?'}
          </span>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={disabled}
            className="rounded bg-[var(--color-primary)] bg-opacity-80 px-2 py-0.5 text-[9px] font-semibold text-white transition hover:bg-opacity-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Yes
          </button>
          <button
            type="button"
            onClick={() => setConfirm(null)}
            className="rounded border border-[var(--color-border)] px-2 py-0.5 text-[9px] text-[var(--color-text-muted)] transition hover:bg-[var(--color-surface-alt)]"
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
              className="flex-1 rounded border border-[var(--color-border)] px-2 py-1 text-[9px] font-medium text-[var(--color-text-muted)] transition hover:border-[var(--color-primary)] hover:border-opacity-50 hover:text-[var(--color-text)] disabled:cursor-not-allowed disabled:opacity-50"
              title="Short Rest — recover short-rest resources"
            >
              🌙 Short Rest
            </button>
          )}
          {onLongRest && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => setConfirm('long')}
              className="flex-1 rounded border border-[var(--color-border)] px-2 py-1 text-[9px] font-medium text-[var(--color-text-muted)] transition hover:border-[var(--color-primary)] hover:border-opacity-50 hover:text-[var(--color-text)] disabled:cursor-not-allowed disabled:opacity-50"
              title="Long Rest — recover all HP, slots and resources"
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
    <div className="flex flex-wrap gap-2">
      {CURRENCY_DENOM.map(({ key, label, title, color }) => (
        <div
          key={key}
          title={title}
          className="flex items-center gap-0.5 rounded border border-[var(--color-border)] bg-[var(--color-bg)] px-1.5 py-0.5"
        >
          <span className={`text-[10px] font-bold tabular-nums ${color}`}>
            {currencies[key as CurrencyKey] ?? 0}
          </span>
          <span className="text-[8px] uppercase tracking-wide text-[var(--color-text-muted)]">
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
        <div className="flex flex-1 flex-wrap gap-2">
          {CURRENCY_DENOM.map(({ key, label, title, color }) => (
            <div
              key={key}
              title={title}
              className="flex items-center gap-0.5 rounded border border-[var(--color-border)] bg-[var(--color-bg)] px-1.5 py-0.5"
            >
              <span className={`text-[10px] font-bold tabular-nums ${color}`}>
                {currencies[key as CurrencyKey] ?? 0}
              </span>
              <span className="text-[8px] uppercase tracking-wide text-[var(--color-text-muted)]">
                {label}
              </span>
            </div>
          ))}
        </div>
        <button
          type="button"
          disabled={disabled}
          onClick={() => setEditing(true)}
          className="shrink-0 rounded border border-[var(--color-border)] px-1.5 py-0.5 text-[9px] text-[var(--color-text-muted)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] disabled:cursor-not-allowed disabled:opacity-50"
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
            <span className={`text-[8px] font-semibold uppercase ${color}`}>{label}</span>
            <input
              type="number"
              min={0}
              value={draft[key as CurrencyKey]}
              onChange={(e) =>
                setDraft((d) => ({ ...d, [key]: Math.max(0, parseInt(e.target.value, 10) || 0) }))
              }
              className="w-14 rounded border border-[var(--color-border)] bg-[var(--color-bg)] px-1 py-0.5 text-center text-[10px] text-[var(--color-text)] focus:border-[var(--color-primary)] focus:outline-none"
            />
          </div>
        ))}
      </div>
      <div className="flex gap-1.5">
        <button
          type="button"
          disabled={disabled}
          onClick={handleSave}
          className="flex-1 rounded bg-[var(--color-primary)] bg-opacity-80 px-2 py-0.5 text-[9px] font-semibold text-white hover:bg-opacity-100 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Save
        </button>
        <button
          type="button"
          onClick={handleCancel}
          className="rounded border border-[var(--color-border)] px-2 py-0.5 text-[9px] text-[var(--color-text-muted)] hover:bg-[var(--color-surface-alt)]"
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
    <div className="max-h-[200px] space-y-0.5 overflow-y-auto">
      {items.map((item) => {
        const displayName = item.customName ?? item.itemId ?? 'Unknown item';
        const isEditingQty = editingQtyId === item.id;
        const isWritable = !!(onUpdateItem || onDeleteItem);

        return (
          <div
            key={item.id}
            className="rounded px-1.5 py-1 text-[10px] hover:bg-[var(--color-surface-alt)]"
          >
            <div className="flex items-center gap-1">
              {/* Equip toggle */}
              {onUpdateItem && (
                <button
                  type="button"
                  disabled={disabled}
                  title={item.equipped ? 'Unequip' : 'Equip'}
                  onClick={() => onUpdateItem(item.id, { equipped: !item.equipped })}
                  className={`shrink-0 rounded px-1 py-0.5 text-[8px] font-semibold transition ${
                    item.equipped
                      ? 'bg-green-900 bg-opacity-60 text-green-300 hover:bg-red-900 hover:bg-opacity-50 hover:text-red-300'
                      : 'border border-[var(--color-border)] text-[var(--color-text-muted)] hover:border-green-600 hover:text-green-400'
                  } disabled:cursor-not-allowed disabled:opacity-50`}
                >
                  {item.equipped ? 'Eq' : '—'}
                </button>
              )}

              {/* Item name */}
              <span
                className={`min-w-0 flex-1 truncate font-medium ${
                  item.equipped ? 'text-[var(--color-text)]' : 'text-[var(--color-text-muted)]'
                }`}
                title={item.notes ?? displayName}
              >
                {displayName}
              </span>

              {/* Attuned badge */}
              {item.attuned && (
                <span className="shrink-0 rounded bg-violet-900 bg-opacity-50 px-1 text-[8px] font-semibold text-violet-300">
                  Att
                </span>
              )}

              {/* Quantity — click to edit if writable */}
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
                    } else if (e.key === 'Escape') {
                      setEditingQtyId(null);
                    }
                  }}
                  className="w-10 rounded border border-[var(--color-primary)] bg-[var(--color-bg)] px-1 py-0.5 text-center text-[10px] text-[var(--color-text)] focus:outline-none"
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
                  className={`shrink-0 text-[var(--color-text-muted)] ${
                    onUpdateItem
                      ? 'cursor-pointer hover:text-[var(--color-text)]'
                      : 'cursor-default'
                  } disabled:opacity-50`}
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
                  className="shrink-0 rounded px-1 py-0.5 text-[8px] text-[var(--color-text-muted)] hover:bg-red-900 hover:bg-opacity-40 hover:text-red-400 disabled:cursor-not-allowed disabled:opacity-50"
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
        <div className="rounded border border-[var(--color-border)] bg-[var(--color-bg)] p-2 space-y-1.5">
          <p className="text-[9px] uppercase tracking-widest text-[var(--color-text-muted)]">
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
            className="w-full rounded border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1 text-[10px] text-[var(--color-text)] placeholder-[var(--color-text-muted)] focus:border-[var(--color-primary)] focus:outline-none"
          />
          <div className="flex items-center gap-1.5">
            <label className="text-[9px] text-[var(--color-text-muted)]">Qty</label>
            <input
              type="number"
              min={1}
              value={qty}
              onChange={(e) => setQty(Math.max(1, parseInt(e.target.value, 10) || 1))}
              className="w-14 rounded border border-[var(--color-border)] bg-[var(--color-bg)] px-1 py-0.5 text-center text-[10px] text-[var(--color-text)] focus:border-[var(--color-primary)] focus:outline-none"
            />
          </div>
          <div className="flex gap-1.5">
            <button
              type="button"
              disabled={disabled || !name.trim()}
              onClick={handleSubmit}
              className="flex-1 rounded bg-[var(--color-primary)] bg-opacity-80 px-2 py-0.5 text-[9px] font-semibold text-white hover:bg-opacity-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Add
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded border border-[var(--color-border)] px-2 py-0.5 text-[9px] text-[var(--color-text-muted)] hover:bg-[var(--color-surface-alt)]"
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
          className="flex w-full items-center gap-1 rounded border border-dashed border-[var(--color-border)] px-2 py-1 text-[9px] text-[var(--color-text-muted)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] disabled:cursor-not-allowed disabled:opacity-50"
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
        <div className="mb-1 text-[9px] uppercase tracking-widest text-[var(--color-text-muted)]">
          Currency
        </div>
        {currencies ? (
          onCurrencyChange ? (
            <CurrencyEditor currencies={currencies} onSave={onCurrencyChange} disabled={disabled} />
          ) : (
            <CurrencyDisplay currencies={currencies} />
          )
        ) : (
          <p className="text-[10px] italic text-[var(--color-text-muted)]">No currency data.</p>
        )}
      </div>

      {/* Divider */}
      <div className="border-t border-[var(--color-border)] border-opacity-50" />

      {/* Items section */}
      <div>
        <div className="mb-1 flex items-center justify-between text-[9px] uppercase tracking-widest text-[var(--color-text-muted)]">
          <span>All Items ({items.length})</span>
          {isOwner && (
            <span className="text-[8px] opacity-50">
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
          <div className="border-t border-[var(--color-border)] border-opacity-50" />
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
}: GameplayHudProps) {
  const [collapsed, setCollapsed] = useState(true);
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
        <div className="h-12 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] bg-opacity-80" />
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

  return (
    <div className="absolute right-3 top-3 z-20 w-[320px] max-w-[calc(100vw-1.5rem)]">
      {collapsed ? (
        // ── Micro-bar ──────────────────────────────────────────────────────
        <MicroBar character={character} classes={classes} onExpand={() => setCollapsed(false)} />
      ) : (
        // ── Expanded HUD ──────────────────────────────────────────────────
        <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] bg-opacity-97 shadow-2xl backdrop-blur-sm">
          {/* Header row */}
          <div
            className="flex cursor-pointer items-center justify-between rounded-t-lg border-b border-[var(--color-border)] px-3 py-2 hover:bg-[var(--color-surface-alt)]"
            onClick={handleCollapse}
            role="button"
            aria-label="Collapse character HUD"
          >
            <span className="text-[9px] font-semibold uppercase tracking-widest text-[var(--color-primary)]">
              {showInventory
                ? '🎒 Inventory'
                : isDm
                  ? '👁 Inspecting Character'
                  : '⚔ Character HUD'}
            </span>
            <div className="flex items-center gap-2">
              {isMutating && (
                <span
                  className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--color-primary)]"
                  title="Saving…"
                />
              )}
              {showInventory ? (
                // Back button to return to standard expanded view
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowInventory(false);
                  }}
                  className="rounded border border-[var(--color-border)] px-1.5 py-0.5 text-[9px] text-[var(--color-text-muted)] hover:bg-[var(--color-surface-alt)] hover:text-[var(--color-text)]"
                  aria-label="Back to character HUD"
                >
                  ← Back
                </button>
              ) : (
                <span className="text-[10px] text-[var(--color-text-muted)]">▼ collapse</span>
              )}
              {isDm && onClose && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onClose();
                  }}
                  className="rounded px-1.5 py-0.5 text-[10px] text-[var(--color-text-muted)] hover:bg-red-900 hover:bg-opacity-40 hover:text-red-400"
                  aria-label="Close HUD"
                >
                  ✕
                </button>
              )}
            </div>
          </div>

          {/* Body */}
          <div className="flex max-h-[70vh] flex-col gap-2.5 overflow-y-auto p-3">
            {showInventory ? (
              // ── Inventory panel view ─────────────────────────────────────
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
              // ── Standard expanded view ───────────────────────────────────
              <>
                {/* Identity */}
                <IdentityStrip character={character} classes={classes} isDm={isDm} />

                {/* Vitals */}
                <VitalsBar
                  character={character}
                  onRollInitiative={onRollInitiative}
                  onRollDice={onRollDice}
                />

                {/* Ability mods */}
                {abilityScores && (
                  <AbilityModBadges abilityScores={abilityScores} onRollDice={onRollDice} />
                )}

                {/* Skills */}
                {abilityScores && (
                  <SkillsList
                    abilityScores={abilityScores}
                    skills={skills}
                    proficiencyBonus={character.proficiencyBonus ?? 2}
                    onRollDice={onRollDice}
                  />
                )}

                {/* ── Equipment section ──────────────────────────────────── */}
                {(hasEquipped || hasInventoryData) && (
                  <>
                    <div className="border-t border-[var(--color-border)] border-opacity-50" />
                    <div className="flex items-center justify-between">
                      {hasEquipped ? (
                        <EquippedItemsList items={items} />
                      ) : (
                        <span className="text-[10px] italic text-[var(--color-text-muted)]">
                          No equipped items
                        </span>
                      )}
                      {/* Inventory toggle button */}
                      {hasInventoryData && (
                        <button
                          type="button"
                          onClick={() => setShowInventory(true)}
                          className="ml-2 shrink-0 rounded border border-[var(--color-border)] px-2 py-0.5 text-[9px] font-medium text-[var(--color-text-muted)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] transition"
                          title="Open full inventory"
                        >
                          🎒 Inventory
                        </button>
                      )}
                    </div>
                  </>
                )}

                {/* ── Combat section ─────────────────────────────────────── */}
                {hasCombatData && (
                  <div className="border-t border-[var(--color-border)] border-opacity-50" />
                )}

                {/* Attacks */}
                {attacks.length > 0 && <AttacksList attacks={attacks} />}

                {/* Spell slots — interactive when callback is supplied */}
                {spellSlots.length > 0 && (
                  <SpellSlotsDisplay
                    spellSlots={spellSlots}
                    onSpellSlotChange={onSpellSlotChange}
                    disabled={isMutating}
                  />
                )}

                {/* Resources — interactive when callback is supplied */}
                {resources.length > 0 && (
                  <ResourceTracker
                    resources={resources}
                    onResourceChange={onResourceChange}
                    disabled={isMutating}
                  />
                )}

                {/* ── Prepared spells section ────────────────────────────── */}
                {hasPreparedSpells && (
                  <>
                    <div className="border-t border-[var(--color-border)] border-opacity-50" />
                    <PreparedSpellsList
                      spells={spells}
                      srdSpellMap={srdSpellMap}
                      spellSlots={spellSlots}
                      onCastSpell={onCastSpell}
                      disabled={isMutating}
                    />
                  </>
                )}

                {/* ── Rest actions section ───────────────────────────────── */}
                {hasRestActions && (
                  <>
                    <div className="border-t border-[var(--color-border)] border-opacity-50" />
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
