// ---------------------------------------------------------------------------
// GameplayHud — Redesigned dark-fantasy gameplay overlay
//
// Collapsed → GlowBar: portrait HP-ring + name + HP text + AC badge
// Expanded  → Tabbed panel: Vitals | Combat | Spells | Skills | Bag
//
// Design language: obsidian dark glass, crimson/gold fantasy accents,
//                  school-coloured spell bars, glowing pip slots.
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
  SrdSpell,
} from '../../types';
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

// ── Types ──────────────────────────────────────────────────────────────────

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
  visionRange?: number;
  onVisionChange?: (newFeet: number) => void;
  onHeroicInspirationToggle?: () => void;
}

type HudTab = 'vitals' | 'combat' | 'spells' | 'skills' | 'inventory';
type RollMode = 'normal' | 'advantage' | 'disadvantage';

// ── Constants ──────────────────────────────────────────────────────────────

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

const ABILITY_KEY_MAP: Record<string, keyof CharacterAbilityScores> = {
  str: 'strength', dex: 'dexterity', con: 'constitution',
  int: 'intelligence', wis: 'wisdom', cha: 'charisma',
  strength: 'strength', dexterity: 'dexterity', constitution: 'constitution',
  intelligence: 'intelligence', wisdom: 'wisdom', charisma: 'charisma',
};

const SCHOOL_COLORS: Record<string, string> = {
  Abjuration: '#60a5fa',
  Conjuration: '#a78bfa',
  Divination: '#fcd34d',
  Enchantment: '#f9a8d4',
  Evocation: '#f87171',
  Illusion: '#818cf8',
  Necromancy: '#6ee7b7',
  Transmutation: '#fb923c',
};

const ACTION_TYPE_LABELS: Record<ActionType, string> = {
  action: 'Action',
  bonus_action: 'Bonus',
  reaction: 'Reaction',
  passive: 'Passive',
};
const ACTION_TYPE_COLORS: Record<ActionType, string> = {
  action: '#c084fc',
  bonus_action: '#fbbf24',
  reaction: '#34d399',
  passive: 'rgba(148,163,184,0.6)',
};

const CURRENCY_DENOM = [
  { key: 'copper', label: 'CP', color: '#fb923c' },
  { key: 'silver', label: 'SP', color: '#cbd5e1' },
  { key: 'electrum', label: 'EP', color: '#67e8f9' },
  { key: 'gold', label: 'GP', color: '#fbbf24' },
  { key: 'platinum', label: 'PP', color: '#e879f9' },
] as const;
type CurrencyKey = (typeof CURRENCY_DENOM)[number]['key'];

// ── Helpers ────────────────────────────────────────────────────────────────

function hpPercent(current: number, max: number): number {
  if (max <= 0) return 0;
  return Math.min(100, Math.max(0, (current / max) * 100));
}

function hpColor(pct: number): string {
  if (pct > 60) return '#4ade80';
  if (pct > 30) return '#fbbf24';
  return '#f87171';
}

function schoolAbbr(school: string | null | undefined): string {
  if (!school) return '';
  const map: Record<string, string> = {
    Abjuration: 'Abj', Conjuration: 'Conj', Divination: 'Div',
    Enchantment: 'Ench', Evocation: 'Evoc', Illusion: 'Illu',
    Necromancy: 'Nec', Transmutation: 'Trans',
  };
  return map[school] ?? school.slice(0, 4);
}

function buildToHitNotation(bonus: number, mode: RollMode): string {
  const bp = bonus >= 0 ? `+${bonus}` : `${bonus}`;
  if (mode === 'advantage') return bonus !== 0 ? `2d20kh1${bp}` : '2d20kh1';
  if (mode === 'disadvantage') return bonus !== 0 ? `2d20kl1${bp}` : '2d20kl1';
  return bonus !== 0 ? `1d20${bp}` : '1d20';
}

function attackToHitNotation(
  atk: CharacterAttack, scores: CharacterAbilityScores, prof: number, mode: RollMode = 'normal',
): string {
  const key = ABILITY_KEY_MAP[atk.ability ?? 'str'] ?? 'strength';
  const mod = abilityModifier((scores[key] as number) ?? 10);
  const total = mod + (atk.proficient ? prof : 0) + (atk.magicBonus ?? 0);
  return buildToHitNotation(total, mode);
}

function attackDamageNotation(atk: CharacterAttack, scores: CharacterAbilityScores): string | null {
  if (!atk.damageDice) return null;
  let mod = atk.magicBonus ?? 0;
  const raw = atk.damageAbility ?? 'none';
  if (raw !== 'none') {
    const key = ABILITY_KEY_MAP[raw] ?? 'strength';
    mod += abilityModifier((scores[key] as number) ?? 10);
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
      const mod = abilityModifier((scores[key] as number) ?? 10);
      if (mod !== 0) return mod > 0 ? `${srd.damage}+${mod}` : `${srd.damage}${mod}`;
    }
  }
  return srd.damage;
}

function buildClassLabel(classes?: CharacterClass[]): string {
  if (!classes || classes.length === 0) return '';
  if (classes.length === 1) {
    const cls = classes[0]!;
    return `${cls.className} ${cls.level}`;
  }
  return classes.map((c) => `${c.className} ${c.level}`).join(' / ');
}

function totalLevel(classes?: CharacterClass[]): number {
  if (!classes || classes.length === 0) return 0;
  return classes.reduce((sum, c) => sum + c.level, 0);
}

// ── SVG Icons ──────────────────────────────────────────────────────────────

function IconD20({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden>
      <polygon points="10,1 18,6 18,14 10,19 2,14 2,6" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" fill="none" />
      <polygon points="10,4 15,7 15,13 10,16 5,13 5,7" fill="currentColor" opacity="0.15" />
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
      <path d="M10 2L14 6L12 4L10 2Z" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" fill="currentColor" opacity="0.6" />
      <path d="M3 13L2 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M6 11L4 13" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" opacity="0.5" />
    </svg>
  );
}

function IconShield({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 18" fill="none" aria-hidden>
      <path d="M8 1L1 4V9C1 13.4 4.1 16.7 8 18C11.9 16.7 15 13.4 15 9V4L8 1Z"
        fill="currentColor" opacity="0.15" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  );
}

function IconEye({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 14" fill="none" aria-hidden>
      <path d="M1 7C1 7 4 1 10 1C16 1 19 7 19 7C19 7 16 13 10 13C4 13 1 7 1 7Z"
        stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" fill="currentColor" opacity="0.1" />
      <circle cx="10" cy="7" r="2.5" stroke="currentColor" strokeWidth="1.4" fill="currentColor" opacity="0.2" />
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

function IconChevronDown({ size = 10 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 10 6" fill="none" aria-hidden>
      <path d="M1 1L5 5L9 1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function IconChevronUp({ size = 10 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 10 6" fill="none" aria-hidden>
      <path d="M9 5L5 1L1 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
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

// ── Portrait Ring (animated HP arc) ───────────────────────────────────────

function PortraitRing({
  character, size = 44, hpPct, level,
}: {
  character: Character;
  size?: number;
  hpPct: number;
  level?: number;
}) {
  const r = (size - 5) / 2;
  const circ = 2 * Math.PI * r;
  const fill = circ * (hpPct / 100);
  const color = hpColor(hpPct);

  return (
    <div className="hud-portrait-ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}
        className="hud-ring-svg" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r}
          fill="none" stroke="rgba(30,40,64,0.9)" strokeWidth="2.5" />
        <circle cx={size / 2} cy={size / 2} r={r}
          fill="none" stroke={color} strokeWidth="2.5"
          strokeDasharray={`${fill} ${circ}`}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: 'stroke-dasharray 0.5s ease, stroke 0.4s ease', filter: `drop-shadow(0 0 4px ${color}88)` }}
        />
      </svg>
      <div className="hud-ring-inner" style={{ width: size - 9, height: size - 9 }}>
        {character.portraitUrl ? (
          <img src={character.portraitUrl} alt={character.name}
            style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }} />
        ) : (
          <span className="hud-ring-initial">{character.name.charAt(0).toUpperCase()}</span>
        )}
      </div>
      {level !== undefined && level > 0 && (
        <div className="hud-ring-level">{level}</div>
      )}
    </div>
  );
}

