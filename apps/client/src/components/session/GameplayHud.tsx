// ---------------------------------------------------------------------------
// GameplayHud — Compact, tabbed gameplay overlay
//
// Collapsed → micro-bar (portrait + name + HP + AC, click to expand).
// Expanded  → tabbed panel: Vitals | Combat | Spells | Skills | Inventory
//
// Visual: dark-fantasy glassmorphism — clean, minimal, no inline style hacks.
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
  CharacterFeature,
  ActionType,
  UpdateCurrenciesInput,
  AddItemInput,
  UpdateItemInput,
  CreateAttackInput,
  CreateFeatureInput,
  CreateResourceInput,
  AddSpellInput,
  SrdSpell,
} from '../../types';
import { ImportJsonButton, ImportJsonModal } from './ImportJsonModal';
import type { ImportTarget } from './ImportJsonModal';
import {
  ABILITY_NAMES,
  ABILITY_ABBREVIATIONS,
  abilityModifier,
  spellAttackBonus,
  spellSaveDC,
  SKILL_NAMES,
  SKILL_ABILITY,
  skillBonus,
} from '@nomenomen/shared';
import { formatModifier } from '../../utils/format';

// ── Types ─────────────────────────────────────────────────────────────────────

export interface GameplayHudProps {
  character?: Character;
  abilityScores?: CharacterAbilityScores;
  classes?: CharacterClass[];
  attacks?: CharacterAttack[];
  spellSlots?: CharacterSpellSlot[];
  resources?: CharacterResource[];
  spells?: CharacterSpell[];
  items?: CharacterItem[];
  srdSpellMap?: Record<string, SrdSpell>;
  skills?: CharacterSkill[];
  /** Combat-relevant features (class features, feats with action types) */
  features?: CharacterFeature[];
  isDm?: boolean;
  onClose?: () => void;
  isLoading?: boolean;
  onRollDice?: (notation: string, label: string) => void;
  onRollInitiative?: () => void;
  onHpChange?: (current: number, temp: number) => void;
  onSpellSlotChange?: (slotLevel: number, newUsed: number) => void;
  onResourceChange?: (resourceId: string, newCurrent: number) => void;
  onCastSpell?: (spellId: string, slotLevel: number) => void;
  onFeatureUse?: (featureId: string) => void;
  onShortRest?: () => void;
  onLongRest?: () => void;
  isMutating?: boolean;
  currencies?: CharacterCurrencies;
  onCurrencyChange?: (input: UpdateCurrenciesInput) => void;
  onAddItem?: (input: AddItemInput) => void;
  onUpdateItem?: (itemId: string, input: UpdateItemInput) => void;
  onDeleteItem?: (itemId: string) => void;
  /** Current vision radius of the player's map token in feet. */
  visionRange?: number;
  /** Called when the player/DM changes the vision range. Receives new value in feet. */
  onVisionChange?: (newFeet: number) => void;
  /** Called when the player toggles heroic inspiration. */
  onHeroicInspirationToggle?: () => void;
  // ── Bulk import callbacks (5e.tools JSON paste) ──
  onImportSpells?: (items: AddSpellInput[]) => Promise<void> | void;
  onImportItems?: (items: AddItemInput[]) => Promise<void> | void;
  onImportAttacks?: (items: CreateAttackInput[]) => Promise<void> | void;
  onImportFeatures?: (items: CreateFeatureInput[]) => Promise<void> | void;
  onImportResources?: (items: CreateResourceInput[]) => Promise<void> | void;
}

// ── Tab type ──────────────────────────────────────────────────────────────────

type HudTab = 'vitals' | 'combat' | 'spells' | 'skills' | 'inventory';

// ── Constants ─────────────────────────────────────────────────────────────────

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
  'Eldritch Knight': 'intelligence',
  'Arcane Trickster': 'intelligence',
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function hpPercent(current: number, max: number): number {
  if (max <= 0) return 0;
  return Math.min(100, Math.max(0, (current / max) * 100));
}

function hpBarClass(pct: number): string {
  if (pct > 60) return 'hud-hp--high';
  if (pct > 30) return 'hud-hp--mid';
  return 'hud-hp--low';
}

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

type AbilityScoreKey =
  | 'strength'
  | 'dexterity'
  | 'constitution'
  | 'intelligence'
  | 'wisdom'
  | 'charisma';

const ABILITY_KEY_MAP: Record<string, AbilityScoreKey> = {
  str: 'strength',
  dex: 'dexterity',
  con: 'constitution',
  int: 'intelligence',
  wis: 'wisdom',
  cha: 'charisma',
  strength: 'strength',
  dexterity: 'dexterity',
  constitution: 'constitution',
  intelligence: 'intelligence',
  wisdom: 'wisdom',
  charisma: 'charisma',
};

/** Roll mode for attack/ability checks. */
type RollMode = 'normal' | 'advantage' | 'disadvantage';

/**
 * Build a dice notation string for a to-hit roll, applying advantage/disadvantage.
 * Advantage = 2d20kh1 (keep highest), disadvantage = 2d20kl1 (keep lowest).
 */
function buildToHitNotation(bonus: number, mode: RollMode): string {
  const bonusPart = bonus >= 0 ? `+${bonus}` : `${bonus}`;
  if (mode === 'advantage') return bonus !== 0 ? `2d20kh1${bonusPart}` : '2d20kh1';
  if (mode === 'disadvantage') return bonus !== 0 ? `2d20kl1${bonusPart}` : '2d20kl1';
  return bonus !== 0 ? `1d20${bonusPart}` : '1d20';
}

function attackToHitNotation(
  atk: CharacterAttack,
  scores: CharacterAbilityScores,
  prof: number,
  mode: RollMode = 'normal',
): string {
  const key = ABILITY_KEY_MAP[atk.ability ?? 'str'] ?? 'strength';
  const mod = abilityModifier(scores[key] ?? 10);
  const total = mod + (atk.proficient ? prof : 0) + (atk.magicBonus ?? 0);
  return buildToHitNotation(total, mode);
}

function attackDamageNotation(atk: CharacterAttack, scores: CharacterAbilityScores): string | null {
  if (!atk.damageDice) return null;
  let mod = atk.magicBonus ?? 0;
  const raw = atk.damageAbility ?? 'none';
  if (raw !== 'none') {
    const key = ABILITY_KEY_MAP[raw] ?? 'strength';
    mod += abilityModifier(scores[key] ?? 10);
  }
  if (mod === 0) return atk.damageDice;
  return mod > 0 ? `${atk.damageDice}+${mod}` : `${atk.damageDice}${mod}`;
}

function spellDamageNotation(
  srd: SrdSpell,
  scores?: CharacterAbilityScores,
  castingAbility?: string,
): string | null {
  if (!srd.damage) return null;
  if (srd.attackType && castingAbility && scores) {
    const key = ABILITY_KEY_MAP[castingAbility];
    if (key) {
      const mod = abilityModifier(scores[key] ?? 10);
      if (mod !== 0) return mod > 0 ? `${srd.damage}+${mod}` : `${srd.damage}${mod}`;
    }
  }
  return srd.damage;
}

// ── Micro SVG icons ───────────────────────────────────────────────────────────

function IconD20({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden>
      <polygon
        points="10,1 18,6 18,14 10,19 2,14 2,6"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
        fill="none"
      />
      <polygon points="10,4 15,7 15,13 10,16 5,13 5,7" fill="currentColor" opacity="0.12" />
      <line x1="10" y1="1" x2="10" y2="4" stroke="currentColor" strokeWidth="1" />
      <line x1="18" y1="6" x2="15" y2="7" stroke="currentColor" strokeWidth="1" />
      <line x1="18" y1="14" x2="15" y2="13" stroke="currentColor" strokeWidth="1" />
      <line x1="10" y1="19" x2="10" y2="16" stroke="currentColor" strokeWidth="1" />
      <line x1="2" y1="14" x2="5" y2="13" stroke="currentColor" strokeWidth="1" />
      <line x1="2" y1="6" x2="5" y2="7" stroke="currentColor" strokeWidth="1" />
    </svg>
  );
}

function IconSword({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden>
      <path d="M3 13L12 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path
        d="M10 2L14 6L12 4L10 2Z"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinejoin="round"
        fill="currentColor"
        opacity="0.6"
      />
      <path d="M3 13L2 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path
        d="M6 11L4 13"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        opacity="0.5"
      />
    </svg>
  );
}

function IconShield({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 18" fill="none" aria-hidden>
      <path
        d="M8 1L1 4V9C1 13.4 4.1 16.7 8 18C11.9 16.7 15 13.4 15 9V4L8 1Z"
        fill="currentColor"
        opacity="0.12"
        stroke="currentColor"
        strokeWidth="1.2"
      />
    </svg>
  );
}

