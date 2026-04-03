// ---------------------------------------------------------------------------
// GameplayHud — Compact, always-visible gameplay overlay — Phase A + B + C
//
// Anchored bottom-left above the SessionDock.
// Shows identity strip, HP/THP bar, AC, speed, ability modifier badges,
// attack quick-list, spell-slot pips, prepared spells list, equipped items,
// and class resource pips.
// Collapsible to a micro-bar (portrait + HP + AC inline).
//
// Role behaviour:
//   Player  — auto-visible once `activeCharacterId` resolves; dismissible
//              to micro-bar but never fully hidden while a character is active.
//   DM      — renders only when `activeCharacterId` is non-null (i.e. DM has
//              selected a character via token click or party row); closable
//              (sets `activeCharacterId` to null via `onClose`).
// ---------------------------------------------------------------------------

import { useState } from 'react';
import type {
  Character,
  CharacterAbilityScores,
  CharacterClass,
  CharacterAttack,
  CharacterSpellSlot,
  CharacterResource,
  CharacterSpell,
  CharacterItem,
  SrdSpell,
} from '../../types';
import { ABILITY_NAMES, ABILITY_ABBREVIATIONS, abilityModifier } from '@baldur/shared';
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
  /** Whether the current user is the DM — adjusts label and close behaviour. */
  isDm?: boolean;
  /** Called when the DM closes the HUD (clears active character selection). */
  onClose?: () => void;
  /** Whether the HUD is loading data. */
  isLoading?: boolean;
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
        <span className="text-[8px] uppercase tracking-wide text-[var(--color-text-muted)]">AC</span>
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
function VitalsBar({ character }: { character: Character }) {
  const pct = hpPercent(character.hitPointsCurrent, character.hitPointsMax);
  const walkSpeed = character.speed?.walk ?? 30;

  return (
    <div className="space-y-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-bg)] bg-opacity-50 px-2.5 py-2">
      {/* HP row */}
      <div className="flex items-center gap-2">
        <span className="w-5 text-[9px] uppercase tracking-wide text-[var(--color-text-muted)]">HP</span>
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
            <span className="text-[8px] uppercase tracking-wide text-[var(--color-text-muted)]">AC</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 rounded border border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-1">
          <span className="text-base leading-none">💨</span>
          <div className="flex flex-col">
            <span className="text-sm font-bold leading-none text-[var(--color-text)]">
              {walkSpeed}ft
            </span>
            <span className="text-[8px] uppercase tracking-wide text-[var(--color-text-muted)]">Speed</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 rounded border border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-1">
          <span className="text-base leading-none">⚡</span>
          <div className="flex flex-col">
            <span className="text-sm font-bold leading-none text-[var(--color-text)]">
              {formatModifier(character.initiativeBonus ?? 0)}
            </span>
            <span className="text-[8px] uppercase tracking-wide text-[var(--color-text-muted)]">Init</span>
          </div>
        </div>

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
function AbilityModBadges({ abilityScores }: { abilityScores: CharacterAbilityScores }) {
  return (
    <div className="flex gap-1.5">
      {ABILITY_NAMES.map((ability) => {
        const score = abilityScores[ability];
        const mod = abilityModifier(score);
        const abbr = ABILITY_ABBREVIATIONS[ability];
        return (
          <div
            key={ability}
            title={`${ability.charAt(0).toUpperCase() + ability.slice(1)}: ${score}`}
            className="flex flex-1 flex-col items-center rounded border border-[var(--color-border)] bg-[var(--color-bg)] py-1"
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
          </div>
        );
      })}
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
              [
                atk.attackType,
                atk.reachRange,
                atk.damageType,
                atk.notes,
              ]
                .filter(Boolean)
                .join(' · ') || undefined
            }
          >
            <span className="truncate font-medium text-[var(--color-text)]">{atk.name}</span>
            <div className="ml-2 flex shrink-0 items-center gap-1.5 text-[var(--color-text-muted)]">
              {atk.damageDice && (
                <span className="text-amber-400">{atk.damageDice}</span>
              )}
              {atk.damageType && (
                <span className="text-[9px] opacity-70">{atk.damageType}</span>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Spell slot pips grouped by level. */
function SpellSlotsDisplay({ spellSlots }: { spellSlots: CharacterSpellSlot[] }) {
  // Only show levels with at least 1 total slot
  const activeSlots = spellSlots.filter((s) => s.total > 0);
  if (activeSlots.length === 0) return null;

  return (
    <div>
      <div className="mb-1 text-[9px] uppercase tracking-widest text-[var(--color-text-muted)]">
        Spell Slots
      </div>
      <div className="flex flex-wrap gap-1">
        {activeSlots.map((slot) => {
          const remaining = slot.total - slot.used;
          return (
            <div key={slot.slotLevel} className="flex items-center gap-0.5">
              <span className="text-[9px] text-[var(--color-text-muted)]">
                {slot.slotLevel}
              </span>
              {Array.from({ length: slot.total }).map((_, i) => (
                <span
                  key={i}
                  className={`inline-block h-2.5 w-2.5 rounded-full border ${
                    i < remaining
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary)] bg-opacity-70'
                      : 'border-[var(--color-border)] bg-transparent'
                  }`}
                  title={`Level ${slot.slotLevel}: ${remaining}/${slot.total}`}
                />
              ))}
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
 * Shows name, school abbreviation, concentration (C) and ritual (R) tags.
 * Read-only — no casting actions.
 */
function PreparedSpellsList({
  spells,
  srdSpellMap,
}: {
  spells: CharacterSpell[];
  srdSpellMap: Record<string, SrdSpell>;
}) {
  // Filter to actionable spells only: prepared, known, or always-prepared
  const active = spells.filter(
    (s) => s.prepared || s.known || s.alwaysPrepared,
  );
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

  return (
    <div>
      <div className="mb-1 text-[9px] uppercase tracking-widest text-[var(--color-text-muted)]">
        Spells
      </div>
      <div className="max-h-[140px] space-y-1 overflow-y-auto">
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
              return (
                <div
                  key={spell.id}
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
                  </div>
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

/** Class resource pips (Ki, Rage, Bardic Inspiration, etc.). */
function ResourceTracker({ resources }: { resources: CharacterResource[] }) {
  if (resources.length === 0) return null;

  return (
    <div>
      <div className="mb-1 text-[9px] uppercase tracking-widest text-[var(--color-text-muted)]">
        Resources
      </div>
      <div className="flex flex-wrap gap-2">
        {resources.map((res) => (
          <div key={res.id} className="flex items-center gap-1">
            <span className="text-[10px] text-[var(--color-text-muted)]">{res.name}</span>
            <div className="flex gap-0.5">
              {Array.from({ length: Math.min(res.max, 10) }).map((_, i) => (
                <span
                  key={i}
                  className={`inline-block h-2.5 w-2.5 rounded-sm border ${
                    i < res.current
                      ? 'border-amber-500 bg-amber-500 bg-opacity-70'
                      : 'border-[var(--color-border)] bg-transparent'
                  }`}
                  title={`${res.name}: ${res.current}/${res.max}`}
                />
              ))}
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

// ── Main component ────────────────────────────────────────────────────────────

/**
 * Compact gameplay HUD overlay anchored to bottom-left above the SessionDock.
 *
 * Collapsed state (micro-bar): portrait initial + name + HP bar + AC.
 * Expanded state: identity strip, vitals bar, ability mod badges,
 *                 attack quick-list, spell slot pips, prepared spells list,
 *                 equipped items strip, resource pips.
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
  srdSpellMap = {},
  isDm = false,
  onClose,
  isLoading = false,
}: GameplayHudProps) {
  const [collapsed, setCollapsed] = useState(true);

  // DM: don't render at all when there is no active character
  if (!isDm && !character && !isLoading) return null;
  if (isDm && !character && !isLoading) return null;

  // Loading skeleton
  if (isLoading) {
    return (
      <div className="pointer-events-none absolute bottom-14 left-3 z-20 w-[320px] animate-pulse">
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

  return (
    <div className="absolute bottom-14 left-3 z-20 w-[320px] max-w-[calc(100vw-1.5rem)]">
      {collapsed ? (
        // ── Micro-bar ──────────────────────────────────────────────────────
        <MicroBar
          character={character}
          classes={classes}
          onExpand={() => setCollapsed(false)}
        />
      ) : (
        // ── Expanded HUD ──────────────────────────────────────────────────
        <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] bg-opacity-97 shadow-2xl backdrop-blur-sm">
          {/* Header row */}
          <div
            className="flex cursor-pointer items-center justify-between rounded-t-lg border-b border-[var(--color-border)] px-3 py-2 hover:bg-[var(--color-surface-alt)]"
            onClick={() => setCollapsed(true)}
            role="button"
            aria-label="Collapse character HUD"
          >
            <span className="text-[9px] font-semibold uppercase tracking-widest text-[var(--color-primary)]">
              {isDm ? '👁 Inspecting Character' : '⚔ Character HUD'}
            </span>
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-[var(--color-text-muted)]">▼ collapse</span>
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
            {/* Identity */}
            <IdentityStrip character={character} classes={classes} isDm={isDm} />

            {/* Vitals */}
            <VitalsBar character={character} />

            {/* Ability mods */}
            {abilityScores && <AbilityModBadges abilityScores={abilityScores} />}

            {/* ── Equipment section ───────────────────────────────────────── */}
            {hasEquipped && (
              <>
                <div className="border-t border-[var(--color-border)] border-opacity-50" />
                <EquippedItemsList items={items} />
              </>
            )}

            {/* ── Combat section ──────────────────────────────────────────── */}
            {hasCombatData && (
              <div className="border-t border-[var(--color-border)] border-opacity-50" />
            )}

            {/* Attacks */}
            {attacks.length > 0 && <AttacksList attacks={attacks} />}

            {/* Spell slots */}
            {spellSlots.length > 0 && <SpellSlotsDisplay spellSlots={spellSlots} />}

            {/* Resources */}
            {resources.length > 0 && <ResourceTracker resources={resources} />}

            {/* ── Prepared spells section ─────────────────────────────────── */}
            {hasPreparedSpells && (
              <>
                <div className="border-t border-[var(--color-border)] border-opacity-50" />
                <PreparedSpellsList spells={spells} srdSpellMap={srdSpellMap} />
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