// ── Glow Bar (collapsed micro-bar) ────────────────────────────────────────

function GlowBar({
  character, classes, onExpand,
}: {
  character: Character;
  classes?: CharacterClass[];
  onExpand: () => void;
}) {
  const pct = hpPercent(character.hitPointsCurrent, character.hitPointsMax);
  const classLabel = buildClassLabel(classes);
  const lvl = totalLevel(classes);
  const color = hpColor(pct);

  return (
    <button onClick={onExpand} className="hud-glow-bar" aria-label="Expand character HUD">
      <PortraitRing character={character} size={40} hpPct={pct} level={lvl} />

      <div className="hud-glow-info">
        <div className="hud-glow-name-row">
          <span className="hud-glow-name">{character.name}</span>
          {classLabel && <span className="hud-glow-class">{classLabel}</span>}
        </div>
        <div className="hud-glow-hp-track">
          <div className="hud-glow-hp-fill" style={{
            width: `${pct}%`,
            background: color,
            boxShadow: pct <= 30 ? `0 0 6px ${color}88` : 'none',
          }} />
        </div>
        <div className="hud-glow-hp-text">
          <span style={{ color, fontWeight: 700 }}>{character.hitPointsCurrent}</span>
          <span className="hud-glow-hp-sep">/{character.hitPointsMax} HP</span>
          {character.hitPointsTemp > 0 && (
            <span className="hud-glow-hp-temp">+{character.hitPointsTemp}</span>
          )}
        </div>
      </div>

      <div className="hud-glow-ac" title="Armor Class">
        <IconShield size={9} />
        <span className="hud-glow-ac-val">{character.armorClass}</span>
      </div>

      {character.heroicInspiration && (
        <span className="hud-glow-star" title="Heroic Inspiration active">★</span>
      )}

      <span className="hud-glow-chevron"><IconChevronDown size={9} /></span>
    </button>
  );
}

// ── Tab Bar ────────────────────────────────────────────────────────────────

interface TabConfig {
  id: HudTab;
  icon: string;
  label: string;
  show: boolean;
}

function TabBar({ tabs, active, onChange }: {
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
          title={t.label}
        >
          <span className="hud-tab-icon">{t.icon}</span>
          <span className="hud-tab-label">{t.label}</span>
        </button>
      ))}
    </div>
  );
}

// ── Section heading ────────────────────────────────────────────────────────

function SectionHead({ children }: { children: React.ReactNode }) {
  return <p className="hud-section-head">{children}</p>;
}

function Divider() {
  return <div className="hud-divider" />;
}

// ── HP Editor Card ─────────────────────────────────────────────────────────

function HpEditor({
  character, onHpChange, isMutating,
}: {
  character: Character;
  onHpChange?: (current: number, temp: number) => void;
  isMutating?: boolean;
}) {
  const pct = hpPercent(character.hitPointsCurrent, character.hitPointsMax);
  const color = hpColor(pct);

  const [editingHp, setEditingHp] = useState(false);
  const [hpDraft, setHpDraft] = useState('');
  const [editingTemp, setEditingTemp] = useState(false);
  const [tempDraft, setTempDraft] = useState('');
  const hpRef = useRef<HTMLInputElement>(null);
  const tempRef = useRef<HTMLInputElement>(null);

  const startHp = useCallback(() => {
    if (!onHpChange) return;
    setHpDraft(String(character.hitPointsCurrent));
    setEditingHp(true);
    setTimeout(() => hpRef.current?.select(), 0);
  }, [onHpChange, character.hitPointsCurrent]);

  const commitHp = useCallback(() => {
    const v = parseInt(hpDraft, 10);
    const next = isNaN(v) ? character.hitPointsCurrent : Math.max(0, Math.min(v, character.hitPointsMax));
    onHpChange?.(next, character.hitPointsTemp);
    setEditingHp(false);
  }, [hpDraft, character, onHpChange]);

  const startTemp = useCallback(() => {
    if (!onHpChange) return;
    setTempDraft(String(character.hitPointsTemp));
    setEditingTemp(true);
    setTimeout(() => tempRef.current?.select(), 0);
  }, [onHpChange, character.hitPointsTemp]);

  const commitTemp = useCallback(() => {
    const v = parseInt(tempDraft, 10);
    onHpChange?.(character.hitPointsCurrent, isNaN(v) ? 0 : Math.max(0, v));
    setEditingTemp(false);
  }, [tempDraft, character, onHpChange]);

  const statusLabel =
    pct <= 0 ? 'Unconscious' :
    pct <= 25 ? 'Near Death' :
    pct <= 50 ? 'Bloodied' :
    pct <= 75 ? 'Wounded' :
    'Healthy';

  return (
    <div className="hud-hp-card">
      {/* Main HP display */}
      <div className="hud-hp-main">
        <div className="hud-hp-nums">
          {editingHp ? (
            <input ref={hpRef} type="number" value={hpDraft}
              onChange={(e) => setHpDraft(e.target.value)}
              onBlur={commitHp}
              onKeyDown={(e) => { if (e.key === 'Enter') commitHp(); if (e.key === 'Escape') setEditingHp(false); }}
              className="hud-hp-input" disabled={isMutating} />
          ) : (
            <button type="button"
              onClick={onHpChange ? startHp : undefined}
              className={`hud-hp-big ${onHpChange ? 'hud-hp-big--edit' : ''}`}
              style={{ color }}
              title={onHpChange ? 'Click to edit HP' : undefined}>
              {character.hitPointsCurrent}
            </button>
          )}
          <span className="hud-hp-sep">/</span>
          <span className="hud-hp-max">{character.hitPointsMax}</span>
          <span className="hud-hp-unit">HP</span>
        </div>

        <div className="hud-hp-status-col">
          <span className="hud-hp-status-label" style={{ color: `${color}cc` }}>{statusLabel}</span>
          <span className="hud-hp-pct">{Math.round(pct)}%</span>
        </div>
      </div>

      {/* HP bar */}
      <div className="hud-hp-track">
        <div className="hud-hp-fill" style={{
          width: `${pct}%`,
          background: `linear-gradient(90deg, ${color}66, ${color})`,
          boxShadow: pct <= 30 ? `0 0 8px ${color}55` : 'none',
        }} />
        {character.hitPointsTemp > 0 && (
          <div className="hud-hp-temp-fill" style={{
            width: `${Math.min(100, (character.hitPointsTemp / character.hitPointsMax) * 100)}%`,
          }} />
        )}
      </div>

      {/* Temp HP */}
      <div className="hud-hp-temp-row">
        {editingTemp ? (
          <input ref={tempRef} type="number" value={tempDraft}
            onChange={(e) => setTempDraft(e.target.value)}
            onBlur={commitTemp}
            onKeyDown={(e) => { if (e.key === 'Enter') commitTemp(); if (e.key === 'Escape') setEditingTemp(false); }}
            className="hud-hp-input hud-hp-input--temp" disabled={isMutating} />
        ) : character.hitPointsTemp > 0 ? (
          <button type="button"
            onClick={onHpChange ? startTemp : undefined}
            className={`hud-hp-temp-badge ${onHpChange ? 'hud-hp-temp-badge--edit' : ''}`}
            title={onHpChange ? 'Click to edit temp HP' : undefined}>
            +{character.hitPointsTemp} Temp HP
          </button>
        ) : onHpChange ? (
          <button type="button" onClick={startTemp} className="hud-thp-add">+ Add Temp HP</button>
        ) : null}
      </div>
    </div>
  );
}

// ── Stat Grid 2×2 ──────────────────────────────────────────────────────────