function IconBolt({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 14 18" fill="none" aria-hidden>
      <path
        d="M8 1L1 10H7L6 17L13 8H7L8 1Z"
        stroke="currentColor"
        strokeWidth="1.2"
        fill="currentColor"
        opacity="0.15"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconChevronDown({ size = 10 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 10 6" fill="none" aria-hidden>
      <path
        d="M1 1L5 5L9 1"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconChevronUp({ size = 10 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 10 6" fill="none" aria-hidden>
      <path
        d="M9 5L5 1L1 5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconX({ size = 10 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 10 10" fill="none" aria-hidden>
      <path d="M1 1L9 9M9 1L1 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function IconConcentration({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden>
      <circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeWidth="1.2" fill="currentColor" opacity="0.08" />
      <circle cx="8" cy="8" r="3" stroke="currentColor" strokeWidth="1.2" fill="currentColor" opacity="0.15" />
      <line x1="8" y1="1" x2="8" y2="3.5" stroke="currentColor" strokeWidth="1" strokeLinecap="round" />
      <line x1="8" y1="12.5" x2="8" y2="15" stroke="currentColor" strokeWidth="1" strokeLinecap="round" />
      <line x1="1" y1="8" x2="3.5" y2="8" stroke="currentColor" strokeWidth="1" strokeLinecap="round" />
      <line x1="12.5" y1="8" x2="15" y2="8" stroke="currentColor" strokeWidth="1" strokeLinecap="round" />
    </svg>
  );
}



function IconEye({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 14" fill="none" aria-hidden>
      <path
        d="M1 7C1 7 4 1 10 1C16 1 19 7 19 7C19 7 16 13 10 13C4 13 1 7 1 7Z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
        fill="currentColor"
        opacity="0.1"
      />
      <circle
        cx="10"
        cy="7"
        r="2.5"
        stroke="currentColor"
        strokeWidth="1.4"
        fill="currentColor"
        opacity="0.2"
      />
    </svg>
  );
}

// ── Section label ─────────────────────────────────────────────────────────────

function SectionLabel({ children }: { children: React.ReactNode }) {
  return <p className="hud-section-label">{children}</p>;
}

// ── Divider ───────────────────────────────────────────────────────────────────

function Divider() {
  return <div className="hud-divider" />;
}

// ── Tab Bar ───────────────────────────────────────────────────────────────────

interface TabConfig {
  id: HudTab;
  label: string;
  show: boolean;
}

function TabBar({
  tabs,
  active,
  onChange,
}: {
  tabs: TabConfig[];
  active: HudTab;
  onChange: (t: HudTab) => void;
}) {
  const visible = tabs.filter((t) => t.show);
  return (
    <div className="hud-tab-bar">
      {visible.map((t) => (
        <button
          key={t.id}
          type="button"
          onClick={() => onChange(t.id)}
          className={`hud-tab ${active === t.id ? 'hud-tab--active' : ''}`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

// ── MicroBar ──────────────────────────────────────────────────────────────────

function buildClassLabel(classes?: CharacterClass[]): string {
  if (!classes || classes.length === 0) return '';
  if (classes.length === 1) {
    const cls = classes[0]!;
    return `${cls.className} ${cls.level}`;
  }
  // Multiclass: show "Fighter 3 / Wizard 2"
  return classes.map((c) => `${c.className} ${c.level}`).join(' / ');
}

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
  const classLabel = buildClassLabel(classes);

  return (
    <button onClick={onExpand} className="hud-micro" aria-label="Expand character HUD">
      {/* Portrait */}
      <div className="hud-portrait hud-portrait--sm">
        {character.portraitUrl ? (
          <img
            src={character.portraitUrl}
            alt={character.name}
            className="h-full w-full rounded-full object-cover"
          />
        ) : (
          <span>{character.name.charAt(0).toUpperCase()}</span>
        )}
      </div>

      {/* Name + class + HP */}
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-1.5">
          <span className="hud-micro-name truncate">{character.name}</span>
          {classLabel && <span className="hud-micro-class">{classLabel}</span>}
        </div>
        <div className="mt-1 flex items-center gap-2">
          <div className="hud-hp-track flex-1">
            <div className={`hud-hp-fill ${hpBarClass(pct)}`} style={{ width: `${pct}%` }} />
          </div>
          <span className="hud-micro-hp">
            {character.hitPointsCurrent}/{character.hitPointsMax}
          </span>
        </div>
      </div>

      {/* AC */}
      <div className="hud-stat-chip">
        <span className="hud-stat-chip-value">{character.armorClass}</span>
        <span className="hud-stat-chip-label">AC</span>
      </div>

      {/* Heroic Inspiration indicator */}
      {character.heroicInspiration && (
        <span className="hud-micro-inspiration" title="Heroic Inspiration active">
          ★
        </span>
      )}

      <span className="hud-micro-chevron">
        <IconChevronDown size={9} />
      </span>
    </button>
  );
}

// ── Identity strip ────────────────────────────────────────────────────────────

function IdentityStrip({
  character,
  classes,
  isDm,
}: {
  character: Character;
  classes?: CharacterClass[];
  isDm?: boolean;
}) {
  // Build class label — show full multiclass breakdown if applicable
  let classLabel: string;
  if (!classes || classes.length === 0) {
    classLabel = '—';
  } else if (classes.length === 1) {
    const cls = classes[0]!;
    classLabel = `${cls.className}${cls.subclassName ? ` (${cls.subclassName})` : ''} ${cls.level}`;
  } else {
    // Multiclass: "Fighter 3 / Wizard 2"
    classLabel = classes.map((c) => `${c.className} ${c.level}`).join(' / ');
  }

  return (
    <div className="hud-identity">
      <div className="hud-portrait">
        {character.portraitUrl ? (
          <img
            src={character.portraitUrl}
            alt={character.name}
            className="h-full w-full rounded-full object-cover"
          />
        ) : (
          <span>{character.name.charAt(0).toUpperCase()}</span>
        )}
      </div>
      <div className="min-w-0 flex-1">
        {isDm && <p className="hud-inspecting-label">Inspecting</p>}
        <p className="hud-character-name truncate">{character.name}</p>
        <p className="hud-character-sub">
          {[character.race, classLabel].filter(Boolean).join(' · ')}
        </p>
      </div>
    </div>
  );
}

// ── Vision Range Control ───────────────────────────────────────────────────────

/** D&D 5e standard vision presets in feet. */
const VISION_PRESETS = [30, 60, 120] as const;

function VisionRangeControl({
  visionRange,
  onVisionChange,
  disabled,
}: {
  visionRange: number;
  onVisionChange?: (feet: number) => void;
  disabled?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const canEdit = !!onVisionChange;

  const startEdit = () => {
    if (!canEdit) return;
    setDraft(String(visionRange));
    setEditing(true);
    setTimeout(() => inputRef.current?.select(), 0);
  };

  const commit = () => {
    const v = parseInt(draft, 10);
    if (!isNaN(v) && v > 0 && v !== visionRange) {
      // Snap to nearest 5 ft (D&D grid unit)
      onVisionChange!(Math.round(v / 5) * 5);
    }
    setEditing(false);
  };

  return (
    <div className="hud-vision-block">
      <div className="hud-vision-header">
        <span className="hud-section-label">Vision</span>
        {canEdit && !editing && (
          <button
            type="button"
            disabled={disabled}
            onClick={startEdit}
            className="hud-btn hud-btn--ghost hud-btn--xs"
          >
            Edit
          </button>
        )}
      </div>

      {editing ? (
        <div className="hud-vision-edit">
          <input
            ref={inputRef}
            type="number"
            min={5}
            max={600}
            step={5}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commit();
              if (e.key === 'Escape') setEditing(false);
            }}
            className="hud-vision-input"
          />
          <span className="hud-vision-unit">ft</span>
          <div className="hud-vision-presets">
            {VISION_PRESETS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => {
                  onVisionChange!(p);
                  setEditing(false);
                }}
                className={`hud-btn hud-btn--xs ${visionRange === p ? 'hud-btn--primary' : 'hud-btn--ghost'}`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="hud-vision-display">
          <button
            type="button"
            onClick={canEdit ? startEdit : undefined}
            disabled={disabled || !canEdit}
            className={`hud-vision-value ${canEdit ? 'hud-vision-value--editable' : ''}`}
            title={canEdit ? 'Click to change vision range' : undefined}
          >
            <IconEye size={11} />
            <span>{visionRange} ft</span>
          </button>
          <span className="hud-vision-hint">
            {visionRange <= 30
              ? 'Normal'
              : visionRange <= 60
                ? 'Darkvision'
                : 'Superior Darkvision'}
          </span>
        </div>
      )}
    </div>
  );
}

// ── Vitals Tab ────────────────────────────────────────────────────────────────

function VitalsTab({
  character,
  onRollDice,
  onRollInitiative,
  onHpChange,
  onShortRest,
  onLongRest,
  isMutating,
  visionRange,
  onVisionChange,
}: {
  character: Character;
  onRollDice?: (notation: string, label: string) => void;
  onRollInitiative?: () => void;
  onHpChange?: (current: number, temp: number) => void;
  onShortRest?: () => void;
  onLongRest?: () => void;
  isMutating?: boolean;
  visionRange?: number;
  onVisionChange?: (newFeet: number) => void;
}) {
  const pct = hpPercent(character.hitPointsCurrent, character.hitPointsMax);
  const walkSpeed = character.speed?.walk ?? 30;

  const [editingHp, setEditingHp] = useState(false);
  const [hpDraft, setHpDraft] = useState('');
  const [editingTemp, setEditingTemp] = useState(false);
  const [tempDraft, setTempDraft] = useState('');
  const hpInputRef = useRef<HTMLInputElement>(null);
  const tempInputRef = useRef<HTMLInputElement>(null);

  const [confirm, setConfirm] = useState<'short' | 'long' | null>(null);

  const startHp = useCallback(() => {
    if (!onHpChange) return;
    setHpDraft(String(character.hitPointsCurrent));
    setEditingHp(true);
    setTimeout(() => hpInputRef.current?.select(), 0);
  }, [onHpChange, character.hitPointsCurrent]);

  const commitHp = useCallback(() => {
    const v = parseInt(hpDraft, 10);
    const next = isNaN(v)
      ? character.hitPointsCurrent
      : Math.max(0, Math.min(v, character.hitPointsMax));
    onHpChange?.(next, character.hitPointsTemp);
    setEditingHp(false);
  }, [hpDraft, character, onHpChange]);

  const startTemp = useCallback(() => {
    if (!onHpChange) return;
    setTempDraft(String(character.hitPointsTemp));
    setEditingTemp(true);
    setTimeout(() => tempInputRef.current?.select(), 0);
  }, [onHpChange, character.hitPointsTemp]);

  const commitTemp = useCallback(() => {
    const v = parseInt(tempDraft, 10);
    const next = isNaN(v) ? 0 : Math.max(0, v);
    onHpChange?.(character.hitPointsCurrent, next);
    setEditingTemp(false);
  }, [tempDraft, character, onHpChange]);

  const handleInit = () => {
    const bonus = character.initiativeBonus ?? 0;
    const n = bonus >= 0 ? `1d20+${bonus}` : `1d20${bonus}`;
    onRollDice?.(n, 'Initiative');
    onRollInitiative?.();
  };

  const hasRest = !!(onShortRest || onLongRest);

  return (
    <div className="hud-tab-content">
      {/* HP block */}
      <div className="hud-hp-block">
        <div className="hud-hp-row">
          {/* Current / Max */}
          <div className="hud-hp-values">
            {editingHp ? (
              <input
                ref={hpInputRef}
                type="number"
                value={hpDraft}
                onChange={(e) => setHpDraft(e.target.value)}
                onBlur={commitHp}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitHp();
                  if (e.key === 'Escape') setEditingHp(false);
                }}
                className="hud-hp-input"
              />
            ) : (
              <button
                type="button"
                onClick={onHpChange ? startHp : undefined}
                className={`hud-hp-current ${onHpChange ? 'hud-hp-current--editable' : ''}`}
                title={onHpChange ? 'Click to edit HP' : undefined}
              >
                {character.hitPointsCurrent}
              </button>
            )}
            <span className="hud-hp-sep">/ {character.hitPointsMax}</span>
            {character.hitPointsTemp > 0 && !editingTemp && (
              <button
                type="button"
                onClick={onHpChange ? startTemp : undefined}
                className={`hud-hp-temp ${onHpChange ? 'hud-hp-temp--editable' : ''}`}
                title={onHpChange ? 'Click to edit temp HP' : undefined}
              >
                +{character.hitPointsTemp}
              </button>
            )}
            {editingTemp && (
              <input
                ref={tempInputRef}
                type="number"
                value={tempDraft}
                onChange={(e) => setTempDraft(e.target.value)}
                onBlur={commitTemp}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitTemp();
                  if (e.key === 'Escape') setEditingTemp(false);
                }}
                className="hud-hp-input hud-hp-input--temp"
              />
            )}
            {!character.hitPointsTemp && !editingTemp && onHpChange && (
              <button type="button" onClick={startTemp} className="hud-thp-add">
                +THP
              </button>
            )}
          </div>
          <span className="hud-hp-label">HP</span>
        </div>

        {/* Bar */}
        <div className="hud-hp-track hud-hp-track--tall">
          <div className={`hud-hp-fill ${hpBarClass(pct)}`} style={{ width: `${pct}%` }} />
        </div>
        {character.hitPointsTemp > 0 && (
          <div className="hud-hp-track hud-hp-track--temp">
            <div
              className="hud-hp-fill hud-hp--temp"
              style={{
                width: `${Math.min(100, (character.hitPointsTemp / character.hitPointsMax) * 100)}%`,
              }}
            />
          </div>
        )}
      </div>

      {/* Stat chips row */}
      <div className="hud-stats-row">
        {/* AC */}
        <div className="hud-stat-block">
          <div className="hud-stat-icon hud-stat-icon--gold">
            <IconShield size={11} />
          </div>
          <span className="hud-stat-value">{character.armorClass}</span>
          <span className="hud-stat-label">AC</span>
        </div>

        {/* Speed */}
        <div className="hud-stat-block">
          <span className="hud-stat-value">{walkSpeed}</span>
          <span className="hud-stat-label">ft / spd</span>
        </div>

        {/* Initiative — clickable */}
        <button
          type="button"
          onClick={onRollInitiative || onRollDice ? handleInit : undefined}
          className={`hud-stat-block ${onRollInitiative || onRollDice ? 'hud-stat-block--roll' : ''}`}
          title="Roll initiative"
        >
          <span className="hud-stat-value">{formatModifier(character.initiativeBonus ?? 0)}</span>
          <span className="hud-stat-label">Init</span>
        </button>

        {/* PB */}
        <div className="hud-stat-block">
          <span className="hud-stat-value">{formatModifier(character.proficiencyBonus ?? 2)}</span>
          <span className="hud-stat-label">Prof</span>
        </div>
      </div>

      {/* Vision range */}
      {visionRange !== undefined && (
        <VisionRangeControl
          visionRange={visionRange}
          onVisionChange={onVisionChange}
          disabled={isMutating}
        />
      )}

      {/* Rest actions */}
      {hasRest && (
        <>
          <Divider />
          {confirm ? (
            <div className="hud-confirm-row">
              <span className="hud-confirm-text">
                {confirm === 'short' ? 'Short rest?' : 'Long rest?'}
              </span>
              <button
                type="button"
                onClick={() => {
                  if (confirm === 'short') onShortRest?.();
                  else onLongRest?.();
                  setConfirm(null);
                }}
                disabled={isMutating}
                className="hud-btn hud-btn--primary hud-btn--xs"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirm(null)}
                className="hud-btn hud-btn--ghost hud-btn--xs"
              >
                Cancel
              </button>
            </div>
          ) : (
            <div className="hud-rest-row">
              {onShortRest && (
                <button
                  type="button"
                  disabled={isMutating}
                  onClick={() => setConfirm('short')}
                  className="hud-btn hud-btn--ghost hud-btn--sm flex-1"
                  title="Short Rest"
                >
                  Short Rest
                </button>
              )}
              {onLongRest && (
                <button
                  type="button"
                  disabled={isMutating}
                  onClick={() => setConfirm('long')}
                  className="hud-btn hud-btn--ghost hud-btn--sm flex-1"
                  title="Long Rest"
                >
                  Long Rest
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ── Adv/Disadv Toggle ─────────────────────────────────────────────────────────

function AdvDisadvToggle({
  mode,
  onChange,
}: {
  mode: RollMode;
  onChange: (m: RollMode) => void;
}) {
  return (
    <div className="hud-adv-toggle-group">
      <button
        type="button"
        onClick={() => onChange(mode === 'advantage' ? 'normal' : 'advantage')}
        className={`hud-adv-btn ${mode === 'advantage' ? 'hud-adv-btn--active hud-adv-btn--adv' : ''}`}
        title="Advantage — roll 2d20 keep highest"
      >
        <span className="hud-adv-btn-icon">▲</span>
        <span className="hud-adv-btn-label">ADV</span>
      </button>
      <button
        type="button"
        onClick={() => onChange(mode === 'disadvantage' ? 'normal' : 'disadvantage')}
        className={`hud-adv-btn ${mode === 'disadvantage' ? 'hud-adv-btn--active hud-adv-btn--disadv' : ''}`}
        title="Disadvantage — roll 2d20 keep lowest"
      >
        <span className="hud-adv-btn-icon">▼</span>
        <span className="hud-adv-btn-label">DIS</span>
      </button>
    </div>
  );
}

// ── Action Economy Tracker ────────────────────────────────────────────────────

type ActionEconomy = { action: boolean; bonusAction: boolean; reaction: boolean };

function ActionEconomyTracker({
  economy,
  onChange,
}: {
  economy: ActionEconomy;
  onChange: (next: ActionEconomy) => void;
}) {
  return (
    <div className="hud-action-economy">
      <span className="hud-section-label" style={{ marginBottom: 0 }}>Actions</span>
      <div className="hud-action-dots">
        {(
          [
            { key: 'action', label: 'Action' },
            { key: 'bonusAction', label: 'Bonus' },
            { key: 'reaction', label: 'Reaction' },
          ] as const
        ).map(({ key, label }) => (
          <button
            key={key}
            type="button"
            onClick={() => onChange({ ...economy, [key]: !economy[key] })}
            className={`hud-action-dot ${economy[key] ? 'hud-action-dot--used' : ''}`}
            title={`${label}: ${economy[key] ? 'used (click to restore)' : 'available (click to use)'}`}
          >
            <span className="hud-action-dot-label">{label[0]}</span>
          </button>
        ))}
        <button
          type="button"
          onClick={() => onChange({ action: false, bonusAction: false, reaction: false })}
          className="hud-btn hud-btn--ghost hud-btn--xs"
          title="Reset all actions"
        >
          ↺
        </button>
      </div>
    </div>
  );
}

// ── Spell Slot Pips (reusable) ────────────────────────────────────────────────

function SpellSlotPips({
  slots,
  onSpellSlotChange,
  isMutating,
}: {
  slots: CharacterSpellSlot[];
  onSpellSlotChange?: (slotLevel: number, newUsed: number) => void;
  isMutating?: boolean;
}) {
  return (
    <div className="hud-slots">
      {slots.map((slot) => {
        const remaining = slot.total - slot.used;
        return (
          <div key={slot.slotLevel} className="hud-slot-row">
            <span className="hud-slot-level">{slot.slotLevel}</span>
            <div className="hud-pips">
              {Array.from({ length: slot.total }).map((_, i) => {
                const filled = i < remaining;
                if (onSpellSlotChange) {
                  return (
                    <button
                      key={i}
                      type="button"
                      disabled={isMutating}
                      title={
                        filled
                          ? `Level ${slot.slotLevel} — click to expend`
                          : `Level ${slot.slotLevel} — right-click to restore`
                      }
                      className={`hud-pip ${filled ? 'hud-pip--filled' : ''}`}
                      onClick={() => filled && onSpellSlotChange(slot.slotLevel, slot.used + 1)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        if (!filled)
                          onSpellSlotChange(slot.slotLevel, Math.max(0, slot.used - 1));
                      }}
                    />
                  );
                }
                return (
                  <span key={i} className={`hud-pip ${filled ? 'hud-pip--filled' : ''}`} />
                );
              })}
              <span className="hud-slot-count">
                {remaining}/{slot.total}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── Action type labels / colors ────────────────────────────────────────────────

const ACTION_TYPE_LABELS: Record<ActionType, string> = {
  action: 'Action',
  bonus_action: 'Bonus Action',
  reaction: 'Reaction',
  passive: 'Passive',
};

const ACTION_TYPE_COLORS: Record<ActionType, string> = {
  action: 'var(--color-primary)',
  bonus_action: 'var(--color-gold, #fbbf24)',
  reaction: '#5ecfb0',
  passive: 'var(--color-text-dim)',
};

// ── Combat Tab ────────────────────────────────────────────────────────────────

function CombatTab({
  attacks,
  abilityScores,
  proficiencyBonus: prof,
  spellSlots,
  resources,
  spells,
  srdSpellMap,
  features,
  classes,
  onRollDice,
  onSpellSlotChange,
  onResourceChange,
  onCastSpell,
  onFeatureUse,
  isMutating,
  heroicInspiration,
  onHeroicInspirationToggle,
  onOpenImport,
}: {
  attacks: CharacterAttack[];
  abilityScores?: CharacterAbilityScores;
  proficiencyBonus: number;
  spellSlots: CharacterSpellSlot[];
  resources: CharacterResource[];
  spells: CharacterSpell[];
  srdSpellMap: Record<string, SrdSpell>;
  features: CharacterFeature[];
  classes?: CharacterClass[];
  onRollDice?: (notation: string, label: string) => void;
  onSpellSlotChange?: (slotLevel: number, newUsed: number) => void;
  onResourceChange?: (resourceId: string, newCurrent: number) => void;
  onCastSpell?: (spellId: string, slotLevel: number) => void;
  onFeatureUse?: (featureId: string) => void;
  isMutating?: boolean;
  heroicInspiration?: boolean;
  onHeroicInspirationToggle?: () => void;
  onOpenImport?: (target: ImportTarget) => void;
}) {
  const [rollMode, setRollMode] = useState<RollMode>('normal');
  const [economy, setEconomy] = useState<ActionEconomy>({
    action: false,
    bonusAction: false,
    reaction: false,
  });
  const [pickerSpellId, setPickerSpellId] = useState<string | null>(null);
  const [concentrationSpellId, setConcentrationSpellId] = useState<string | null>(null);

  const activeSlots = spellSlots.filter((s) => s.total > 0);
  const availableSlots = spellSlots.filter((s) => s.total > 0 && s.used < s.total);

  // Derive spellcasting ability and stats from shared rules
  const spellcastingAbility =
    SPELLCASTING_ABILITY_BY_CLASS[classes?.[0]?.className ?? ''] ?? undefined;
  const spellAbilityKey = spellcastingAbility
    ? (ABILITY_KEY_MAP[spellcastingAbility] ?? undefined)
    : undefined;
  const spellAbilityScore = abilityScores && spellAbilityKey
    ? (abilityScores[spellAbilityKey] ?? 10)
    : null;
  const spellAtk = spellAbilityScore !== null
    ? spellAttackBonus(spellAbilityScore, prof)
    : null;
  const saveDC = spellAbilityScore !== null
    ? spellSaveDC(spellAbilityScore, prof)
    : null;

  // Prepared / known spells
  const activeSpells = spells.filter((s) => s.prepared || s.known || s.alwaysPrepared);
  const byLevel: Record<number, CharacterSpell[]> = {};
  for (const s of activeSpells) {
    const srd = srdSpellMap[s.spellId];
    const lvl = srd?.level ?? 0;
    if (!byLevel[lvl]) byLevel[lvl] = [];
    byLevel[lvl].push(s);
  }
  const spellLevels = Object.keys(byLevel)
    .map(Number)
    .sort((a, b) => a - b);

  // Combat features — only those with an action type
  const combatFeatures = features.filter((f) => f.actionType !== null);

  const handleCast = (spell: CharacterSpell, spellLevel: number, slotOverride?: number) => {
    if (!onCastSpell) return;

    const srd = srdSpellMap[spell.spellId];

    // Concentration check
    if (srd?.concentration && concentrationSpellId && concentrationSpellId !== spell.spellId) {
      const prevSrd = srdSpellMap[concentrationSpellId];
      const prevName = prevSrd?.name ?? concentrationSpellId;
      if (!window.confirm(`You are already concentrating on ${prevName}. Replace concentration?`)) {
        return;
      }
    }

    if (spellLevel === 0) {
      onCastSpell(spell.spellId, 0);
      return;
    }

    const targetLevel = slotOverride ?? spellLevel;
    const slots = availableSlots.filter((s) => s.slotLevel >= spellLevel);

    if (slotOverride !== undefined) {
      onCastSpell(spell.spellId, slotOverride);
      setPickerSpellId(null);
      if (srd?.concentration) setConcentrationSpellId(spell.spellId);
      return;
    }

    if (slots.length === 0) {
      onCastSpell(spell.spellId, targetLevel);
      if (srd?.concentration) setConcentrationSpellId(spell.spellId);
      return;
    }
    if (slots.length === 1 && slots[0]) {
      onCastSpell(spell.spellId, slots[0].slotLevel);
      setPickerSpellId(null);
      if (srd?.concentration) setConcentrationSpellId(spell.spellId);
      return;
    }
    setPickerSpellId((prev) => (prev === spell.spellId ? null : spell.spellId));
  };

  // No combat content at all
  const hasNoContent =
    attacks.length === 0 &&
    activeSlots.length === 0 &&
    resources.length === 0 &&
    activeSpells.length === 0 &&
    combatFeatures.length === 0;

  // Concentration spell info
  const concentratingSpell = concentrationSpellId
    ? spells.find((s) => s.spellId === concentrationSpellId)
    : null;
  const concentratingSrd = concentratingSpell ? srdSpellMap[concentratingSpell.spellId] : null;

  return (
    <div className="hud-tab-content">
      {/* Heroic Inspiration */}
      {heroicInspiration !== undefined && (
        <div className="hud-inspiration-block">
          <button
            type="button"
            onClick={onHeroicInspirationToggle}
            disabled={!onHeroicInspirationToggle}
            className={`hud-inspiration-btn ${heroicInspiration ? 'hud-inspiration-btn--active' : ''}`}
            title={heroicInspiration ? 'Heroic Inspiration — active (click to use)' : 'Heroic Inspiration — not active (click to gain)'}
          >
            <span className="hud-inspiration-star">{heroicInspiration ? '★' : '☆'}</span>
            <span className="hud-inspiration-label">Heroic Inspiration</span>
          </button>
        </div>
      )}

      {/* Action Economy */}
      <ActionEconomyTracker economy={economy} onChange={setEconomy} />

      {/* Advantage / Disadvantage toggle */}
      {onRollDice && (
        <div className="hud-adv-row">
          <span className="hud-section-label" style={{ marginBottom: 0 }}>Roll Mode</span>
          <AdvDisadvToggle mode={rollMode} onChange={setRollMode} />
          {rollMode !== 'normal' && (
            <span className="hud-adv-label">
              {rollMode === 'advantage' ? 'Adv' : 'Disadv'}
            </span>
          )}
        </div>
      )}

      {/* Spell attack / Save DC stats (when character has spellcasting) */}
      {spellAtk !== null && saveDC !== null && activeSpells.length > 0 && (
        <>
          <Divider />
          <div className="hud-spell-stats">
            <div className="hud-spell-stat">
              <span className="hud-spell-stat-value">{spellAtk >= 0 ? `+${spellAtk}` : `${spellAtk}`}</span>
              <span className="hud-spell-stat-label">Spell Atk</span>
            </div>
            <div className="hud-spell-stat">
              <span className="hud-spell-stat-value">{saveDC}</span>
              <span className="hud-spell-stat-label">Save DC</span>
            </div>
            {spellcastingAbility && (
              <div className="hud-spell-stat hud-spell-stat--ability">
                <span className="hud-spell-stat-value">
                  {(ABILITY_ABBREVIATIONS as Record<string, string>)[spellcastingAbility] ?? spellcastingAbility.slice(0, 3).toUpperCase()}
                </span>
                <span className="hud-spell-stat-label">Ability</span>
              </div>
            )}
          </div>
        </>
      )}

      {/* Concentration tracker */}
      {concentratingSpell && concentratingSrd && (
        <div className="hud-concentration-block">
          <div className="hud-concentration-header">
            <IconConcentration size={11} />
            <span className="hud-concentration-label">Concentrating</span>
          </div>
          <div className="hud-concentration-spell">
            <span className="hud-concentration-name">{concentratingSrd.name}</span>
            {concentratingSrd.duration && (
              <span className="hud-concentration-dur">{concentratingSrd.duration}</span>
            )}
            <button
              type="button"
              onClick={() => setConcentrationSpellId(null)}
              className="hud-btn hud-btn--ghost hud-btn--xs"
              title="Drop concentration"
            >
              Drop
            </button>
          </div>
        </div>
      )}

      {/* Attacks */}
      {attacks.length > 0 && (
        <>
          <Divider />
          <div className="hud-section-with-import">
            <SectionLabel>Attacks</SectionLabel>
            {onOpenImport && <ImportJsonButton onClick={() => onOpenImport('attack')} title="Import attacks from 5e.tools JSON" />}
          </div>
          <div className="hud-attacks">
            {attacks.slice(0, 8).map((atk) => {
              const canRoll = !!(onRollDice && abilityScores);
              const toHit = canRoll
                ? attackToHitNotation(atk, abilityScores!, prof, rollMode)
                : null;
              const dmg = canRoll ? attackDamageNotation(atk, abilityScores!) : null;

              // Compute display label for to-hit (strip the die spec)
              const displayHit = toHit
                ? toHit.replace('2d20kh1', 'd20').replace('2d20kl1', 'd20').replace('1d20', 'd20')
                : null;

              return (
                <div
                  key={atk.id}
                  className="hud-attack-row"
                  title={
                    [atk.attackType, atk.reachRange, atk.damageType, atk.notes]
                      .filter(Boolean)
                      .join(' · ') || undefined
                  }
                >
                  <span className="hud-attack-name">{atk.name}</span>
                  {atk.damageType && <span className="hud-attack-type">{atk.damageType}</span>}
                  {toHit && displayHit && (
                    <button
                      type="button"
                      onClick={() => onRollDice!(toHit, `${atk.name} attack${rollMode !== 'normal' ? ` (${rollMode})` : ''}`)}
                      className={`hud-roll-btn hud-roll-btn--hit ${rollMode === 'advantage' ? 'hud-roll-btn--adv' : rollMode === 'disadvantage' ? 'hud-roll-btn--disadv' : ''}`}
                      title={`To-hit: ${toHit}`}
                    >
                      <IconD20 size={10} />
                      <span>{displayHit}</span>
                    </button>
                  )}
                  {dmg && (
                    <button
                      type="button"
                      onClick={() => onRollDice!(dmg, `${atk.name} damage`)}
                      className="hud-roll-btn hud-roll-btn--dmg"
                      title={`Damage: ${dmg}`}
                    >
                      <IconSword size={9} />
                      <span>{dmg}</span>
                    </button>
                  )}
                  {!canRoll && atk.damageDice && (
                    <span className="hud-attack-dice">{atk.damageDice}</span>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Spells (by level) */}
      {activeSpells.length > 0 && (
        <>
          <Divider />
          <SectionLabel>Spells</SectionLabel>
          {spellLevels.map((lvl) => (
            <div key={lvl}>
              <p className="hud-spell-level-header">{lvl === 0 ? 'Cantrips' : `Level ${lvl}`}</p>
              <div className="hud-spell-list">
                {(byLevel[lvl] ?? []).map((spell) => {
                  const srd = srdSpellMap[spell.spellId];
                  const name = srd?.name ?? spell.spellId;
                  const school = schoolAbbr(srd?.school);
                  const dmgN = srd
                    ? spellDamageNotation(srd, abilityScores, spellcastingAbility)
                    : null;
                  const isOpen = pickerSpellId === spell.spellId;
                  const isConcentrating = concentrationSpellId === spell.spellId;

                  // Spell attack notation (for roll button)
                  const spellAtkNotation =
                    srd?.attackType && srd.attackType !== 'none' && spellAtk !== null
                      ? buildToHitNotation(spellAtk, rollMode)
                      : null;

                  return (
                    <div key={spell.id}>
                      <div
                        className={`hud-spell-row ${isConcentrating ? 'hud-spell-row--concentrating' : ''}`}
                        title={
                          [srd?.school, srd?.castingTime, srd?.range, srd?.duration]
                            .filter(Boolean)
                            .join(' · ') || undefined
                        }
                      >
                        <span className="hud-spell-name">{name}</span>
                        <div className="hud-spell-badges">
                          {school && <span className="hud-badge">{school}</span>}
                          {srd?.concentration && (
                            <span
                              className={`hud-badge hud-badge--blue ${isConcentrating ? 'hud-badge--conc-active' : ''}`}
                              title="Concentration"
                            >
                              C
                            </span>
                          )}
                          {srd?.ritual && (
                            <span className="hud-badge hud-badge--violet" title="Ritual">
                              R
                            </span>
                          )}
                        </div>
                        <div className="hud-spell-actions">
                          {/* Spell attack roll */}
                          {spellAtkNotation && onRollDice && (
                            <button
                              type="button"
                              disabled={isMutating}
                              onClick={(e) => {
                                e.stopPropagation();
                                onRollDice(spellAtkNotation, `${name} spell attack${rollMode !== 'normal' ? ` (${rollMode})` : ''}`);
                              }}
                              className={`hud-roll-btn hud-roll-btn--hit hud-roll-btn--xs ${rollMode === 'advantage' ? 'hud-roll-btn--adv' : rollMode === 'disadvantage' ? 'hud-roll-btn--disadv' : ''}`}
                              title={`Spell attack: ${spellAtkNotation}`}
                            >
                              <IconD20 size={8} />
                              <span>Atk</span>
                            </button>
                          )}
                          {/* Damage roll */}
                          {dmgN && onRollDice && (
                            <button
                              type="button"
                              disabled={isMutating}
                              onClick={(e) => {
                                e.stopPropagation();
                                onRollDice(dmgN, `${name} damage`);
                              }}
                              className="hud-roll-btn hud-roll-btn--dmg hud-roll-btn--xs"
                              title={`Roll damage: ${dmgN}`}
                            >
                              <IconSword size={9} />
                              <span>{dmgN}</span>
                            </button>
                          )}
                          {/* Cast button */}
                          {onCastSpell && (
                            <button
                              type="button"
                              disabled={isMutating}
                              onClick={() => handleCast(spell, lvl)}
                              className={`hud-cast-btn ${isOpen ? 'hud-cast-btn--open' : ''} ${isConcentrating ? 'hud-cast-btn--concentrating' : ''}`}
                              title={lvl === 0 ? 'Cast cantrip' : 'Cast — choose slot'}
                            >
                              {lvl === 0 ? 'Cast' : isOpen ? '▾' : 'Cast'}
                            </button>
                          )}
                        </div>
                      </div>
                      {isOpen && onCastSpell && lvl > 0 && (
                        <div className="hud-slot-picker">
                          <span className="hud-slot-picker-label">At level:</span>
                          {availableSlots
                            .filter((s) => s.slotLevel >= lvl)
                            .map((s) => (
                              <button
                                key={s.slotLevel}
                                type="button"
                                disabled={isMutating}
                                onClick={() => handleCast(spell, lvl, s.slotLevel)}
                                className="hud-btn hud-btn--slot hud-btn--xs"
                              >
                                {s.slotLevel}
                              </button>
                            ))}
                          {availableSlots.filter((s) => s.slotLevel >= lvl).length === 0 && (
                            <span className="hud-no-slots">No slots</span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </>
      )}

      {/* Spell slots */}
      {activeSlots.length > 0 && (
        <>
          <Divider />
          <SectionLabel>Spell Slots</SectionLabel>
          <SpellSlotPips
            slots={activeSlots}
            onSpellSlotChange={onSpellSlotChange}
            isMutating={isMutating}
          />
        </>
      )}

      {/* Resources */}
      {resources.length > 0 && (
        <>
          <Divider />
          <div className="hud-section-with-import">
            <SectionLabel>Resources</SectionLabel>
            {onOpenImport && <ImportJsonButton onClick={() => onOpenImport('resource')} title="Import resources from 5e.tools JSON" />}
          </div>
          <div className="hud-resources">
            {resources.map((res) => (
              <div key={res.id} className="hud-resource-row">
                <span className="hud-resource-name">{res.name}</span>
                <div className="hud-pips">
                  {Array.from({ length: Math.min(res.max, 12) }).map((_, i) => {
                    const filled = i < res.current;
                    if (onResourceChange) {
                      return (
                        <button
                          key={i}
                          type="button"
                          disabled={isMutating}
                          title={filled ? 'Click to expend' : 'Right-click to restore'}
                          className={`hud-pip hud-pip--square ${filled ? 'hud-pip--res-filled' : ''}`}
                          onClick={() =>
                            filled && onResourceChange(res.id, Math.max(0, res.current - 1))
                          }
                          onContextMenu={(e) => {
                            e.preventDefault();
                            if (!filled)
                              onResourceChange(res.id, Math.min(res.max, res.current + 1));
                          }}
                        />
                      );
                    }
                    return (
                      <span
                        key={i}
                        className={`hud-pip hud-pip--square ${filled ? 'hud-pip--res-filled' : ''}`}
                      />
                    );
                  })}
                  {res.max > 12 && (
                    <span className="hud-slot-count">
                      {res.current}/{res.max}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Combat Features (class features with action types) */}
      {combatFeatures.length > 0 && (
        <>
          <Divider />
          <div className="hud-section-with-import">
            <SectionLabel>Abilities</SectionLabel>
            {onOpenImport && <ImportJsonButton onClick={() => onOpenImport('feature')} title="Import features from 5e.tools JSON" />}
          </div>
          <div className="hud-features">
            {(['action', 'bonus_action', 'reaction', 'passive'] as ActionType[]).map((type) => {
              const group = combatFeatures.filter((f) => f.actionType === type);
              if (group.length === 0) return null;
              return (
                <div key={type} className="hud-feature-group">
                  <p className="hud-feature-type-label" style={{ color: ACTION_TYPE_COLORS[type] }}>
                    <span
                      className="hud-feature-type-dot"
                      style={{ background: ACTION_TYPE_COLORS[type] }}
                    />
                    {ACTION_TYPE_LABELS[type]}
                  </p>
                  {group.map((feat) => (
                    <div key={feat.id} className="hud-feature-row">
                      <div className="hud-feature-info">
                        <span className="hud-feature-name">{feat.name}</span>
                        {feat.source && (
                          <span className="hud-feature-source">{feat.source}</span>
                        )}
                      </div>
                      {feat.usesMax !== null && (
                        <div className="hud-pips">
                          {Array.from({ length: Math.min(feat.usesMax, 10) }).map((_, i) => {
                            const filled = i < (feat.usesRemaining ?? 0);
                            if (onFeatureUse) {
                              return (
                                <button
                                  key={i}
                                  type="button"
                                  disabled={isMutating || !filled}
                                  title={filled ? 'Click to use' : 'Expended'}
                                  className={`hud-pip hud-pip--square ${filled ? 'hud-pip--res-filled' : ''}`}
                                  onClick={() => filled && onFeatureUse(feat.id)}
                                />
                              );
                            }
                            return (
                              <span
                                key={i}
                                className={`hud-pip hud-pip--square ${filled ? 'hud-pip--res-filled' : ''}`}
                              />
                            );
                          })}
                          {feat.usesMax > 10 && (
                            <span className="hud-slot-count">
                              {feat.usesRemaining ?? 0}/{feat.usesMax}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </>
      )}

      {hasNoContent && (
        <>
          <Divider />
          <p className="hud-empty">No combat data</p>
        </>
      )}
    </div>
  );
}

// ── Spells Tab ────────────────────────────────────────────────────────────────

function SpellsTab({
  spells,
  srdSpellMap,
  spellSlots,
  onCastSpell,
  onSpellSlotChange,
  onRollDice,
  abilityScores,
  spellcastingAbility,
  proficiencyBonus,
  isMutating,
  onOpenImport,
}: {
  spells: CharacterSpell[];
  srdSpellMap: Record<string, SrdSpell>;
  spellSlots: CharacterSpellSlot[];
  onCastSpell?: (spellId: string, slotLevel: number) => void;
  onSpellSlotChange?: (slotLevel: number, newUsed: number) => void;
  onRollDice?: (notation: string, label: string) => void;
  abilityScores?: CharacterAbilityScores;
  spellcastingAbility?: string;
  proficiencyBonus?: number;
  isMutating?: boolean;
  onOpenImport?: (target: ImportTarget) => void;
}) {
  const [pickerSpellId, setPickerSpellId] = useState<string | null>(null);
  // spellId of the currently concentration-active spell (local HUD state)
  const [concentrationSpellId, setConcentrationSpellId] = useState<string | null>(null);

  const active = spells.filter((s) => s.prepared || s.known || s.alwaysPrepared);
  const availableSlots = spellSlots.filter((s) => s.total > 0 && s.used < s.total);

  // Compute spell attack bonus and save DC
  const spellAbilityScore = abilityScores && spellcastingAbility
    ? abilityScores[ABILITY_KEY_MAP[spellcastingAbility] ?? 'intelligence'] ?? 10
    : 10;
  const prof = proficiencyBonus ?? 2;
  const spellAtk = spellAbilityScore !== undefined
    ? Math.floor((spellAbilityScore - 10) / 2) + prof
    : null;
  const saveDC = spellAtk !== null ? 8 + spellAtk : null;

  const byLevel: Record<number, CharacterSpell[]> = {};
  for (const s of active) {
    const srd = srdSpellMap[s.spellId];
    const lvl = srd?.level ?? 0;
    if (!byLevel[lvl]) byLevel[lvl] = [];
    byLevel[lvl].push(s);
  }
  const levels = Object.keys(byLevel)
    .map(Number)
    .sort((a, b) => a - b);

  const handleCast = (spell: CharacterSpell, spellLevel: number, slotOverride?: number) => {
    if (!onCastSpell) return;

    const srd = srdSpellMap[spell.spellId];

    // Concentration check — warn if already concentrating on different spell
    if (srd?.concentration && concentrationSpellId && concentrationSpellId !== spell.spellId) {
      const prevSrd = srdSpellMap[concentrationSpellId];
      const prevName = prevSrd?.name ?? concentrationSpellId;
      // Proceed but drop previous concentration
      if (!window.confirm(`You are already concentrating on ${prevName}. Replace concentration?`)) {
        return;
      }
    }

    if (spellLevel === 0) {
      onCastSpell(spell.spellId, 0);
      return;
    }

    const targetLevel = slotOverride ?? spellLevel;
    const slots = availableSlots.filter((s) => s.slotLevel >= spellLevel);

    if (slotOverride !== undefined) {
      onCastSpell(spell.spellId, slotOverride);
      setPickerSpellId(null);
      if (srd?.concentration) setConcentrationSpellId(spell.spellId);
      return;
    }

    if (slots.length === 0) {
      onCastSpell(spell.spellId, targetLevel);
      if (srd?.concentration) setConcentrationSpellId(spell.spellId);
      return;
    }
    if (slots.length === 1 && slots[0]) {
      onCastSpell(spell.spellId, slots[0].slotLevel);
      setPickerSpellId(null);
      if (srd?.concentration) setConcentrationSpellId(spell.spellId);
      return;
    }
    setPickerSpellId((prev) => (prev === spell.spellId ? null : spell.spellId));
  };

  const activeSlots = spellSlots.filter((s) => s.total > 0);

  if (active.length === 0 && activeSlots.length === 0)
    return (
      <div className="hud-tab-content">
        <p className="hud-empty">No prepared spells</p>
      </div>
    );

  // Concentration spell info
  const concentratingSpell = concentrationSpellId
    ? spells.find((s) => s.spellId === concentrationSpellId)
    : null;
  const concentratingSrd = concentratingSpell ? srdSpellMap[concentratingSpell.spellId] : null;

  return (
    <div className="hud-tab-content">
      {/* Spell header with import */}
      {onOpenImport && (
        <div className="hud-section-with-import" style={{ marginBottom: 4 }}>
          <SectionLabel>Spellbook</SectionLabel>
          <ImportJsonButton onClick={() => onOpenImport('spell')} title="Import spells from 5e.tools JSON" />
        </div>
      )}
      {/* Spell attack bonus / save DC info */}
      {(spellAtk !== null || saveDC !== null) && abilityScores && (
        <div className="hud-spell-stats">
          {spellAtk !== null && (
            <div className="hud-spell-stat">
              <span className="hud-spell-stat-value">{spellAtk >= 0 ? `+${spellAtk}` : `${spellAtk}`}</span>
              <span className="hud-spell-stat-label">Atk</span>
            </div>
          )}
          {saveDC !== null && (
            <div className="hud-spell-stat">
              <span className="hud-spell-stat-value">{saveDC}</span>
              <span className="hud-spell-stat-label">Save DC</span>
            </div>
          )}
          {spellcastingAbility && (
            <div className="hud-spell-stat hud-spell-stat--ability">
              <span className="hud-spell-stat-value">
                {(ABILITY_ABBREVIATIONS as Record<string, string>)[spellcastingAbility] ?? spellcastingAbility.slice(0, 3).toUpperCase()}
              </span>
              <span className="hud-spell-stat-label">Ability</span>
            </div>
          )}
        </div>
      )}

      {/* Concentration tracker */}
      {concentratingSpell && concentratingSrd && (
        <div className="hud-concentration-block">
          <div className="hud-concentration-header">
            <IconConcentration size={11} />
            <span className="hud-concentration-label">Concentrating</span>
          </div>
          <div className="hud-concentration-spell">
            <span className="hud-concentration-name">{concentratingSrd.name}</span>
            {concentratingSrd.duration && (
              <span className="hud-concentration-dur">{concentratingSrd.duration}</span>
            )}
            <button
              type="button"
              onClick={() => setConcentrationSpellId(null)}
              className="hud-btn hud-btn--ghost hud-btn--xs"
              title="Drop concentration"
            >
              Drop
            </button>
          </div>
        </div>
      )}

      {/* Spell slots */}
      {activeSlots.length > 0 && (
        <>
          <SectionLabel>Spell Slots</SectionLabel>
          <SpellSlotPips
            slots={activeSlots}
            onSpellSlotChange={onSpellSlotChange}
            isMutating={isMutating}
          />
          {active.length > 0 && <Divider />}
        </>
      )}
      {levels.map((lvl, li) => (
        <div key={lvl}>
          {li > 0 && <Divider />}
          <SectionLabel>{lvl === 0 ? 'Cantrips' : `Level ${lvl}`}</SectionLabel>
          <div className="hud-spell-list">
            {(byLevel[lvl] ?? []).map((spell) => {
              const srd = srdSpellMap[spell.spellId];
              const name = srd?.name ?? spell.spellId;
              const school = schoolAbbr(srd?.school);
              const dmgN = srd
                ? spellDamageNotation(srd, abilityScores, spellcastingAbility)
                : null;
              const isOpen = pickerSpellId === spell.spellId;
              const isConcentrating = concentrationSpellId === spell.spellId;

              // Spell attack notation (for roll button)
              const spellAtkNotation =
                srd?.attackType && srd.attackType !== 'none' && spellAtk !== null
                  ? buildToHitNotation(spellAtk, 'normal')
                  : null;

              return (
                <div key={spell.id}>
                  <div
                    className={`hud-spell-row ${isConcentrating ? 'hud-spell-row--concentrating' : ''}`}
                    title={
                      [srd?.school, srd?.castingTime, srd?.range, srd?.duration]
                        .filter(Boolean)
                        .join(' · ') || undefined
                    }
                  >
                    <span className="hud-spell-name">{name}</span>
                    <div className="hud-spell-badges">
                      {school && <span className="hud-badge">{school}</span>}
                      {srd?.concentration && (
                        <span
                          className={`hud-badge hud-badge--blue ${isConcentrating ? 'hud-badge--conc-active' : ''}`}
                          title="Concentration"
                        >
                          C
                        </span>
                      )}
                      {srd?.ritual && (
                        <span className="hud-badge hud-badge--violet" title="Ritual">
                          R
                        </span>
                      )}
                      {spell.alwaysPrepared && (
                        <span className="hud-badge hud-badge--gold" title="Always prepared">
                          ★
                        </span>
                      )}
                    </div>
                    <div className="hud-spell-actions">
                      {/* Spell attack roll */}
                      {spellAtkNotation && onRollDice && (
                        <button
                          type="button"
                          disabled={isMutating}
                          onClick={(e) => {
                            e.stopPropagation();
                            onRollDice(spellAtkNotation, `${name} spell attack`);
                          }}
                          className="hud-roll-btn hud-roll-btn--hit hud-roll-btn--xs"
                          title={`Spell attack: ${spellAtkNotation}`}
                        >
                          <IconD20 size={8} />
                          <span>Atk</span>
                        </button>
                      )}
                      {/* Damage roll */}
                      {dmgN && onRollDice && (
                        <button
                          type="button"
                          disabled={isMutating}
                          onClick={(e) => {
                            e.stopPropagation();
                            onRollDice(dmgN, `${name} damage`);
                          }}
                          className="hud-roll-btn hud-roll-btn--dmg hud-roll-btn--xs"
                          title={`Roll damage: ${dmgN}`}
                        >
                          <IconSword size={9} />
                          <span>{dmgN}</span>
                        </button>
                      )}
                      {/* Cast button */}
                      {onCastSpell && (
                        <button
                          type="button"
                          disabled={isMutating}
                          onClick={() => handleCast(spell, lvl)}
                          className={`hud-cast-btn ${isOpen ? 'hud-cast-btn--open' : ''} ${isConcentrating ? 'hud-cast-btn--concentrating' : ''}`}
                          title={lvl === 0 ? 'Cast cantrip' : 'Cast — choose slot'}
                        >
                          {lvl === 0 ? 'Cast' : isOpen ? '▾' : 'Cast'}
                        </button>
                      )}
                    </div>
                  </div>
                  {isOpen && onCastSpell && lvl > 0 && (
                    <div className="hud-slot-picker">
                      <span className="hud-slot-picker-label">At level:</span>
                      {availableSlots
                        .filter((s) => s.slotLevel >= lvl)
                        .map((s) => (
                          <button
                            key={s.slotLevel}
                            type="button"
                            disabled={isMutating}
                            onClick={() => {
                              handleCast(spell, lvl, s.slotLevel);
                            }}
                            className="hud-btn hud-btn--slot hud-btn--xs"
                          >
                            {s.slotLevel}
                          </button>
                        ))}
                      {availableSlots.filter((s) => s.slotLevel >= lvl).length === 0 && (
                        <span className="hud-no-slots">No slots</span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Skills Tab ────────────────────────────────────────────────────────────────

function SkillsTab({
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
  const profMap = new Map(skills.map((s) => [s.skillName, s]));

  // Saving throw ability names and proficiency keys
  const SAVE_ABILITIES: Array<{
    ability: keyof CharacterAbilityScores;
    profKey: keyof CharacterAbilityScores;
    abbr: string;
    label: string;
  }> = [
    { ability: 'strength', profKey: 'strengthSaveProficient', abbr: 'STR', label: 'Strength' },
    { ability: 'dexterity', profKey: 'dexteritySaveProficient', abbr: 'DEX', label: 'Dexterity' },
    { ability: 'constitution', profKey: 'constitutionSaveProficient', abbr: 'CON', label: 'Constitution' },
    { ability: 'intelligence', profKey: 'intelligenceSaveProficient', abbr: 'INT', label: 'Intelligence' },
    { ability: 'wisdom', profKey: 'wisdomSaveProficient', abbr: 'WIS', label: 'Wisdom' },
    { ability: 'charisma', profKey: 'charismaSaveProficient', abbr: 'CHA', label: 'Charisma' },
  ];

  return (
    <div className="hud-tab-content">
      {/* Proficiency bonus badge */}
      <div className="hud-prof-bonus-row">
        <span className="hud-section-label">Proficiency Bonus</span>
        <span className="hud-prof-bonus-badge">{formatModifier(proficiencyBonus)}</span>
      </div>

      <Divider />

      {/* Saving throws */}
      <SectionLabel>Saving Throws</SectionLabel>
      <div className="hud-skill-list">
        {SAVE_ABILITIES.map(({ ability, profKey, abbr, label }) => {
          const isProficient = abilityScores[profKey] as boolean;
          const mod = abilityModifier(abilityScores[ability] as number);
          const bonus = isProficient ? mod + proficiencyBonus : mod;
          const n = bonus >= 0 ? `1d20+${bonus}` : `1d20${bonus}`;
          return (
            <button
              key={ability}
              type="button"
              onClick={onRollDice ? () => onRollDice(n, `${label} Save`) : undefined}
              className={`hud-skill-row ${onRollDice ? 'hud-skill-row--clickable' : 'cursor-default'}`}
              title={onRollDice ? `Roll ${label} save (${n})` : undefined}
            >
              <span
                className="hud-skill-pip"
                style={{
                  background: isProficient ? 'var(--color-primary)' : 'transparent',
                  borderColor: isProficient ? 'transparent' : 'rgba(30,40,64,0.8)',
                  boxShadow: isProficient ? '0 0 4px rgba(124,92,191,0.4)' : 'none',
                }}
                title={isProficient ? 'Proficient' : 'Not proficient'}
              />
              <span className="hud-skill-name">{abbr} Save</span>
              <span className="hud-skill-bonus">{formatModifier(bonus)}</span>
            </button>
          );
        })}
      </div>

      <Divider />

      {/* Ability badges */}
      <SectionLabel>Ability Checks</SectionLabel>
      <div className="hud-ability-grid">
        {ABILITY_NAMES.map((ability) => {
          const score = abilityScores[ability];
          const mod = abilityModifier(score);
          const abbr = ABILITY_ABBREVIATIONS[ability];
          const label = ability.charAt(0).toUpperCase() + ability.slice(1);
          const n = mod >= 0 ? `1d20+${mod}` : `1d20${mod}`;
          return (
            <button
              key={ability}
              type="button"
              onClick={onRollDice ? () => onRollDice(n, `${label} check`) : undefined}
              className={`hud-ability-badge ${onRollDice ? '' : 'cursor-default'}`}
              title={onRollDice ? `${label}: ${score} — roll ${n}` : `${label}: ${score}`}
            >
              <span className="hud-ability-mod">{formatModifier(mod)}</span>
              <span className="hud-ability-abbr">{abbr}</span>
            </button>
          );
        })}
      </div>

      <Divider />
      <SectionLabel>Skills</SectionLabel>

      {/* Skill list */}
      <div className="hud-skill-list">
        {SKILL_NAMES.map((skillName) => {
          const entry = profMap.get(skillName);
          const proficient = entry?.proficient ?? false;
          const expertise = entry?.expertise ?? false;
          const ability = SKILL_ABILITY[skillName];
          const bonus = skillBonus(
            skillName,
            abilityScores,
            proficient,
            expertise,
            proficiencyBonus,
          );
          const n = bonus >= 0 ? `1d20+${bonus}` : `1d20${bonus}`;
          return (
            <button
              key={skillName}
              type="button"
              onClick={onRollDice ? () => onRollDice(n, `${skillName} check`) : undefined}
              className={`hud-skill-row ${onRollDice ? 'hud-skill-row--clickable' : 'cursor-default'}`}
              title={onRollDice ? `Roll ${skillName} (${n})` : undefined}
            >
              <span
                className="hud-skill-pip"
                style={{
                  background: expertise
                    ? '#fcd34d'
                    : proficient
                      ? 'var(--color-primary)'
                      : 'transparent',
                  borderColor: expertise || proficient ? 'transparent' : 'rgba(30,40,64,0.8)',
                  boxShadow: expertise
                    ? '0 0 4px rgba(252,211,77,0.5)'
                    : proficient
                      ? '0 0 4px rgba(124,92,191,0.4)'
                      : 'none',
                }}
                title={expertise ? 'Expertise' : proficient ? 'Proficient' : 'Not proficient'}
              />
              <span className="hud-skill-name">{skillName}</span>
              <span className="hud-skill-bonus">{formatModifier(bonus)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ── Inventory Tab ─────────────────────────────────────────────────────────────

const CURRENCY_DENOM = [
  { key: 'copper', label: 'CP', color: '#fb923c' },
  { key: 'silver', label: 'SP', color: '#cbd5e1' },
  { key: 'electrum', label: 'EP', color: '#67e8f9' },
  { key: 'gold', label: 'GP', color: '#fbbf24' },
  { key: 'platinum', label: 'PP', color: '#c4b5fd' },
] as const;
type CurrencyKey = (typeof CURRENCY_DENOM)[number]['key'];

function InventoryTab({
  items,
  currencies,
  onCurrencyChange,
  onAddItem,
  onUpdateItem,
  onDeleteItem,
  isMutating,
  onOpenImport,
}: {
  items: CharacterItem[];
  currencies?: CharacterCurrencies;
  onCurrencyChange?: (input: UpdateCurrenciesInput) => void;
  onAddItem?: (input: AddItemInput) => void;
  onUpdateItem?: (itemId: string, input: UpdateItemInput) => void;
  onDeleteItem?: (itemId: string) => void;
  isMutating?: boolean;
  onOpenImport?: (target: ImportTarget) => void;
}) {
  const [editCurrency, setEditCurrency] = useState(false);
  const [draft, setDraft] = useState<Record<CurrencyKey, number>>({
    copper: currencies?.copper ?? 0,
    silver: currencies?.silver ?? 0,
    electrum: currencies?.electrum ?? 0,
    gold: currencies?.gold ?? 0,
    platinum: currencies?.platinum ?? 0,
  });
  const [addOpen, setAddOpen] = useState(false);
  const [addName, setAddName] = useState('');
  const [addQty, setAddQty] = useState(1);
  const [editingQtyId, setEditingQtyId] = useState<string | null>(null);
  const [qtyDraft, setQtyDraft] = useState(1);

  const saveCurrency = () => {
    onCurrencyChange?.(draft);
    setEditCurrency(false);
  };

  return (
    <div className="hud-tab-content">
      {/* Currency */}
      {currencies !== undefined && (
        <>
          <div className="hud-currency-header">
            <SectionLabel>Currency</SectionLabel>
            {onCurrencyChange && !editCurrency && (
              <button
                type="button"
                onClick={() => setEditCurrency(true)}
                className="hud-btn hud-btn--ghost hud-btn--xs"
              >
                Edit
              </button>
            )}
          </div>
          {editCurrency ? (
            <div className="hud-currency-editor">
              <div className="hud-currency-inputs">
                {CURRENCY_DENOM.map(({ key, label, color }) => (
                  <div key={key} className="hud-currency-field">
                    <span className="hud-currency-label" style={{ color }}>
                      {label}
                    </span>
                    <input
                      type="number"
                      min={0}
                      value={draft[key as CurrencyKey]}
                      onChange={(e) =>
                        setDraft((d) => ({
                          ...d,
                          [key]: Math.max(0, parseInt(e.target.value, 10) || 0),
                        }))
                      }
                      className="hud-currency-input"
                    />
                  </div>
                ))}
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  disabled={isMutating}
                  onClick={saveCurrency}
                  className="hud-btn hud-btn--primary hud-btn--sm flex-1"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setEditCurrency(false)}
                  className="hud-btn hud-btn--ghost hud-btn--sm"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="hud-currency-row">
              {CURRENCY_DENOM.map(({ key, label, color }) => (
                <div key={key} className="hud-currency-chip" title={label}>
                  <span className="hud-currency-amount" style={{ color }}>
                    {currencies[key as CurrencyKey] ?? 0}
                  </span>
                  <span className="hud-currency-denom">{label}</span>
                </div>
              ))}
            </div>
          )}
          <Divider />
        </>
      )}

      {/* Items + Attunement counter */}
      <div className="hud-items-header">
        <SectionLabel>Items ({items.length})</SectionLabel>
        <div className="flex items-center gap-2">
          {onOpenImport && <ImportJsonButton onClick={() => onOpenImport('item')} title="Import items from 5e.tools JSON" />}
          <span className="hud-items-sub">{items.filter((i) => i.equipped).length} equipped</span>
          {items.some((i) => i.attuned) && (
            <span
              className="hud-badge hud-badge--violet"
              title={`Attuned ${items.filter((i) => i.attuned).length}/3 (max 3 attuned items)`}
            >
              Att {items.filter((i) => i.attuned).length}/3
            </span>
          )}
        </div>
      </div>

      {items.length === 0 ? (
        <p className="hud-empty">No items</p>
      ) : (
        <div className="hud-item-list">
          {items.map((item) => {
            const name = item.customName ?? item.srdItemName ?? 'Unknown';
            const isEditQty = editingQtyId === item.id;
            return (
              <div key={item.id} className="hud-item-row">
                {onUpdateItem && (
                  <button
                    type="button"
                    disabled={isMutating}
                    onClick={() => onUpdateItem(item.id, { equipped: !item.equipped })}
                    className={`hud-equip-btn ${item.equipped ? 'hud-equip-btn--on' : ''}`}
                    title={item.equipped ? 'Unequip' : 'Equip'}
                  >
                    {item.equipped ? 'Eq' : '—'}
                  </button>
                )}
                <span
                  className={`hud-item-name min-w-0 flex-1 truncate ${!item.equipped ? 'opacity-60' : ''}`}
                  title={item.notes ?? name}
                >
                  {name}
                </span>
                {item.attuned && <span className="hud-badge hud-badge--violet">Att</span>}
                {isEditQty ? (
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
                      }
                      if (e.key === 'Escape') setEditingQtyId(null);
                    }}
                    className="hud-qty-input"
                  />
                ) : (
                  <button
                    type="button"
                    disabled={!onUpdateItem || isMutating}
                    onClick={() => {
                      if (onUpdateItem) {
                        setQtyDraft(item.quantity);
                        setEditingQtyId(item.id);
                      }
                    }}
                    className="hud-qty-badge"
                  >
                    ×{item.quantity}
                  </button>
                )}
                {onDeleteItem && (
                  <button
                    type="button"
                    disabled={isMutating}
                    onClick={() => onDeleteItem(item.id)}
                    className="hud-delete-btn"
                    title="Remove"
                  >
                    <IconX size={9} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Add item */}
      {onAddItem && (
        <>
          <Divider />
          {addOpen ? (
            <div className="hud-add-form">
              <input
                type="text"
                placeholder="Item name…"
                autoFocus
                value={addName}
                onChange={(e) => setAddName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && addName.trim()) {
                    onAddItem({ customName: addName.trim(), quantity: addQty, equipped: false });
                    setAddName('');
                    setAddQty(1);
                    setAddOpen(false);
                  }
                  if (e.key === 'Escape') setAddOpen(false);
                }}
                className="hud-add-input"
              />
              <div className="flex items-center gap-2">
                <span className="hud-add-qty-label">Qty</span>
                <input
                  type="number"
                  min={1}
                  value={addQty}
                  onChange={(e) => setAddQty(Math.max(1, parseInt(e.target.value, 10) || 1))}
                  className="hud-qty-input"
                />
                <button
                  type="button"
                  disabled={!addName.trim() || isMutating}
                  onClick={() => {
                    onAddItem({ customName: addName.trim(), quantity: addQty, equipped: false });
                    setAddName('');
                    setAddQty(1);
                    setAddOpen(false);
                  }}
                  className="hud-btn hud-btn--primary hud-btn--sm"
                >
                  Add
                </button>
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  className="hud-btn hud-btn--ghost hud-btn--sm"
                >
                  ✕
                </button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => setAddOpen(true)} className="hud-add-trigger">
              + Add item
            </button>
          )}
        </>
      )}
    </div>
  );
}

// ── Main GameplayHud ──────────────────────────────────────────────────────────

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
  features = [],
  srdSpellMap = {},
  isDm = false,
  onClose,
  isLoading = false,
  onSpellSlotChange,
  onResourceChange,
  onCastSpell,
  onFeatureUse,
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
  visionRange,
  onVisionChange,
  onHeroicInspirationToggle,
  onImportSpells,
  onImportItems,
  onImportAttacks,
  onImportFeatures,
  onImportResources,
}: GameplayHudProps) {
  const [collapsed, setCollapsed] = useState(!isDm);
  const [activeTab, setActiveTab] = useState<HudTab>('vitals');
  const [importModal, setImportModal] = useState<ImportTarget | null>(null);
  const hasAnyImport = !!(onImportSpells || onImportItems || onImportAttacks || onImportFeatures || onImportResources);

  const handleCollapse = () => setCollapsed(true);

  if (!isDm && !character && !isLoading) return null;
  if (isDm && !character && !isLoading) return null;

  if (isLoading) {
    return (
      <div className="pointer-events-none absolute right-3 top-3 z-20 w-[300px] animate-pulse">
        <div
          className="h-12 rounded-xl"
          style={{ border: '1px solid rgba(30,40,64,0.8)', background: 'rgba(14,19,32,0.9)' }}
        />
      </div>
    );
  }

  if (!character) return null;

  // Combat features are those with an action type
  const combatFeatures = features.filter((f) => f.actionType !== null);

  // Tab visibility
  // Combat tab is always visible — every character can participate in combat
  const hasCombat = true;
  const hasSpells =
    spells.some((s) => s.prepared || s.known || s.alwaysPrepared) ||
    spellSlots.some((s) => s.total > 0);
  const hasInventory = items.length > 0 || currencies !== undefined || !!onAddItem;

  const tabs: TabConfig[] = [
    { id: 'vitals', label: 'Vitals', show: true },
    { id: 'combat', label: 'Combat', show: hasCombat },
    { id: 'spells', label: 'Spells', show: hasSpells },
    { id: 'skills', label: 'Skills', show: !!abilityScores },
    { id: 'inventory', label: 'Bag', show: hasInventory },
  ];

  const spellcastingAbility =
    SPELLCASTING_ABILITY_BY_CLASS[classes?.[0]?.className ?? ''] ?? undefined;

  return (
    <div className="absolute right-3 top-3 z-20 w-[300px] max-w-[calc(100vw-1.5rem)]">
      {collapsed ? (
        <MicroBar character={character} classes={classes} onExpand={() => setCollapsed(false)} />
      ) : (
        <div className="gameplay-hud">
          {/* Header */}
          <div className="gameplay-hud-header">
            <button
              type="button"
              onClick={handleCollapse}
              className="flex flex-1 items-center gap-2 text-left"
              aria-label="Collapse character HUD"
            >
              <span className={`gameplay-hud-title ${isDm ? 'gameplay-hud-title--dm' : ''}`}>
                {isDm ? 'Inspecting' : 'Character'}
              </span>
              <IconChevronUp size={9} />
            </button>

            <div className="flex items-center gap-1.5">
              {isMutating && <span className="gameplay-hud-spinner" title="Saving…" />}
              {isDm && onClose && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onClose();
                  }}
                  className="hud-close-btn"
                  aria-label="Close HUD"
                >
                  <IconX size={9} />
                </button>
              )}
            </div>
          </div>

          {/* Accent line */}
          <div className="gameplay-hud-accent" />

          {/* Identity */}
          <div className="px-3 pt-2.5 pb-1">
            <IdentityStrip character={character} classes={classes} isDm={isDm} />
          </div>

          {/* Tab bar */}
          <TabBar tabs={tabs} active={activeTab} onChange={setActiveTab} />

          {/* Tab content */}
          <div className="hud-body">
            {activeTab === 'vitals' && (
              <VitalsTab
                character={character}
                onRollDice={onRollDice}
                onRollInitiative={onRollInitiative}
                onHpChange={onHpChange}
                onShortRest={onShortRest}
                onLongRest={onLongRest}
                isMutating={isMutating}
                visionRange={visionRange}
                onVisionChange={onVisionChange}
              />
            )}
            {activeTab === 'combat' && (
              <CombatTab
                attacks={attacks}
                abilityScores={abilityScores}
                proficiencyBonus={character.proficiencyBonus ?? 2}
                spellSlots={spellSlots}
                resources={resources}
                spells={spells}
                srdSpellMap={srdSpellMap}
                features={features}
                classes={classes}
                onRollDice={onRollDice}
                onSpellSlotChange={onSpellSlotChange}
                onResourceChange={onResourceChange}
                onCastSpell={onCastSpell}
                onFeatureUse={onFeatureUse}
                isMutating={isMutating}
                heroicInspiration={character.heroicInspiration}
                onHeroicInspirationToggle={onHeroicInspirationToggle}
                onOpenImport={hasAnyImport ? setImportModal : undefined}
              />
            )}
            {activeTab === 'spells' && (
              <SpellsTab
                spells={spells}
                srdSpellMap={srdSpellMap}
                spellSlots={spellSlots}
                onCastSpell={onCastSpell}
                onSpellSlotChange={onSpellSlotChange}
                onRollDice={onRollDice}
                abilityScores={abilityScores}
                spellcastingAbility={spellcastingAbility}
                proficiencyBonus={character.proficiencyBonus ?? 2}
                isMutating={isMutating}
                onOpenImport={hasAnyImport ? setImportModal : undefined}
              />
            )}
            {activeTab === 'skills' && abilityScores && (
              <SkillsTab
                abilityScores={abilityScores}
                skills={skills}
                proficiencyBonus={character.proficiencyBonus ?? 2}
                onRollDice={onRollDice}
              />
            )}
            {activeTab === 'inventory' && (
              <InventoryTab
                items={items}
                currencies={currencies}
                onCurrencyChange={onCurrencyChange}
                onAddItem={onAddItem}
                onUpdateItem={onUpdateItem}
                onDeleteItem={onDeleteItem}
                isMutating={isMutating}
                onOpenImport={hasAnyImport ? setImportModal : undefined}
              />
            )}
          </div>
        </div>
      )}

      {/* Import JSON modal */}
      {importModal && (
        <ImportJsonModal
          target={importModal}
          onClose={() => setImportModal(null)}
          onImportSpells={onImportSpells}
          onImportItems={onImportItems}
          onImportAttacks={onImportAttacks}
          onImportFeatures={onImportFeatures}
          onImportResources={onImportResources}
        />
      )}
    </div>
  );
}