function StatGrid({
  character, onRollDice, onRollInitiative,
}: {
  character: Character;
  onRollDice?: (n: string, label: string) => void;
  onRollInitiative?: () => void;
}) {
  const bonus = character.initiativeBonus ?? 0;
  const initNotation = bonus >= 0 ? `1d20+${bonus}` : `1d20${bonus}`;

  const handleInit = () => {
    onRollDice?.(initNotation, 'Initiative');
    onRollInitiative?.();
  };

  return (
    <div className="hud-stat-grid">
      {/* AC */}
      <div className="hud-stat-tile" title="Armor Class">
        <span className="hud-stat-tile-icon" style={{ color: '#fbbf24' }}><IconShield size={12} /></span>
        <span className="hud-stat-tile-val">{character.armorClass}</span>
        <span className="hud-stat-tile-lbl">AC</span>
      </div>
      {/* Speed */}
      <div className="hud-stat-tile" title="Movement speed">
        <span className="hud-stat-tile-icon" style={{ color: '#60a5fa' }}>⚡</span>
        <span className="hud-stat-tile-val">{character.speed?.walk ?? 30}ft</span>
        <span className="hud-stat-tile-lbl">Speed</span>
      </div>
      {/* Initiative */}
      {(onRollDice || onRollInitiative) ? (
        <button type="button" onClick={handleInit} className="hud-stat-tile hud-stat-tile--roll" title="Roll initiative (1d20 + DEX modifier)">
          <span className="hud-stat-tile-icon" style={{ color: '#f87171' }}><IconD20 size={12} /></span>
          <span className="hud-stat-tile-val">{formatModifier(bonus)}</span>
          <span className="hud-stat-tile-lbl">Initiative</span>
        </button>
      ) : (
        <div className="hud-stat-tile" title="Initiative bonus">
          <span className="hud-stat-tile-icon" style={{ color: '#f87171' }}><IconD20 size={12} /></span>
          <span className="hud-stat-tile-val">{formatModifier(bonus)}</span>
          <span className="hud-stat-tile-lbl">Initiative</span>
        </div>
      )}
      {/* Prof Bonus */}
      <div className="hud-stat-tile" title="Proficiency Bonus — added to proficient skills, attacks, and saves">
        <span className="hud-stat-tile-icon" style={{ color: '#a78bfa' }}>✦</span>
        <span className="hud-stat-tile-val">{formatModifier(character.proficiencyBonus ?? 2)}</span>
        <span className="hud-stat-tile-lbl">Prof</span>
      </div>
    </div>
  );
}

// ── Vision Control ─────────────────────────────────────────────────────────

const VISION_PRESETS = [30, 60, 120] as const;

function VisionControl({
  visionRange, onVisionChange, disabled,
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
      onVisionChange!(Math.round(v / 5) * 5);
    }
    setEditing(false);
  };

  const visionLabel =
    visionRange <= 30 ? 'Normal' :
    visionRange <= 60 ? 'Darkvision' :
    'Superior Darkvision';

  return (
    <div className="hud-vision-row">
      <span className="hud-vision-icon"><IconEye size={12} /></span>
      <div className="hud-vision-body">
        {editing ? (
          <div className="hud-vision-edit-row">
            <input ref={inputRef} type="number" min={5} max={600} step={5}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={commit}
              onKeyDown={(e) => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') setEditing(false); }}
              className="hud-vision-input" disabled={disabled} />
            <span className="hud-vision-ft">ft</span>
            {VISION_PRESETS.map((p) => (
              <button key={p} type="button"
                onClick={() => { onVisionChange!(p); setEditing(false); }}
                className={`hud-vision-preset ${visionRange === p ? 'hud-vision-preset--active' : ''}`}>
                {p}
              </button>
            ))}
          </div>
        ) : (
          <button type="button"
            onClick={canEdit ? startEdit : undefined}
            disabled={disabled || !canEdit}
            className={`hud-vision-btn ${canEdit ? 'hud-vision-btn--edit' : ''}`}
            title={canEdit ? 'Click to change vision range' : undefined}>
            <span className="hud-vision-val">{visionRange} ft</span>
            <span className="hud-vision-type">{visionLabel}</span>
          </button>
        )}
      </div>
    </div>
  );
}

// ── Vitals Tab ─────────────────────────────────────────────────────────────

function VitalsTab({
  character, onRollDice, onRollInitiative, onHpChange,
  onShortRest, onLongRest, isMutating, visionRange, onVisionChange,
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
  const [confirm, setConfirm] = useState<'short' | 'long' | null>(null);

  return (
    <div className="hud-tab-content">
      <HpEditor character={character} onHpChange={onHpChange} isMutating={isMutating} />
      <StatGrid character={character} onRollDice={onRollDice} onRollInitiative={onRollInitiative} />

      {visionRange !== undefined && (
        <VisionControl visionRange={visionRange} onVisionChange={onVisionChange} disabled={isMutating} />
      )}

      {(onShortRest || onLongRest) && (
        <>
          <Divider />
          {confirm ? (
            <div className="hud-confirm-row">
              <span className="hud-confirm-text">
                {confirm === 'short' ? '☽ Take a Short Rest?' : '☀ Take a Long Rest?'}
              </span>
              <button type="button"
                onClick={() => { if (confirm === 'short') onShortRest?.(); else onLongRest?.(); setConfirm(null); }}
                disabled={isMutating} className="hud-btn hud-btn--primary hud-btn--sm">Confirm</button>
              <button type="button" onClick={() => setConfirm(null)} className="hud-btn hud-btn--ghost hud-btn--sm">Cancel</button>
            </div>
          ) : (
            <div className="hud-rest-row">
              {onShortRest && (
                <button type="button" disabled={isMutating} onClick={() => setConfirm('short')}
                  className="hud-btn hud-btn--rest hud-btn--rest-short flex-1">☽ Short Rest</button>
              )}
              {onLongRest && (
                <button type="button" disabled={isMutating} onClick={() => setConfirm('long')}
                  className="hud-btn hud-btn--rest hud-btn--rest-long flex-1">☀ Long Rest</button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ── Action Economy ─────────────────────────────────────────────────────────

type ActionEconomy = { action: boolean; bonusAction: boolean; reaction: boolean };

function ActionEconomyTracker({
  economy, onChange,
}: {
  economy: ActionEconomy;
  onChange: (next: ActionEconomy) => void;
}) {
  const dots = [
    { key: 'action' as const, label: 'Action', short: 'A', color: '#c084fc' },
    { key: 'bonusAction' as const, label: 'Bonus Action', short: 'B', color: '#fbbf24' },
    { key: 'reaction' as const, label: 'Reaction', short: 'R', color: '#34d399' },
  ];

  return (
    <div className="hud-economy">
      {dots.map(({ key, label, short, color }) => (
        <button key={key} type="button"
          onClick={() => onChange({ ...economy, [key]: !economy[key] })}
          className={`hud-economy-dot ${economy[key] ? 'hud-economy-dot--used' : ''}`}
          style={{ '--dot-color': color } as React.CSSProperties}
          title={`${label}: ${economy[key] ? 'used — click to restore' : 'available — click to use'}`}>
          <span className="hud-economy-letter">{short}</span>
          <span className="hud-economy-dot-label">{label}</span>
        </button>
      ))}
      <button type="button"
        onClick={() => onChange({ action: false, bonusAction: false, reaction: false })}
        className="hud-economy-reset" title="Reset all actions">↺</button>
    </div>
  );
}

// ── Adv/Disadv Toggle ─────────────────────────────────────────────────────

function AdvToggle({
  mode, onChange,
}: {
  mode: RollMode;
  onChange: (m: RollMode) => void;
}) {
  return (
    <div className="hud-adv-group">
      <button type="button"
        onClick={() => onChange(mode === 'advantage' ? 'normal' : 'advantage')}
        className={`hud-adv-btn ${mode === 'advantage' ? 'hud-adv-btn--adv hud-adv-btn--active' : ''}`}
        title="Advantage — roll 2d20, keep highest">
        <span>▲</span><span>ADV</span>
      </button>
      <div className={`hud-adv-die hud-adv-die--${mode}`}>
        <IconD20 size={16} />
      </div>
      <button type="button"
        onClick={() => onChange(mode === 'disadvantage' ? 'normal' : 'disadvantage')}
        className={`hud-adv-btn ${mode === 'disadvantage' ? 'hud-adv-btn--disadv hud-adv-btn--active' : ''}`}
        title="Disadvantage — roll 2d20, keep lowest">
        <span>▼</span><span>DIS</span>
      </button>
    </div>
  );
}

// ── Spell Slot Pips ────────────────────────────────────────────────────────

function SpellSlotRow({
  slots, onSpellSlotChange, isMutating,
}: {
  slots: CharacterSpellSlot[];
  onSpellSlotChange?: (slotLevel: number, newUsed: number) => void;
  isMutating?: boolean;
}) {
  return (
    <div className="hud-slots-grid">
      {slots.map((slot) => {
        const remaining = slot.total - slot.used;
        return (
          <div key={slot.slotLevel} className="hud-slot-entry">
            <span className="hud-slot-lvl">{slot.slotLevel}</span>
            <div className="hud-slot-pips">
              {Array.from({ length: slot.total }).map((_, i) => {
                const filled = i < remaining;
                if (onSpellSlotChange) {
                  return (
                    <button key={i} type="button" disabled={isMutating}
                      className={`hud-slot-pip ${filled ? 'hud-slot-pip--full' : 'hud-slot-pip--empty'}`}
                      title={filled ? `L${slot.slotLevel} — click to expend` : `L${slot.slotLevel} — right-click to restore`}
                      onClick={() => filled && onSpellSlotChange(slot.slotLevel, slot.used + 1)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        if (!filled) onSpellSlotChange(slot.slotLevel, Math.max(0, slot.used - 1));
                      }} />
                  );
                }
                return <span key={i} className={`hud-slot-pip ${filled ? 'hud-slot-pip--full' : 'hud-slot-pip--empty'}`} />;
              })}
            </div>
            <span className="hud-slot-count">{remaining}/{slot.total}</span>
          </div>
        );
      })}
    </div>
  );
}

// ── Concentration Block ────────────────────────────────────────────────────

function ConcentrationBlock({
  spellName, duration, onDrop,
}: {
  spellName: string;
  duration?: string | null;
  onDrop: () => void;
}) {
  return (
    <div className="hud-conc-block">
      <div className="hud-conc-header">
        <IconConcentration size={11} />
        <span className="hud-conc-title">Concentrating</span>
      </div>
      <div className="hud-conc-body">
        <span className="hud-conc-name">{spellName}</span>
        {duration && <span className="hud-conc-dur">{duration}</span>}
        <button type="button" onClick={onDrop} className="hud-btn hud-btn--ghost hud-btn--xs">Drop</button>
      </div>
    </div>
  );
}

// ── Combat Tab ─────────────────────────────────────────────────────────────

function CombatTab({
  attacks, abilityScores, proficiencyBonus: prof, spellSlots, resources,
  spells, srdSpellMap, features, classes, onRollDice, onSpellSlotChange,
  onResourceChange, onCastSpell, onFeatureUse, isMutating,
  heroicInspiration, onHeroicInspirationToggle,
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
}) {
  const [rollMode, setRollMode] = useState<RollMode>('normal');
  const [economy, setEconomy] = useState<ActionEconomy>({ action: false, bonusAction: false, reaction: false });
  const [pickerSpellId, setPickerSpellId] = useState<string | null>(null);
  const [concentrationSpellId, setConcentrationSpellId] = useState<string | null>(null);

  const activeSlots = spellSlots.filter((s) => s.total > 0);
  const availableSlots = spellSlots.filter((s) => s.total > 0 && s.used < s.total);

  const spellcastingAbility = SPELLCASTING_ABILITY_BY_CLASS[classes?.[0]?.className ?? ''] ?? undefined;
  const spellAbilityKey = spellcastingAbility ? (ABILITY_KEY_MAP[spellcastingAbility] ?? undefined) : undefined;
  const spellAbilityScore = abilityScores && spellAbilityKey ? ((abilityScores[spellAbilityKey] as number) ?? 10) : null;
  const spellAtk = spellAbilityScore !== null ? spellAttackBonus(spellAbilityScore, prof) : null;
  const saveDC = spellAbilityScore !== null ? spellSaveDC(spellAbilityScore, prof) : null;

  const activeSpells = spells.filter((s) => s.prepared || s.known || s.alwaysPrepared);
  const byLevel: Record<number, CharacterSpell[]> = {};
  for (const s of activeSpells) {
    const srd = srdSpellMap[s.spellId];
    const lvl = srd?.level ?? 0;
    if (!byLevel[lvl]) byLevel[lvl] = [];
    byLevel[lvl]!.push(s);
  }
  const spellLevels = Object.keys(byLevel).map(Number).sort((a, b) => a - b);
  const combatFeatures = features.filter((f) => f.actionType !== null);

  const handleCast = (spell: CharacterSpell, spellLevel: number, slotOverride?: number) => {
    if (!onCastSpell) return;
    const srd = srdSpellMap[spell.spellId];
    if (srd?.concentration && concentrationSpellId && concentrationSpellId !== spell.spellId) {
      const prevName = srdSpellMap[concentrationSpellId]?.name ?? concentrationSpellId;
      if (!window.confirm(`Already concentrating on ${prevName}. Replace?`)) return;
    }
    if (spellLevel === 0) { onCastSpell(spell.spellId, 0); return; }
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

  const concentratingSpell = concentrationSpellId ? spells.find((s) => s.spellId === concentrationSpellId) : null;
  const concentratingSrd = concentratingSpell ? srdSpellMap[concentratingSpell.spellId] : null;

  return (
    <div className="hud-tab-content">
      {/* Combat top row: action economy + inspiration */}
      <div className="hud-combat-top">
        <ActionEconomyTracker economy={economy} onChange={setEconomy} />
        {heroicInspiration !== undefined && (
          <button type="button"
            onClick={onHeroicInspirationToggle}
            disabled={!onHeroicInspirationToggle}
            className={`hud-inspiration-btn ${heroicInspiration ? 'hud-inspiration-btn--active' : ''}`}
            title={heroicInspiration ? 'Heroic Inspiration active — click to use' : 'No Heroic Inspiration'}>
            {heroicInspiration ? '★' : '☆'}
          </button>
        )}
      </div>

      {/* Adv/Disadv toggle */}
      {onRollDice && <AdvToggle mode={rollMode} onChange={setRollMode} />}

      {/* Spell stats */}
      {spellAtk !== null && saveDC !== null && activeSpells.length > 0 && (
        <div className="hud-spell-stats">
          <div className="hud-spell-stat-chip">
            <span className="hud-spell-stat-v">{spellAtk >= 0 ? `+${spellAtk}` : `${spellAtk}`}</span>
            <span className="hud-spell-stat-l">Spell Atk</span>
          </div>
          <div className="hud-spell-stat-chip">
            <span className="hud-spell-stat-v">{saveDC}</span>
            <span className="hud-spell-stat-l">Save DC</span>
          </div>
          {spellcastingAbility && (
            <div className="hud-spell-stat-chip hud-spell-stat-chip--ability">
              <span className="hud-spell-stat-v">
                {(ABILITY_ABBREVIATIONS as Record<string, string>)[spellcastingAbility] ?? spellcastingAbility.slice(0, 3).toUpperCase()}
              </span>
              <span className="hud-spell-stat-l">Ability</span>
            </div>
          )}
        </div>
      )}

      {/* Concentration */}
      {concentratingSpell && concentratingSrd && (
        <ConcentrationBlock
          spellName={concentratingSrd.name}
          duration={concentratingSrd.duration}
          onDrop={() => setConcentrationSpellId(null)}
        />
      )}

      {/* Attacks */}
      {attacks.length > 0 && (
        <>
          <Divider />
          <SectionHead>Attacks</SectionHead>
          <div className="hud-attacks-list">
            {attacks.slice(0, 8).map((atk) => {
              const canRoll = !!(onRollDice && abilityScores);
              const toHit = canRoll ? attackToHitNotation(atk, abilityScores!, prof, rollMode) : null;
              const dmg = canRoll ? attackDamageNotation(atk, abilityScores!) : null;
              const displayHit = toHit?.replace('2d20kh1', 'd20').replace('2d20kl1', 'd20').replace('1d20', 'd20') ?? null;

              return (
                <div key={atk.id} className="hud-attack-row"
                  title={[atk.attackType, atk.reachRange, atk.damageType, atk.notes].filter(Boolean).join(' · ') || undefined}>
                  <div className="hud-attack-left">
                    <span className="hud-attack-name">{atk.name}</span>
                    {atk.damageType && <span className="hud-attack-tag">{atk.damageType}</span>}
                  </div>
                  <div className="hud-attack-btns">
                    {toHit && displayHit && (
                      <button type="button"
                        onClick={() => onRollDice!(toHit, `${atk.name} attack${rollMode !== 'normal' ? ` (${rollMode})` : ''}`)}
                        className={`hud-roll-btn hud-roll-btn--hit ${rollMode === 'advantage' ? 'hud-roll-btn--adv' : rollMode === 'disadvantage' ? 'hud-roll-btn--disadv' : ''}`}
                        title={`To-hit: ${toHit}`}>
                        <IconD20 size={9} /><span>{displayHit}</span>
                      </button>
                    )}
                    {dmg && (
                      <button type="button"
                        onClick={() => onRollDice!(dmg, `${atk.name} damage`)}
                        className="hud-roll-btn hud-roll-btn--dmg"
                        title={`Damage: ${dmg}`}>
                        <IconSword size={9} /><span>{dmg}</span>
                      </button>
                    )}
                    {!canRoll && atk.damageDice && (
                      <span className="hud-attack-dice">{atk.damageDice}</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Spells in combat */}
      {activeSpells.length > 0 && (
        <>
          <Divider />
          <SectionHead>Spells</SectionHead>
          {spellLevels.map((lvl) => (
            <div key={lvl}>
              <p className="hud-spell-level-label">{lvl === 0 ? 'Cantrips' : `Level ${lvl}`}</p>
              {(byLevel[lvl] ?? []).map((spell) => {
                const srd = srdSpellMap[spell.spellId];
                const name = srd?.name ?? spell.spellId;
                const school = srd?.school ?? '';
                const schoolColor = SCHOOL_COLORS[school] ?? 'rgba(148,163,184,0.4)';
                const dmgN = srd ? spellDamageNotation(srd, abilityScores, spellcastingAbility) : null;
                const isOpen = pickerSpellId === spell.spellId;
                const isConc = concentrationSpellId === spell.spellId;
                const spellAtkNotation = srd?.attackType && srd.attackType !== 'none' && spellAtk !== null
                  ? buildToHitNotation(spellAtk, rollMode) : null;

                return (
                  <div key={spell.id}>
                    <div className={`hud-spell-row ${isConc ? 'hud-spell-row--conc' : ''}`}
                      title={[srd?.school, srd?.castingTime, srd?.range, srd?.duration].filter(Boolean).join(' · ') || undefined}>
                      <div className="hud-spell-school-bar" style={{ background: schoolColor }} />
                      <span className="hud-spell-name">{name}</span>
                      <div className="hud-spell-tags">
                        {schoolAbbr(school) && <span className="hud-spell-badge" style={{ color: schoolColor }}>{schoolAbbr(school)}</span>}
                        {srd?.concentration && <span className={`hud-spell-badge hud-spell-badge--conc ${isConc ? 'hud-spell-badge--conc-active' : ''}`} title="Concentration">C</span>}
                        {srd?.ritual && <span className="hud-spell-badge hud-spell-badge--ritual" title="Ritual">R</span>}
                      </div>
                      <div className="hud-spell-actions">
                        {spellAtkNotation && onRollDice && (
                          <button type="button" disabled={isMutating}
                            onClick={(e) => { e.stopPropagation(); onRollDice(spellAtkNotation, `${name} spell attack`); }}
                            className={`hud-roll-btn hud-roll-btn--hit hud-roll-btn--xs ${rollMode === 'advantage' ? 'hud-roll-btn--adv' : rollMode === 'disadvantage' ? 'hud-roll-btn--disadv' : ''}`}>
                            <IconD20 size={8} /><span>Atk</span>
                          </button>
                        )}
                        {dmgN && onRollDice && (
                          <button type="button" disabled={isMutating}
                            onClick={(e) => { e.stopPropagation(); onRollDice(dmgN, `${name} damage`); }}
                            className="hud-roll-btn hud-roll-btn--dmg hud-roll-btn--xs">
                            <IconSword size={8} /><span>{dmgN}</span>
                          </button>
                        )}
                        {onCastSpell && (
                          <button type="button" disabled={isMutating}
                            onClick={() => handleCast(spell, lvl)}
                            className={`hud-cast-btn ${isOpen ? 'hud-cast-btn--open' : ''} ${isConc ? 'hud-cast-btn--conc' : ''}`}>
                            {lvl === 0 ? 'Cast' : isOpen ? '▾' : 'Cast'}
                          </button>
                        )}
                      </div>
                    </div>
                    {isOpen && onCastSpell && lvl > 0 && (
                      <div className="hud-slot-picker">
                        <span className="hud-slot-picker-lbl">Upcast to:</span>
                        {availableSlots.filter((s) => s.slotLevel >= lvl).map((s) => (
                          <button key={s.slotLevel} type="button" disabled={isMutating}
                            onClick={() => handleCast(spell, lvl, s.slotLevel)}
                            className="hud-slot-pick-btn">L{s.slotLevel}</button>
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
          ))}
        </>
      )}

      {/* Spell Slots */}
      {activeSlots.length > 0 && (
        <>
          <Divider />
          <SectionHead>Spell Slots</SectionHead>
          <SpellSlotRow slots={activeSlots} onSpellSlotChange={onSpellSlotChange} isMutating={isMutating} />
        </>
      )}

      {/* Resources */}
      {resources.length > 0 && (
        <>
          <Divider />
          <SectionHead>Resources</SectionHead>
          <div className="hud-resources">
            {resources.map((res) => (
              <div key={res.id} className="hud-resource-row">
                <span className="hud-resource-name">{res.name}</span>
                <div className="hud-res-pips">
                  {Array.from({ length: Math.min(res.max, 12) }).map((_, i) => {
                    const filled = i < res.current;
                    if (onResourceChange) {
                      return (
                        <button key={i} type="button" disabled={isMutating}
                          className={`hud-res-pip ${filled ? 'hud-res-pip--full' : ''}`}
                          title={filled ? 'Click to expend' : 'Right-click to restore'}
                          onClick={() => filled && onResourceChange(res.id, Math.max(0, res.current - 1))}
                          onContextMenu={(e) => { e.preventDefault(); if (!filled) onResourceChange(res.id, Math.min(res.max, res.current + 1)); }} />
                      );
                    }
                    return <span key={i} className={`hud-res-pip ${filled ? 'hud-res-pip--full' : ''}`} />;
                  })}
                  {res.max > 12 && <span className="hud-res-count">{res.current}/{res.max}</span>}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Combat Features */}
      {combatFeatures.length > 0 && (
        <>
          <Divider />
          <SectionHead>Abilities</SectionHead>
          <div className="hud-features">
            {(['action', 'bonus_action', 'reaction', 'passive'] as ActionType[]).map((type) => {
              const group = combatFeatures.filter((f) => f.actionType === type);
              if (group.length === 0) return null;
              return (
                <div key={type} className="hud-feature-group">
                  <p className="hud-feature-type-label" style={{ color: ACTION_TYPE_COLORS[type] }}>
                    <span className="hud-feature-dot" style={{ background: ACTION_TYPE_COLORS[type] }} />
                    {ACTION_TYPE_LABELS[type]}
                  </p>
                  {group.map((feat) => (
                    <div key={feat.id} className="hud-feature-row">
                      <div className="hud-feature-info">
                        <span className="hud-feature-name">{feat.name}</span>
                        {feat.source && <span className="hud-feature-source">{feat.source}</span>}
                      </div>
                      {feat.usesMax !== null && (
                        <div className="hud-res-pips">
                          {Array.from({ length: Math.min(feat.usesMax, 10) }).map((_, i) => {
                            const filled = i < (feat.usesRemaining ?? 0);
                            if (onFeatureUse) {
                              return (
                                <button key={i} type="button" disabled={isMutating || !filled}
                                  className={`hud-res-pip ${filled ? 'hud-res-pip--full' : ''}`}
                                  onClick={() => filled && onFeatureUse(feat.id)}
                                  title={filled ? 'Click to use' : 'Expended'} />
                              );
                            }
                            return <span key={i} className={`hud-res-pip ${filled ? 'hud-res-pip--full' : ''}`} />;
                          })}
                          {feat.usesMax > 10 && <span className="hud-res-count">{feat.usesRemaining ?? 0}/{feat.usesMax}</span>}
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

      {attacks.length === 0 && activeSlots.length === 0 && resources.length === 0 &&
        activeSpells.length === 0 && combatFeatures.length === 0 && (
        <p className="hud-empty">No combat data yet</p>
      )}
    </div>
  );
}

// ── Spells Tab ─────────────────────────────────────────────────────────────

function SpellsTab({
  spells, srdSpellMap, spellSlots, onCastSpell, onSpellSlotChange,
  onRollDice, abilityScores, spellcastingAbility, proficiencyBonus, isMutating,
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
}) {
  const [pickerSpellId, setPickerSpellId] = useState<string | null>(null);
  const [concentrationSpellId, setConcentrationSpellId] = useState<string | null>(null);

  const active = spells.filter((s) => s.prepared || s.known || s.alwaysPrepared);
  const activeSlots = spellSlots.filter((s) => s.total > 0);
  const availableSlots = spellSlots.filter((s) => s.total > 0 && s.used < s.total);

  const prof = proficiencyBonus ?? 2;
  const spellAbilityScore = abilityScores && spellcastingAbility
    ? abilityScores[ABILITY_KEY_MAP[spellcastingAbility] ?? 'intelligence'] ?? 10
    : 10;
  const spellAtk = typeof spellAbilityScore === 'number' ? Math.floor((spellAbilityScore - 10) / 2) + prof : null;
  const saveDC = spellAtk !== null ? 8 + spellAtk : null;

  const byLevel: Record<number, CharacterSpell[]> = {};
  for (const s of active) {
    const srd = srdSpellMap[s.spellId];
    const lvl = srd?.level ?? 0;
    if (!byLevel[lvl]) byLevel[lvl] = [];
    byLevel[lvl]!.push(s);
  }
  const levels = Object.keys(byLevel).map(Number).sort((a, b) => a - b);

  const handleCast = (spell: CharacterSpell, spellLevel: number, slotOverride?: number) => {
    if (!onCastSpell) return;
    const srd = srdSpellMap[spell.spellId];
    if (srd?.concentration && concentrationSpellId && concentrationSpellId !== spell.spellId) {
      const prevName = srdSpellMap[concentrationSpellId]?.name ?? concentrationSpellId;
      if (!window.confirm(`Already concentrating on ${prevName}. Replace?`)) return;
    }
    if (spellLevel === 0) { onCastSpell(spell.spellId, 0); return; }
    const targetLevel = slotOverride ?? spellLevel;
    const slots = availableSlots.filter((s) => s.slotLevel >= spellLevel);
    if (slotOverride !== undefined) {
      onCastSpell(spell.spellId, slotOverride);
      setPickerSpellId(null);
      if (srd?.concentration) setConcentrationSpellId(spell.spellId);
      return;
    }
    if (slots.length === 0) { onCastSpell(spell.spellId, targetLevel); if (srd?.concentration) setConcentrationSpellId(spell.spellId); return; }
    if (slots.length === 1 && slots[0]) {
      onCastSpell(spell.spellId, slots[0].slotLevel);
      setPickerSpellId(null);
      if (srd?.concentration) setConcentrationSpellId(spell.spellId);
      return;
    }
    setPickerSpellId((prev) => (prev === spell.spellId ? null : spell.spellId));
  };

  if (active.length === 0 && activeSlots.length === 0) {
    return <div className="hud-tab-content"><p className="hud-empty">No prepared spells</p></div>;
  }

  const concentratingSpell = concentrationSpellId ? spells.find((s) => s.spellId === concentrationSpellId) : null;
  const concentratingSrd = concentratingSpell ? srdSpellMap[concentratingSpell.spellId] : null;

  return (
    <div className="hud-tab-content">
      {/* Spell stats header */}
      {abilityScores && (spellAtk !== null || saveDC !== null) && (
        <div className="hud-spell-stats">
          {spellAtk !== null && (
            <div className="hud-spell-stat-chip">
              <span className="hud-spell-stat-v">{spellAtk >= 0 ? `+${spellAtk}` : `${spellAtk}`}</span>
              <span className="hud-spell-stat-l">Atk Bonus</span>
            </div>
          )}
          {saveDC !== null && (
            <div className="hud-spell-stat-chip">
              <span className="hud-spell-stat-v">{saveDC}</span>
              <span className="hud-spell-stat-l">Save DC</span>
            </div>
          )}
          {spellcastingAbility && (
            <div className="hud-spell-stat-chip hud-spell-stat-chip--ability">
              <span className="hud-spell-stat-v">
                {(ABILITY_ABBREVIATIONS as Record<string, string>)[spellcastingAbility] ?? spellcastingAbility.slice(0, 3).toUpperCase()}
              </span>
              <span className="hud-spell-stat-l">Ability</span>
            </div>
          )}
        </div>
      )}

      {/* Concentration */}
      {concentratingSpell && concentratingSrd && (
        <ConcentrationBlock
          spellName={concentratingSrd.name}
          duration={concentratingSrd.duration}
          onDrop={() => setConcentrationSpellId(null)}
        />
      )}

      {/* Spell slots overview */}
      {activeSlots.length > 0 && (
        <>
          <SectionHead>Spell Slots</SectionHead>
          <SpellSlotRow slots={activeSlots} onSpellSlotChange={onSpellSlotChange} isMutating={isMutating} />
          {active.length > 0 && <Divider />}
        </>
      )}

      {/* Spells by level */}
      {levels.map((lvl) => (
        <div key={lvl}>
          <p className="hud-spell-level-label">◆ {lvl === 0 ? 'Cantrips' : `Level ${lvl}`}</p>
          {(byLevel[lvl] ?? []).map((spell) => {
            const srd = srdSpellMap[spell.spellId];
            const name = srd?.name ?? spell.spellId;
            const school = srd?.school ?? '';
            const schoolColor = SCHOOL_COLORS[school] ?? 'rgba(148,163,184,0.4)';
            const dmgN = srd ? spellDamageNotation(srd, abilityScores, spellcastingAbility) : null;
            const isOpen = pickerSpellId === spell.spellId;
            const isConc = concentrationSpellId === spell.spellId;
            const spellAtkNotation = srd?.attackType && srd.attackType !== 'none' && spellAtk !== null
              ? buildToHitNotation(spellAtk, 'normal') : null;

            return (
              <div key={spell.id}>
                <div className={`hud-spell-row ${isConc ? 'hud-spell-row--conc' : ''}`}
                  title={[srd?.school, srd?.castingTime, srd?.range, srd?.duration].filter(Boolean).join(' · ') || undefined}>
                  <div className="hud-spell-school-bar" style={{ background: schoolColor }} />
                  <span className="hud-spell-name">{name}</span>
                  <div className="hud-spell-tags">
                    {srd?.concentration && <span className={`hud-spell-badge hud-spell-badge--conc ${isConc ? 'hud-spell-badge--conc-active' : ''}`} title="Concentration">C</span>}
                    {srd?.ritual && <span className="hud-spell-badge hud-spell-badge--ritual" title="Ritual">R</span>}
                    {spell.alwaysPrepared && <span className="hud-spell-badge hud-spell-badge--always" title="Always Prepared">★</span>}
                  </div>
                  <div className="hud-spell-actions">
                    {spellAtkNotation && onRollDice && (
                      <button type="button" disabled={isMutating}
                        onClick={(e) => { e.stopPropagation(); onRollDice(spellAtkNotation, `${name} spell attack`); }}
                        className="hud-roll-btn hud-roll-btn--hit hud-roll-btn--xs">
                        <IconD20 size={8} /><span>Atk</span>
                      </button>
                    )}
                    {dmgN && onRollDice && (
                      <button type="button" disabled={isMutating}
                        onClick={(e) => { e.stopPropagation(); onRollDice(dmgN, `${name} damage`); }}
                        className="hud-roll-btn hud-roll-btn--dmg hud-roll-btn--xs">
                        <IconSword size={8} /><span>{dmgN}</span>
                      </button>
                    )}
                    {onCastSpell && (
                      <button type="button" disabled={isMutating}
                        onClick={() => handleCast(spell, lvl)}
                        className={`hud-cast-btn ${isOpen ? 'hud-cast-btn--open' : ''} ${isConc ? 'hud-cast-btn--conc' : ''}`}>
                        {lvl === 0 ? 'Cast' : isOpen ? '▾' : 'Cast'}
                      </button>
                    )}
                  </div>
                </div>
                {isOpen && onCastSpell && lvl > 0 && (
                  <div className="hud-slot-picker">
                    <span className="hud-slot-picker-lbl">Upcast to:</span>
                    {availableSlots.filter((s) => s.slotLevel >= lvl).map((s) => (
                      <button key={s.slotLevel} type="button" disabled={isMutating}
                        onClick={() => handleCast(spell, lvl, s.slotLevel)}
                        className="hud-slot-pick-btn">L{s.slotLevel}</button>
                    ))}
                    {availableSlots.filter((s) => s.slotLevel >= lvl).length === 0 && (
                      <span className="hud-no-slots">No slots available</span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

// ── Skills Tab ─────────────────────────────────────────────────────────────

function SkillsTab({
  abilityScores, skills, proficiencyBonus, onRollDice,
}: {
  abilityScores: CharacterAbilityScores;
  skills: CharacterSkill[];
  proficiencyBonus: number;
  onRollDice?: (notation: string, label: string) => void;
}) {
  const profMap = new Map(skills.map((s) => [s.skillName, s]));

  const SAVE_ABILITIES = [
    { ability: 'strength' as const, profKey: 'strengthSaveProficient' as const, abbr: 'STR', label: 'Strength' },
    { ability: 'dexterity' as const, profKey: 'dexteritySaveProficient' as const, abbr: 'DEX', label: 'Dexterity' },
    { ability: 'constitution' as const, profKey: 'constitutionSaveProficient' as const, abbr: 'CON', label: 'Constitution' },
    { ability: 'intelligence' as const, profKey: 'intelligenceSaveProficient' as const, abbr: 'INT', label: 'Intelligence' },
    { ability: 'wisdom' as const, profKey: 'wisdomSaveProficient' as const, abbr: 'WIS', label: 'Wisdom' },
    { ability: 'charisma' as const, profKey: 'charismaSaveProficient' as const, abbr: 'CHA', label: 'Charisma' },
  ];

  return (
    <div className="hud-tab-content">
      {/* Ability score strip — 6 clickable hexes */}
      <div className="hud-ability-strip">
        {ABILITY_NAMES.map((ability) => {
          const score = abilityScores[ability] as number;
          const mod = abilityModifier(score);
          const abbr = ABILITY_ABBREVIATIONS[ability];
          const label = ability.charAt(0).toUpperCase() + ability.slice(1);
          const n = mod >= 0 ? `1d20+${mod}` : `1d20${mod}`;
          return (
            <button key={ability} type="button"
              onClick={onRollDice ? () => onRollDice(n, `${label} check`) : undefined}
              className={`hud-ability-hex ${onRollDice ? 'hud-ability-hex--roll' : ''}`}
              title={`${label}: ${score} — ${formatModifier(mod)}`}>
              <span className="hud-ability-mod">{formatModifier(mod)}</span>
              <span className="hud-ability-score">{score}</span>
              <span className="hud-ability-abbr">{abbr}</span>
            </button>
          );
        })}
      </div>

      <Divider />

      {/* Saving throws — compact 2-column grid */}
      <SectionHead>
        Saving Throws
        <span className="hud-section-sub"> · PB {formatModifier(proficiencyBonus)}</span>
      </SectionHead>
      <div className="hud-saves-grid">
        {SAVE_ABILITIES.map(({ ability, profKey, abbr, label }) => {
          const isProficient = abilityScores[profKey] as boolean;
          const mod = abilityModifier(abilityScores[ability] as number);
          const bonus = isProficient ? mod + proficiencyBonus : mod;
          const n = bonus >= 0 ? `1d20+${bonus}` : `1d20${bonus}`;
          return (
            <button key={ability} type="button"
              onClick={onRollDice ? () => onRollDice(n, `${label} Save`) : undefined}
              className={`hud-save-row ${onRollDice ? 'hud-save-row--roll' : ''}`}
              title={`${label} saving throw: ${n}`}>
              <span className={`hud-save-pip ${isProficient ? 'hud-save-pip--prof' : ''}`} />
              <span className="hud-save-abbr">{abbr}</span>
              <span className="hud-save-bonus">{formatModifier(bonus)}</span>
            </button>
          );
        })}
      </div>

      <Divider />

      {/* Skills */}
      <SectionHead>Skills</SectionHead>
      <div className="hud-skill-list">
        {SKILL_NAMES.map((skillName) => {
          const entry = profMap.get(skillName);
          const proficient = entry?.proficient ?? false;
          const expertise = entry?.expertise ?? false;
          const ability = SKILL_ABILITY[skillName];
          const bonus = skillBonus(skillName, abilityScores, proficient, expertise, proficiencyBonus);
          const n = bonus >= 0 ? `1d20+${bonus}` : `1d20${bonus}`;
          return (
            <button key={skillName} type="button"
              onClick={onRollDice ? () => onRollDice(n, `${skillName} check`) : undefined}
              className={`hud-skill-row ${onRollDice ? 'hud-skill-row--roll' : ''}`}
              title={`${skillName} (${ability?.toUpperCase().slice(0, 3) ?? ''}): ${n}`}>
              <span className={`hud-skill-pip ${expertise ? 'hud-skill-pip--exp' : proficient ? 'hud-skill-pip--prof' : ''}`} />
              <span className="hud-skill-name">{skillName}</span>
              <span className="hud-skill-abil">{ability?.slice(0, 3).toUpperCase() ?? ''}</span>
              <span className="hud-skill-bonus">{formatModifier(bonus)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ── Inventory Tab ──────────────────────────────────────────────────────────

function InventoryTab({
  items, currencies, onCurrencyChange, onAddItem, onUpdateItem, onDeleteItem, isMutating,
}: {
  items: CharacterItem[];
  currencies?: CharacterCurrencies;
  onCurrencyChange?: (input: UpdateCurrenciesInput) => void;
  onAddItem?: (input: AddItemInput) => void;
  onUpdateItem?: (itemId: string, input: UpdateItemInput) => void;
  onDeleteItem?: (itemId: string) => void;
  isMutating?: boolean;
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

  return (
    <div className="hud-tab-content">
      {/* Currency */}
      {currencies !== undefined && (
        <>
          <div className="hud-currency-header">
            <SectionHead>Currency</SectionHead>
            {onCurrencyChange && !editCurrency && (
              <button type="button" onClick={() => setEditCurrency(true)} className="hud-btn hud-btn--ghost hud-btn--xs">Edit</button>
            )}
          </div>

          {editCurrency ? (
            <div className="hud-currency-editor">
              <div className="hud-currency-inputs">
                {CURRENCY_DENOM.map(({ key, label, color }) => (
                  <div key={key} className="hud-currency-field">
                    <span className="hud-currency-dot" style={{ background: color }} />
                    <span className="hud-currency-lbl" style={{ color }}>{label}</span>
                    <input type="number" min={0}
                      value={draft[key as CurrencyKey]}
                      onChange={(e) => setDraft((d) => ({ ...d, [key]: Math.max(0, parseInt(e.target.value, 10) || 0) }))}
                      className="hud-currency-input" />
                  </div>
                ))}
              </div>
              <div className="flex gap-1.5">
                <button type="button" disabled={isMutating}
                  onClick={() => { onCurrencyChange?.(draft); setEditCurrency(false); }}
                  className="hud-btn hud-btn--primary hud-btn--sm flex-1">Save</button>
                <button type="button" onClick={() => setEditCurrency(false)} className="hud-btn hud-btn--ghost hud-btn--sm">Cancel</button>
              </div>
            </div>
          ) : (
            <div className="hud-currency-row">
              {CURRENCY_DENOM.map(({ key, label, color }) => (
                <div key={key} className="hud-currency-chip" title={label}>
                  <span className="hud-currency-dot" style={{ background: color }} />
                  <span className="hud-currency-amount" style={{ color }}>{currencies[key as CurrencyKey] ?? 0}</span>
                  <span className="hud-currency-denom">{label}</span>
                </div>
              ))}
            </div>
          )}
          <Divider />
        </>
      )}

      {/* Items header */}
      <div className="hud-items-header">
        <SectionHead>Items ({items.length})</SectionHead>
        <div className="flex items-center gap-2">
          <span className="hud-items-sub">{items.filter((i) => i.equipped).length} equipped</span>
          {items.some((i) => i.attuned) && (
            <span className="hud-attunement-badge"
              title={`Attuned ${items.filter((i) => i.attuned).length}/3 — D&D 5e rules allow max 3 attuned magic items`}>
              ✦ {items.filter((i) => i.attuned).length}/3
            </span>
          )}
        </div>
      </div>

      {items.length === 0 ? (
        <p className="hud-empty">Nothing in the bag yet</p>
      ) : (
        <div className="hud-item-list">
          {items.map((item) => {
            const name = item.customName ?? item.itemId ?? 'Unknown';
            const isEditQty = editingQtyId === item.id;
            return (
              <div key={item.id} className={`hud-item-row ${!item.equipped ? 'hud-item-row--unequipped' : ''}`}>
                {onUpdateItem && (
                  <button type="button" disabled={isMutating}
                    onClick={() => onUpdateItem(item.id, { equipped: !item.equipped })}
                    className={`hud-equip-toggle ${item.equipped ? 'hud-equip-toggle--on' : ''}`}
                    title={item.equipped ? 'Unequip' : 'Equip'}>
                    {item.equipped ? '◉' : '○'}
                  </button>
                )}
                <span className="hud-item-name truncate" title={item.notes ?? name}>{name}</span>
                {item.attuned && <span className="hud-item-att" title="Attuned">✦</span>}
                {isEditQty ? (
                  <input type="number" min={1} autoFocus value={qtyDraft}
                    onChange={(e) => setQtyDraft(Math.max(1, parseInt(e.target.value, 10) || 1))}
                    onBlur={() => { onUpdateItem?.(item.id, { quantity: qtyDraft }); setEditingQtyId(null); }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') { onUpdateItem?.(item.id, { quantity: qtyDraft }); setEditingQtyId(null); }
                      if (e.key === 'Escape') setEditingQtyId(null);
                    }}
                    className="hud-qty-input" />
                ) : (
                  <button type="button" disabled={!onUpdateItem || isMutating}
                    onClick={() => { if (onUpdateItem) { setQtyDraft(item.quantity); setEditingQtyId(item.id); } }}
                    className="hud-qty-badge">×{item.quantity}</button>
                )}
                {onDeleteItem && (
                  <button type="button" disabled={isMutating}
                    onClick={() => onDeleteItem(item.id)} className="hud-item-del" title="Remove item">
                    <IconX size={8} />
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
              <input type="text" placeholder="Item name…" autoFocus value={addName}
                onChange={(e) => setAddName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && addName.trim()) {
                    onAddItem({ customName: addName.trim(), quantity: addQty, equipped: false });
                    setAddName(''); setAddQty(1); setAddOpen(false);
                  }
                  if (e.key === 'Escape') setAddOpen(false);
                }}
                className="hud-add-input" />
              <div className="hud-add-row">
                <span className="hud-add-qty-lbl">Qty</span>
                <input type="number" min={1} value={addQty}
                  onChange={(e) => setAddQty(Math.max(1, parseInt(e.target.value, 10) || 1))}
                  className="hud-qty-input" />
                <button type="button" disabled={!addName.trim() || isMutating}
                  onClick={() => { onAddItem({ customName: addName.trim(), quantity: addQty, equipped: false }); setAddName(''); setAddQty(1); setAddOpen(false); }}
                  className="hud-btn hud-btn--primary hud-btn--sm">Add</button>
                <button type="button" onClick={() => setAddOpen(false)} className="hud-btn hud-btn--ghost hud-btn--sm"><IconX size={8} /></button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => setAddOpen(true)} className="hud-add-trigger">
              <span>+</span> Add Item
            </button>
          )}
        </>
      )}
    </div>
  );
}

// ── Identity strip (expanded header) ──────────────────────────────────────

function IdentityStrip({
  character, classes, isDm,
}: {
  character: Character;
  classes?: CharacterClass[];
  isDm?: boolean;
}) {
  const pct = hpPercent(character.hitPointsCurrent, character.hitPointsMax);
  const lvl = totalLevel(classes);

  let classLabel: string;
  if (!classes || classes.length === 0) {
    classLabel = '—';
  } else if (classes.length === 1) {
    const cls = classes[0]!;
    classLabel = `${cls.className}${cls.subclassName ? ` (${cls.subclassName})` : ''} ${cls.level}`;
  } else {
    classLabel = classes.map((c) => `${c.className} ${c.level}`).join(' / ');
  }

  return (
    <div className="hud-identity">
      <PortraitRing character={character} size={46} hpPct={pct} level={lvl} />
      <div className="hud-identity-text">
        {isDm && <p className="hud-identity-dm">Inspecting</p>}
        <p className="hud-identity-name">{character.name}</p>
        <p className="hud-identity-sub">{[character.race, classLabel].filter(Boolean).join(' · ')}</p>
      </div>
    </div>
  );
}

// ── Main GameplayHud ───────────────────────────────────────────────────────

export function GameplayHud({
  character, abilityScores, classes,
  attacks = [], spellSlots = [], resources = [], spells = [],
  items = [], currencies, skills = [], features = [],
  srdSpellMap = {}, isDm = false, onClose, isLoading = false,
  onSpellSlotChange, onResourceChange, onCastSpell, onFeatureUse,
  onShortRest, onLongRest, isMutating = false,
  onCurrencyChange, onAddItem, onUpdateItem, onDeleteItem,
  onRollDice, onRollInitiative, onHpChange,
  visionRange, onVisionChange, onHeroicInspirationToggle,
}: GameplayHudProps) {
  const [collapsed, setCollapsed] = useState(!isDm);
  const [activeTab, setActiveTab] = useState<HudTab>('vitals');

  if (!isDm && !character && !isLoading) return null;
  if (isDm && !character && !isLoading) return null;

  if (isLoading) {
    return (
      <div className="hud-loading-shell">
        <div className="hud-loading-pulse" />
      </div>
    );
  }

  if (!character) return null;

  const hasSpells =
    spells.some((s) => s.prepared || s.known || s.alwaysPrepared) ||
    spellSlots.some((s) => s.total > 0);
  const hasInventory = items.length > 0 || currencies !== undefined || !!onAddItem;

  const tabs: TabConfig[] = [
    { id: 'vitals', icon: '♥', label: 'Vitals', show: true },
    { id: 'combat', icon: '⚔', label: 'Combat', show: true },
    { id: 'spells', icon: '✦', label: 'Spells', show: hasSpells },
    { id: 'skills', icon: '◎', label: 'Skills', show: !!abilityScores },
    { id: 'inventory', icon: '⊞', label: 'Bag', show: hasInventory },
  ];

  const spellcastingAbility = SPELLCASTING_ABILITY_BY_CLASS[classes?.[0]?.className ?? ''] ?? undefined;

  return (
    <div className="hud-root">
      {collapsed ? (
        <GlowBar character={character} classes={classes} onExpand={() => setCollapsed(false)} />
      ) : (
        <div className={`gameplay-hud ${isDm ? 'gameplay-hud--dm' : ''}`}>
          {/* Header */}
          <div className="gameplay-hud-header">
            <button type="button" onClick={() => setCollapsed(true)}
              className="gameplay-hud-collapse" aria-label="Collapse HUD">
              <span className={`gameplay-hud-title ${isDm ? 'gameplay-hud-title--dm' : ''}`}>
                {isDm ? 'Inspecting' : 'Character'}
              </span>
              <IconChevronUp size={9} />
            </button>
            <div className="gameplay-hud-controls">
              {isMutating && <span className="hud-spinner" title="Saving…" />}
              {isDm && onClose && (
                <button type="button"
                  onClick={(e) => { e.stopPropagation(); onClose(); }}
                  className="hud-close-btn" aria-label="Close">
                  <IconX size={9} />
                </button>
              )}
            </div>
          </div>

          {/* Accent line */}
          <div className={`gameplay-hud-accent ${isDm ? 'gameplay-hud-accent--dm' : ''}`} />

          {/* Identity */}
          <div className="hud-identity-wrap">
            <IdentityStrip character={character} classes={classes} isDm={isDm} />
          </div>

          {/* Tab bar */}
          <TabBar tabs={tabs} active={activeTab} onChange={setActiveTab} />

          {/* Tab body */}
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
