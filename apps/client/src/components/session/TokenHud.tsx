// ---------------------------------------------------------------------------
// TokenHud — Redesigned unified character + token HUD
//
// Design: "Etched Obsidian" — ultra-refined dark glass with luminous engravings.
// Minimal chrome, precise geometry, arcane energy flowing through stone channels.
//
// Modes:
//   1. Character mode  — player viewing own character (full tabs)
//   2. DM inspect mode — DM viewing any character (full tabs + Token tab)
//   3. NPC mode (DM)   — DM viewing an NPC token (HP + Token tab)
//   4. NPC mode (player)— player viewing NPC token (qualitative HP + conditions)
// ---------------------------------------------------------------------------

import { useState, useRef, useCallback, useEffect } from 'react';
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
import type { UpdateTokenInput, TokenHpEntry, TokenAura } from '@nomenomen/shared';
import { useContentDetail } from '../../hooks/useContentLibrary';
import { StatBlockClassic } from '../content/StatBlockClassic';
import type { CanvasToken } from '../map/types';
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
import { CREATURE_SIZE_PRESETS, type CreatureSizeValue } from './DmTokenPanel';
import { hpGradientColor } from './DmCombatHpSetupModal';
import { type NpcStatus, NPC_STATUS_COLORS, getNpcStatus, setNpcStatus } from './types';
import {
  DND_CONDITIONS,
  getActiveConditions,
  getActiveConditionObjects,
  hasCondition,
  toggleCondition,
  clearAllConditions,
} from './dndConditions';
import { TokenAuraEditor } from './TokenAuraEditor';

// ── SRD Item Tooltip info ─────────────────────────────────────────────────────

export interface SrdItemInfo {
  name: string;
  description?: string | null;
  type?: string;
  rarity?: string;
  damage?: string;
  damageType?: string;
  properties?: Record<string, unknown>;
  weight?: number | null;
  cost?: string | null;
  requiresAttunement?: boolean;
}

// ── Props ─────────────────────────────────────────────────────────────────────

export interface TokenHudProps {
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
  features?: CharacterFeature[];
  currencies?: CharacterCurrencies;
  srdItemMap?: Record<string, SrdItemInfo>;
  token?: CanvasToken | null;
  tokenHp?: TokenHpEntry;
  campaignId?: string;
  isDm?: boolean;
  isOwnToken?: boolean;
  isLoading?: boolean;
  onClose?: () => void;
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
  onCurrencyChange?: (input: UpdateCurrenciesInput) => void;
  onAddItem?: (input: AddItemInput) => void;
  onUpdateItem?: (itemId: string, input: UpdateItemInput) => void;
  onDeleteItem?: (itemId: string) => void;
  visionRange?: number;
  onVisionChange?: (newFeet: number) => void;
  onHeroicInspirationToggle?: () => void;
  onUpdateToken?: (tokenId: string, input: UpdateTokenInput) => void;
  onDeleteToken?: (tokenId: string) => void;
  onUpdateTokenHp?: (tokenId: string, hp: TokenHpEntry) => void;
  isSaving?: boolean;
}

// ── Types & Constants ─────────────────────────────────────────────────────────

type HudTab = 'vitals' | 'combat' | 'spells' | 'skills' | 'inventory' | 'token' | 'bestiary';
type RollMode = 'normal' | 'advantage' | 'disadvantage';
type ActionEconomy = { action: boolean; bonusAction: boolean; reaction: boolean };
type AbilityKey = 'strength' | 'dexterity' | 'constitution' | 'intelligence' | 'wisdom' | 'charisma';

const SPELL_CLASS: Record<string, keyof CharacterAbilityScores> = {
  Bard: 'charisma', Cleric: 'wisdom', Druid: 'wisdom', Paladin: 'charisma',
  Ranger: 'wisdom', Sorcerer: 'charisma', Warlock: 'charisma', Wizard: 'intelligence',
  Artificer: 'intelligence', 'Eldritch Knight': 'intelligence', 'Arcane Trickster': 'intelligence',
};

const ABILITY_KEY: Record<string, AbilityKey> = {
  str: 'strength', dex: 'dexterity', con: 'constitution', int: 'intelligence',
  wis: 'wisdom', cha: 'charisma', strength: 'strength', dexterity: 'dexterity',
  constitution: 'constitution', intelligence: 'intelligence', wisdom: 'wisdom', charisma: 'charisma',
};

const SCHOOL_CLR: Record<string, string> = {
  Abjuration: '#60a5fa', Conjuration: '#a78bfa', Divination: '#fcd34d', Enchantment: '#f9a8d4',
  Evocation: '#f87171', Illusion: '#818cf8', Necromancy: '#6ee7b7', Transmutation: '#fb923c',
};

const ACT_LABEL: Record<ActionType, string> = { action: 'Action', bonus_action: 'Bonus Action', reaction: 'Reaction', passive: 'Passive' };
const ACT_CLR: Record<ActionType, string> = { action: 'var(--color-primary)', bonus_action: 'var(--color-gold, #fbbf24)', reaction: '#5ecfb0', passive: 'var(--color-text-dim)' };

const CURRENCY = [
  { key: 'copper', label: 'CP', color: '#fb923c' },
  { key: 'silver', label: 'SP', color: '#cbd5e1' },
  { key: 'electrum', label: 'EP', color: '#67e8f9' },
  { key: 'gold', label: 'GP', color: '#fbbf24' },
  { key: 'platinum', label: 'PP', color: '#c4b5fd' },
] as const;
type CurrKey = (typeof CURRENCY)[number]['key'];

const VISION_PRESETS = [30, 60, 120] as const;

// ── Helpers ───────────────────────────────────────────────────────────────────

function hpPct(c: number, m: number): number { return m <= 0 ? 0 : Math.min(100, Math.max(0, (c / m) * 100)); }
function hpClr(p: number): string { return p > 60 ? '#4ade80' : p > 30 ? '#fbbf24' : '#f87171'; }
function schoolAbbr(s?: string | null): string {
  if (!s) return '';
  const m: Record<string, string> = { Abjuration: 'Abj', Conjuration: 'Conj', Divination: 'Div', Enchantment: 'Ench', Evocation: 'Evoc', Illusion: 'Illu', Necromancy: 'Nec', Transmutation: 'Trans' };
  return m[s] ?? s.slice(0, 4);
}
function healthLabel(p: number): string { return p > 0.75 ? 'Healthy' : p > 0.5 ? 'Wounded' : p > 0.25 ? 'Bloodied' : p > 0 ? 'Near Death' : 'Dead'; }
function classLabel(cs?: CharacterClass[]): string {
  if (!cs || cs.length === 0) return '';
  if (cs.length === 1) { const c = cs[0]!; return `${c.className} ${c.level}`; }
  return cs.map((c) => `${c.className} ${c.level}`).join(' / ');
}
function classLabelFull(cs?: CharacterClass[]): string {
  if (!cs || cs.length === 0) return '—';
  if (cs.length === 1) { const c = cs[0]!; return `${c.className}${c.subclassName ? ` (${c.subclassName})` : ''} ${c.level}`; }
  return cs.map((c) => `${c.className} ${c.level}`).join(' / ');
}
function totalLvl(cs?: CharacterClass[]): number { return cs?.reduce((s, c) => s + c.level, 0) ?? 0; }
function hitNot(bonus: number, mode: RollMode): string {
  const b = bonus >= 0 ? `+${bonus}` : `${bonus}`;
  if (mode === 'advantage') return bonus !== 0 ? `2d20kh1${b}` : '2d20kh1';
  if (mode === 'disadvantage') return bonus !== 0 ? `2d20kl1${b}` : '2d20kl1';
  return bonus !== 0 ? `1d20${b}` : '1d20';
}
function atkHitNot(atk: CharacterAttack, sc: CharacterAbilityScores, prof: number, mode: RollMode = 'normal'): string {
  const k = ABILITY_KEY[atk.ability ?? 'str'] ?? 'strength';
  const mod = abilityModifier(sc[k] ?? 10);
  return hitNot(mod + (atk.proficient ? prof : 0) + (atk.magicBonus ?? 0), mode);
}
function atkDmgNot(atk: CharacterAttack, sc: CharacterAbilityScores): string | null {
  if (!atk.damageDice) return null;
  let mod = atk.magicBonus ?? 0;
  const raw = atk.damageAbility ?? 'none';
  if (raw !== 'none') { const k = ABILITY_KEY[raw] ?? 'strength'; mod += abilityModifier(sc[k] ?? 10); }
  if (mod === 0) return atk.damageDice;
  return mod > 0 ? `${atk.damageDice}+${mod}` : `${atk.damageDice}${mod}`;
}
function spellDmgNot(srd: SrdSpell, sc?: CharacterAbilityScores, ca?: string): string | null {
  if (!srd.damage) return null;
  if (srd.attackType && ca && sc) { const k = ABILITY_KEY[ca]; if (k) { const mod = abilityModifier(sc[k] ?? 10); if (mod !== 0) return mod > 0 ? `${srd.damage}+${mod}` : `${srd.damage}${mod}`; } }
  return srd.damage;
}
function detectSize(w: number, h: number): CreatureSizeValue | 'custom' {
  const m = CREATURE_SIZE_PRESETS.find((p) => p.width === w && p.height === h);
  return m ? m.value : 'custom';
}

// ── Micro SVG Icons ───────────────────────────────────────────────────────────

function Ico20({ size = 14 }: { size?: number }) {
  return (<svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden><polygon points="10,1 18,6 18,14 10,19 2,14 2,6" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" fill="none" /><polygon points="10,4 15,7 15,13 10,16 5,13 5,7" fill="currentColor" opacity="0.12" /></svg>);
}
function IcoSword({ size = 12 }: { size?: number }) {
  return (<svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden><path d="M3 13L12 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /><path d="M10 2L14 6L12 4L10 2Z" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" fill="currentColor" opacity="0.6" /></svg>);
}
function IcoShield({ size = 12 }: { size?: number }) {
  return (<svg width={size} height={size} viewBox="0 0 16 18" fill="none" aria-hidden><path d="M8 1L1 4V9C1 13.4 4.1 16.7 8 18C11.9 16.7 15 13.4 15 9V4L8 1Z" fill="currentColor" opacity="0.12" stroke="currentColor" strokeWidth="1.2" /></svg>);
}
function IcoChevDown({ size = 10 }: { size?: number }) {
  return (<svg width={size} height={size} viewBox="0 0 10 6" fill="none" aria-hidden><path d="M1 1L5 5L9 1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>);
}
function IcoChevUp({ size = 10 }: { size?: number }) {
  return (<svg width={size} height={size} viewBox="0 0 10 6" fill="none" aria-hidden><path d="M9 5L5 1L1 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>);
}
function IcoX({ size = 10 }: { size?: number }) {
  return (<svg width={size} height={size} viewBox="0 0 10 10" fill="none" aria-hidden><path d="M1 1L9 9M9 1L1 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>);
}
function IcoConc({ size = 12 }: { size?: number }) {
  return (<svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden><circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeWidth="1.2" fill="currentColor" opacity="0.08" /><circle cx="8" cy="8" r="3" stroke="currentColor" strokeWidth="1.2" fill="currentColor" opacity="0.15" /></svg>);
}
function IcoEye({ size = 12 }: { size?: number }) {
  return (<svg width={size} height={size} viewBox="0 0 20 14" fill="none" aria-hidden><path d="M1 7C1 7 4 1 10 1C16 1 19 7 19 7C19 7 16 13 10 13C4 13 1 7 1 7Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" fill="currentColor" opacity="0.1" /><circle cx="10" cy="7" r="2.5" stroke="currentColor" strokeWidth="1.4" fill="currentColor" opacity="0.2" /></svg>);
}

// ── Shared UI Atoms ───────────────────────────────────────────────────────────

function Section({ children }: { children: React.ReactNode }) { return <p className="thud-section">{children}</p>; }
function Divider() { return <div className="thud-divider" />; }

// ── Item Tooltip ──────────────────────────────────────────────────────────────

function ItemTooltip({ srdItem }: { srdItem: SrdItemInfo }) {
  return (
    <div className="thud-item-tooltip">
      <p className="thud-item-tooltip-name">{srdItem.name}</p>
      {(srdItem.type || srdItem.rarity) && <p className="thud-item-tooltip-type">{srdItem.type}{srdItem.type && srdItem.rarity ? ' · ' : ''}{srdItem.rarity ?? ''}</p>}
      {srdItem.damage && <p className="thud-item-tooltip-damage">{srdItem.damage}{srdItem.damageType ? ` ${srdItem.damageType}` : ''}</p>}
      {(srdItem.weight || srdItem.cost) && <p className="thud-item-tooltip-meta">{srdItem.weight ? `${srdItem.weight} lb` : ''}{srdItem.weight && srdItem.cost ? ' · ' : ''}{srdItem.cost ?? ''}</p>}
      {srdItem.requiresAttunement && <p className="thud-item-tooltip-attune">Requires Attunement</p>}
      {srdItem.description && <p className="thud-item-tooltip-desc">{srdItem.description}</p>}
    </div>
  );
}

// ── Collapsed Capsule ─────────────────────────────────────────────────────────

function Capsule({ character, classes, token, tokenHp, isDm, onExpand }: {
  character?: Character; classes?: CharacterClass[]; token?: CanvasToken | null;
  tokenHp?: TokenHpEntry; isDm?: boolean; onExpand: () => void;
}) {
  if (character) {
    const p = hpPct(character.hitPointsCurrent, character.hitPointsMax);
    const color = hpClr(p);
    const r = 15; const circ = 2 * Math.PI * r;
    return (
      <button onClick={onExpand} className="thud-capsule" aria-label="Expand character HUD">
        <div className="thud-capsule__portrait">
          <svg className="thud-capsule__ring" width="34" height="34" viewBox="0 0 34 34"><circle cx="17" cy="17" r={r} fill="none" stroke="rgba(30,40,64,0.7)" strokeWidth="2" /><circle cx="17" cy="17" r={r} fill="none" stroke={color} strokeWidth="2" strokeDasharray={`${circ * p / 100} ${circ}`} strokeLinecap="round" transform="rotate(-90 17 17)" style={{ transition: 'stroke-dasharray .5s ease, stroke .4s ease', filter: `drop-shadow(0 0 3px ${color}66)` }} /></svg>
          <div className="thud-capsule__img">{character.portraitUrl ? <img src={character.portraitUrl} alt="" /> : <span>{character.name.charAt(0)}</span>}</div>
        </div>
        <div className="thud-capsule__info">
          <span className="thud-capsule__name">{character.name}</span>
          <div className="thud-capsule__sub">
            <span className="thud-capsule__hp" style={{ color }}>{character.hitPointsCurrent}<span className="thud-capsule__hpmax">/{character.hitPointsMax}</span></span>
            {character.hitPointsTemp > 0 && <span className="thud-capsule__temp">+{character.hitPointsTemp}</span>}
          </div>
        </div>
        <div className="thud-capsule__ac"><IcoShield size={9} /><span>{character.armorClass}</span></div>
        {character.heroicInspiration && <span className="thud-capsule__star" title="Heroic Inspiration">★</span>}
        <span className="thud-capsule__chevron"><IcoChevDown size={9} /></span>
      </button>
    );
  }
  if (token) {
    const hp = tokenHp ?? token.hp;
    const hasHp = hp && hp.max > 0;
    const p = hasHp ? hpPct(hp.current, hp.max) : 0;
    const conds = getActiveConditions((token.conditions as string[]) ?? []);
    return (
      <button onClick={onExpand} className="thud-capsule" aria-label="Expand token HUD">
        <div className="thud-capsule__portrait" style={{ '--ring-color': token.color ?? 'var(--color-primary)' } as React.CSSProperties}>
          <div className="thud-capsule__img" style={{ borderColor: token.color ? `${token.color}66` : 'rgba(124,92,191,0.25)' }}>
            {token.imageUrl ? <img src={token.imageUrl} alt="" /> : <span style={{ color: token.color ?? 'var(--color-primary)' }}>{token.label.charAt(0)}</span>}
          </div>
        </div>
        <div className="thud-capsule__info">
          <span className="thud-capsule__name">{token.label}</span>
          {hasHp && <div className="thud-capsule__sub">
            {isDm ? <span className="thud-capsule__hp" style={{ color: hpClr(p) }}>{hp.current}<span className="thud-capsule__hpmax">/{hp.max}</span></span> : <span style={{ color: hpGradientColor(p / 100) }}>{healthLabel(p / 100)}</span>}
          </div>}
          {!hasHp && conds.length > 0 && <span className="thud-capsule__conds">{conds.length} cond</span>}
        </div>
        <span className="thud-capsule__chevron"><IcoChevDown size={9} /></span>
      </button>
    );
  }
  return null;
}

// ── Identity Strip ────────────────────────────────────────────────────────────

function Identity({ character, classes, token, isDm, isNpc }: {
  character?: Character; classes?: CharacterClass[]; token?: CanvasToken | null; isDm?: boolean; isNpc?: boolean;
}) {
  if (character) {
    return (
      <div className="thud-identity">
        <div className="thud-identity__avatar">
          {character.portraitUrl ? <img src={character.portraitUrl} alt={character.name} /> : <span>{character.name.charAt(0)}</span>}
        </div>
        <div className="thud-identity__text">
          {isDm && <p className="thud-identity__label">Inspecting</p>}
          <p className="thud-identity__name">{character.name}</p>
          <p className="thud-identity__sub">{[character.race, classLabelFull(classes)].filter(Boolean).join(' · ')}</p>
        </div>
      </div>
    );
  }
  if (token) {
    return (
      <div className="thud-identity">
        <div className="thud-identity__avatar" style={{ borderColor: token.color ? `${token.color}66` : undefined }}>
          {token.imageUrl ? <img src={token.imageUrl} alt={token.label} /> : <span style={{ color: token.color ?? 'var(--color-primary)' }}>{token.label.charAt(0)}</span>}
        </div>
        <div className="thud-identity__text">
          {isDm && <p className="thud-identity__label">{isNpc ? 'NPC Token' : 'Token'}</p>}
          <p className="thud-identity__name">{token.label}</p>
          <p className="thud-identity__sub">{token.tokenType === 'character' ? 'Player' : token.tokenType === 'npc' ? 'Creature' : 'Object'}{(token.width > 1 || token.height > 1) ? ` · ${token.width}×${token.height}` : ''}{!token.visible ? ' · Hidden' : ''}</p>
        </div>
      </div>
    );
  }
  return null;
}

// ── Tab Navigation ────────────────────────────────────────────────────────────

const TAB_ICO: Record<HudTab, string> = { vitals: '♥', combat: '⚔', spells: '✦', skills: '◎', inventory: '⊞', token: '⚙', bestiary: '📖' };
interface TabDef { id: HudTab; label: string; show: boolean; }

function TabNav({ tabs, active, onChange }: { tabs: TabDef[]; active: HudTab; onChange: (t: HudTab) => void }) {
  return (
    <div className="thud-nav">
      {tabs.filter((t) => t.show).map((t) => (
        <button key={t.id} type="button" onClick={() => onChange(t.id)} className={`thud-nav__tab ${active === t.id ? 'thud-nav__tab--active' : ''}`} title={t.label}>
          <span className="thud-nav__icon">{TAB_ICO[t.id]}</span>
          <span className="thud-nav__label">{t.label}</span>
        </button>
      ))}
    </div>
  );
}

// ── Vitals Tab ────────────────────────────────────────────────────────────────

function VitalsTab({ character, onRollDice, onRollInitiative, onHpChange, onShortRest, onLongRest, isMutating, visionRange, onVisionChange }: {
  character: Character; onRollDice?: (n: string, l: string) => void; onRollInitiative?: () => void; onHpChange?: (c: number, t: number) => void;
  onShortRest?: () => void; onLongRest?: () => void; isMutating?: boolean; visionRange?: number; onVisionChange?: (f: number) => void;
}) {
  const p = hpPct(character.hitPointsCurrent, character.hitPointsMax);
  const color = hpClr(p);
  const [editingHp, setEditingHp] = useState(false);
  const [hpDraft, setHpDraft] = useState('');
  const [editingTemp, setEditingTemp] = useState(false);
  const [tempDraft, setTempDraft] = useState('');
  const hpRef = useRef<HTMLInputElement>(null);
  const tempRef = useRef<HTMLInputElement>(null);
  const [confirm, setConfirm] = useState<'short' | 'long' | null>(null);
  const [visionEdit, setVisionEdit] = useState(false);
  const [visionDraft, setVisionDraft] = useState('');
  const visionRef = useRef<HTMLInputElement>(null);

  const startHp = useCallback(() => { if (!onHpChange) return; setHpDraft(String(character.hitPointsCurrent)); setEditingHp(true); setTimeout(() => hpRef.current?.select(), 0); }, [onHpChange, character.hitPointsCurrent]);
  const commitHp = useCallback(() => { const v = parseInt(hpDraft, 10); onHpChange?.(isNaN(v) ? character.hitPointsCurrent : Math.max(0, Math.min(v, character.hitPointsMax)), character.hitPointsTemp); setEditingHp(false); }, [hpDraft, character, onHpChange]);
  const startTemp = useCallback(() => { if (!onHpChange) return; setTempDraft(String(character.hitPointsTemp)); setEditingTemp(true); setTimeout(() => tempRef.current?.select(), 0); }, [onHpChange, character.hitPointsTemp]);
  const commitTemp = useCallback(() => { const v = parseInt(tempDraft, 10); onHpChange?.(character.hitPointsCurrent, isNaN(v) ? 0 : Math.max(0, v)); setEditingTemp(false); }, [tempDraft, character, onHpChange]);
  const handleInit = () => { const b = character.initiativeBonus ?? 0; onRollDice?.(b >= 0 ? `1d20+${b}` : `1d20${b}`, 'Initiative'); onRollInitiative?.(); };

  return (
    <div className="thud-content">
      {/* ── HP Card ── */}
      <div className="thud-hp">
        <div className="thud-hp__main">
          <div className="thud-hp__nums">
            {editingHp ? (
              <input ref={hpRef} type="number" value={hpDraft} onChange={(e) => setHpDraft(e.target.value)} onBlur={commitHp} onKeyDown={(e) => { if (e.key === 'Enter') commitHp(); if (e.key === 'Escape') setEditingHp(false); }} className="thud-hp__input" />
            ) : (
              <button type="button" onClick={onHpChange ? startHp : undefined} className={`thud-hp__current ${onHpChange ? 'thud-hp__current--edit' : ''}`} style={{ color }}>{character.hitPointsCurrent}</button>
            )}
            <span className="thud-hp__sep">/ {character.hitPointsMax}</span>
            {character.hitPointsTemp > 0 && !editingTemp && (
              <button type="button" onClick={onHpChange ? startTemp : undefined} className={`thud-hp__temp ${onHpChange ? 'thud-hp__temp--edit' : ''}`}>+{character.hitPointsTemp}</button>
            )}
            {editingTemp && <input ref={tempRef} type="number" value={tempDraft} onChange={(e) => setTempDraft(e.target.value)} onBlur={commitTemp} onKeyDown={(e) => { if (e.key === 'Enter') commitTemp(); if (e.key === 'Escape') setEditingTemp(false); }} className="thud-hp__input thud-hp__input--temp" />}
            {!character.hitPointsTemp && !editingTemp && onHpChange && <button type="button" onClick={startTemp} className="thud-hp__thp-add">+THP</button>}
          </div>
          <span className="thud-hp__unit">HP</span>
        </div>
        <div className="thud-hp__bar"><div className="thud-hp__fill" style={{ width: `${p}%`, background: color }} /></div>
        {character.hitPointsTemp > 0 && <div className="thud-hp__bar" style={{ marginTop: 2 }}><div className="thud-hp__temp-bar" style={{ width: `${Math.min(100, (character.hitPointsTemp / character.hitPointsMax) * 100)}%` }} /></div>}
      </div>

      {/* ── Stat Grid ── */}
      <div className="thud-stats">
        <div className="thud-stat"><div className="thud-stat__icon"><IcoShield size={11} /></div><span className="thud-stat__val">{character.armorClass}</span><span className="thud-stat__label">AC</span></div>
        <div className="thud-stat"><span className="thud-stat__val">{character.speed?.walk ?? 30}</span><span className="thud-stat__label">ft / spd</span></div>
        <button type="button" onClick={(onRollInitiative || onRollDice) ? handleInit : undefined} className={`thud-stat ${(onRollInitiative || onRollDice) ? 'thud-stat--roll' : ''}`} title="Roll initiative"><span className="thud-stat__val">{formatModifier(character.initiativeBonus ?? 0)}</span><span className="thud-stat__label">Init</span></button>
        <div className="thud-stat"><span className="thud-stat__val">{formatModifier(character.proficiencyBonus ?? 2)}</span><span className="thud-stat__label">Prof</span></div>
      </div>

      {/* ── Vision ── */}
      {visionRange !== undefined && (
        <div className="thud-vision">
          <Section>Vision</Section>
          {visionEdit ? (
            <div className="thud-vision-edit">
              <input ref={visionRef} type="number" min={5} max={600} step={5} value={visionDraft} onChange={(e) => setVisionDraft(e.target.value)} onBlur={() => { const v = parseInt(visionDraft, 10); if (!isNaN(v) && v > 0) onVisionChange?.(Math.round(v / 5) * 5); setVisionEdit(false); }} onKeyDown={(e) => { if (e.key === 'Enter') { const v = parseInt(visionDraft, 10); if (!isNaN(v) && v > 0) onVisionChange?.(Math.round(v / 5) * 5); setVisionEdit(false); } if (e.key === 'Escape') setVisionEdit(false); }} className="thud-vision-input" />
              <span className="thud-vision-ft">ft</span>
              {VISION_PRESETS.map((pr) => <button key={pr} type="button" onClick={() => { onVisionChange?.(pr); setVisionEdit(false); }} className={`thud-btn thud-btn--xs ${visionRange === pr ? 'thud-btn--primary' : 'thud-btn--ghost'}`}>{pr}</button>)}
            </div>
          ) : (
            <div className="thud-vision__display">
              <button type="button" onClick={onVisionChange ? () => { setVisionDraft(String(visionRange)); setVisionEdit(true); setTimeout(() => visionRef.current?.select(), 0); } : undefined} disabled={isMutating || !onVisionChange} className={`thud-vision__val ${onVisionChange ? 'thud-vision__val--edit' : ''}`}>
                <IcoEye size={11} /><span>{visionRange} ft</span>
              </button>
              <span className="thud-vision__type">{visionRange <= 30 ? 'Normal' : visionRange <= 60 ? 'Darkvision' : 'Superior Darkvision'}</span>
            </div>
          )}
        </div>
      )}

      {/* ── Rest ── */}
      {(onShortRest || onLongRest) && (
        <>
          <Divider />
          {confirm ? (
            <div className="thud-confirm-row">
              <span className="thud-confirm-text">{confirm === 'short' ? 'Short rest?' : 'Long rest?'}</span>
              <button type="button" onClick={() => { if (confirm === 'short') onShortRest?.(); else onLongRest?.(); setConfirm(null); }} disabled={isMutating} className="thud-btn thud-btn--primary thud-btn--xs">Confirm</button>
              <button type="button" onClick={() => setConfirm(null)} className="thud-btn thud-btn--ghost thud-btn--xs">Cancel</button>
            </div>
          ) : (
            <div className="thud-rest-row">
              {onShortRest && <button type="button" disabled={isMutating} onClick={() => setConfirm('short')} className="thud-btn thud-btn--ghost thud-btn--sm flex-1">Short Rest</button>}
              {onLongRest && <button type="button" disabled={isMutating} onClick={() => setConfirm('long')} className="thud-btn thud-btn--ghost thud-btn--sm flex-1">Long Rest</button>}
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ── Spell Slot Pips ───────────────────────────────────────────────────────────

function SlotPips({ slots, onSpellSlotChange, isMutating }: { slots: CharacterSpellSlot[]; onSpellSlotChange?: (l: number, u: number) => void; isMutating?: boolean }) {
  return (
    <div className="thud-slots">
      {slots.map((slot) => {
        const rem = slot.total - slot.used;
        return (
          <div key={slot.slotLevel} className="thud-slot-row">
            <span className="thud-slot-lvl">{slot.slotLevel}</span>
            <div className="thud-slot-pips">
              {Array.from({ length: slot.total }).map((_, i) => {
                const filled = i < rem;
                if (onSpellSlotChange) {
                  return (<button key={i} type="button" disabled={isMutating} title={filled ? `L${slot.slotLevel} — click to expend` : `L${slot.slotLevel} — right-click to restore`} className={`thud-pip ${filled ? 'thud-pip--full' : 'thud-pip--empty'}`} onClick={() => filled && onSpellSlotChange(slot.slotLevel, slot.used + 1)} onContextMenu={(e) => { e.preventDefault(); if (!filled) onSpellSlotChange(slot.slotLevel, Math.max(0, slot.used - 1)); }} />);
                }
                return <span key={i} className={`thud-pip ${filled ? 'thud-pip--full' : 'thud-pip--empty'}`} />;
              })}
              <span className="thud-pip-count">{rem}/{slot.total}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── Combat Tab ────────────────────────────────────────────────────────────────

function CombatTab({ attacks, abilityScores, proficiencyBonus: prof, spellSlots, resources, spells, srdSpellMap, features, classes, onRollDice, onSpellSlotChange, onResourceChange, onCastSpell, onFeatureUse, isMutating, heroicInspiration, onHeroicInspirationToggle }: {
  attacks: CharacterAttack[]; abilityScores?: CharacterAbilityScores; proficiencyBonus: number; spellSlots: CharacterSpellSlot[];
  resources: CharacterResource[]; spells: CharacterSpell[]; srdSpellMap: Record<string, SrdSpell>; features: CharacterFeature[];
  classes?: CharacterClass[]; onRollDice?: (n: string, l: string) => void; onSpellSlotChange?: (l: number, u: number) => void;
  onResourceChange?: (id: string, c: number) => void; onCastSpell?: (id: string, l: number) => void; onFeatureUse?: (id: string) => void;
  isMutating?: boolean; heroicInspiration?: boolean; onHeroicInspirationToggle?: () => void;
}) {
  const [rollMode, setRollMode] = useState<RollMode>('normal');
  const [economy, setEconomy] = useState<ActionEconomy>({ action: false, bonusAction: false, reaction: false });
  const [pickerSpellId, setPickerSpellId] = useState<string | null>(null);
  const [concId, setConcId] = useState<string | null>(null);

  const activeSlots = spellSlots.filter((s) => s.total > 0);
  const avail = spellSlots.filter((s) => s.total > 0 && s.used < s.total);
  const castAbility = SPELL_CLASS[classes?.[0]?.className ?? ''] ?? undefined;
  const castKey = castAbility ? ABILITY_KEY[castAbility] : undefined;
  const castScore = abilityScores && castKey ? (abilityScores[castKey] ?? 10) : null;
  const spAtk = castScore !== null ? spellAttackBonus(castScore, prof) : null;
  const saveDC = castScore !== null ? spellSaveDC(castScore, prof) : null;
  const activeSpells = spells.filter((s) => s.prepared || s.known || s.alwaysPrepared);
  const byLvl: Record<number, CharacterSpell[]> = {};
  for (const s of activeSpells) { const srd = srdSpellMap[s.spellId]; const l = srd?.level ?? 0; if (!byLvl[l]) byLvl[l] = []; byLvl[l].push(s); }
  const spLvls = Object.keys(byLvl).map(Number).sort((a, b) => a - b);
  const combatFeats = features.filter((f) => f.actionType !== null);

  const handleCast = (spell: CharacterSpell, spLvl: number, over?: number) => {
    if (!onCastSpell) return;
    const srd = srdSpellMap[spell.spellId];
    if (srd?.concentration && concId && concId !== spell.spellId) { if (!window.confirm(`Concentrating on ${srdSpellMap[concId]?.name ?? concId}. Replace?`)) return; }
    if (spLvl === 0) { onCastSpell(spell.spellId, 0); return; }
    const sl = avail.filter((s) => s.slotLevel >= spLvl);
    if (over !== undefined) { onCastSpell(spell.spellId, over); setPickerSpellId(null); if (srd?.concentration) setConcId(spell.spellId); return; }
    if (sl.length === 0) { onCastSpell(spell.spellId, over ?? spLvl); if (srd?.concentration) setConcId(spell.spellId); return; }
    if (sl.length === 1 && sl[0]) { onCastSpell(spell.spellId, sl[0].slotLevel); setPickerSpellId(null); if (srd?.concentration) setConcId(spell.spellId); return; }
    setPickerSpellId((prev) => (prev === spell.spellId ? null : spell.spellId));
  };

  const concSpell = concId ? spells.find((s) => s.spellId === concId) : null;
  const concSrd = concSpell ? srdSpellMap[concSpell.spellId] : null;
  const noContent = attacks.length === 0 && activeSlots.length === 0 && resources.length === 0 && activeSpells.length === 0 && combatFeats.length === 0;

  return (
    <div className="thud-content">
      {/* Inspiration + Actions */}
      <div className="thud-combat-top">
        {heroicInspiration !== undefined && (
          <button type="button" onClick={onHeroicInspirationToggle} disabled={!onHeroicInspirationToggle} className={`thud-inspiration__btn ${heroicInspiration ? 'thud-inspiration__btn--active' : ''}`} title={heroicInspiration ? 'Heroic Inspiration — click to use' : 'No Heroic Inspiration'}>
            <span>{heroicInspiration ? '★' : '☆'}</span><span>Inspiration</span>
          </button>
        )}
      </div>
      <div className="thud-actions">
        <Section>Actions</Section>
        <div className="thud-actions__row">
          {([{ key: 'action' as const, lbl: 'Action', clr: '#c084fc' }, { key: 'bonusAction' as const, lbl: 'Bonus', clr: '#fbbf24' }, { key: 'reaction' as const, lbl: 'Reaction', clr: '#34d399' }]).map(({ key, lbl, clr }) => (
            <button key={key} type="button" onClick={() => setEconomy({ ...economy, [key]: !economy[key] })} className={`thud-action ${economy[key] ? 'thud-action--used' : ''}`} style={{ '--act-color': clr } as React.CSSProperties} title={`${lbl}: ${economy[key] ? 'used' : 'available'}`}>
              <span className="thud-action__letter">{lbl[0]}</span><span className="thud-action__label">{lbl}</span>
            </button>
          ))}
          <button type="button" onClick={() => setEconomy({ action: false, bonusAction: false, reaction: false })} className="thud-action-reset" title="Reset all">↺</button>
        </div>
      </div>

      {/* Roll Mode */}
      {onRollDice && (
        <div className="thud-roll-mode">
          <Section>Roll Mode</Section>
          <div className="thud-roll-mode__btns">
            <button type="button" onClick={() => setRollMode(rollMode === 'advantage' ? 'normal' : 'advantage')} className={`thud-roll-btn ${rollMode === 'advantage' ? 'thud-roll-btn--adv thud-roll-btn--active' : ''}`}><span>▲</span><span>ADV</span></button>
            <button type="button" onClick={() => setRollMode(rollMode === 'disadvantage' ? 'normal' : 'disadvantage')} className={`thud-roll-btn ${rollMode === 'disadvantage' ? 'thud-roll-btn--disadv thud-roll-btn--active' : ''}`}><span>▼</span><span>DIS</span></button>
          </div>
          {rollMode !== 'normal' && <span className="thud-roll-mode__label">{rollMode === 'advantage' ? 'Advantage' : 'Disadvantage'}</span>}
        </div>
      )}

      {/* Spell Stats */}
      {spAtk !== null && saveDC !== null && activeSpells.length > 0 && (
        <><Divider /><div className="thud-spell-stats">
          <div className="thud-spell-chip"><span className="thud-spell-chip__val">{spAtk >= 0 ? `+${spAtk}` : `${spAtk}`}</span><span className="thud-spell-chip__label">Spell Atk</span></div>
          <div className="thud-spell-chip"><span className="thud-spell-chip__val">{saveDC}</span><span className="thud-spell-chip__label">Save DC</span></div>
          {castAbility && <div className="thud-spell-chip thud-spell-chip--ability"><span className="thud-spell-chip__val">{(ABILITY_ABBREVIATIONS as Record<string, string>)[castAbility] ?? castAbility.slice(0, 3).toUpperCase()}</span><span className="thud-spell-chip__label">Ability</span></div>}
        </div></>
      )}

      {/* Concentration */}
      {concSpell && concSrd && (
        <div className="thud-conc"><div className="thud-conc__header"><IcoConc size={11} /><span>Concentrating</span></div>
          <div className="thud-conc__body"><span className="thud-conc__name">{concSrd.name}</span>{concSrd.duration && <span className="thud-conc__dur">{concSrd.duration}</span>}<button type="button" onClick={() => setConcId(null)} className="thud-btn thud-btn--ghost thud-btn--xs">Drop</button></div>
        </div>
      )}

      {/* Attacks */}
      {attacks.length > 0 && (
        <><Divider /><Section>Attacks</Section><div className="thud-attacks">
          {attacks.slice(0, 8).map((atk) => {
            const can = !!(onRollDice && abilityScores);
            const toHit = can ? atkHitNot(atk, abilityScores!, prof, rollMode) : null;
            const dmg = can ? atkDmgNot(atk, abilityScores!) : null;
            const disp = toHit ? toHit.replace('2d20kh1', 'd20').replace('2d20kl1', 'd20').replace('1d20', 'd20') : null;
            return (
              <div key={atk.id} className="thud-attack" title={[atk.attackType, atk.reachRange, atk.damageType, atk.notes].filter(Boolean).join(' · ') || undefined}>
                <span className="thud-attack__name">{atk.name}</span>
                {atk.damageType && <span className="thud-attack__tag">{atk.damageType}</span>}
                {toHit && disp && <button type="button" onClick={() => onRollDice!(toHit, `${atk.name} attack${rollMode !== 'normal' ? ` (${rollMode})` : ''}`)} className={`thud-attack__roll thud-attack__roll--hit ${rollMode === 'advantage' ? 'thud-attack__roll--adv' : rollMode === 'disadvantage' ? 'thud-attack__roll--disadv' : ''}`}><Ico20 size={10} /><span>{disp}</span></button>}
                {dmg && <button type="button" onClick={() => onRollDice!(dmg, `${atk.name} damage`)} className="thud-attack__roll thud-attack__roll--dmg"><IcoSword size={9} /><span>{dmg}</span></button>}
                {!can && atk.damageDice && <span className="thud-attack__dice">{atk.damageDice}</span>}
              </div>
            );
          })}
        </div></>
      )}

      {/* Spells in combat */}
      {activeSpells.length > 0 && (
        <><Divider /><Section>Spells</Section>
          {spLvls.map((lvl) => (
            <div key={lvl}>
              <p className="thud-spell-level">{lvl === 0 ? 'Cantrips' : `Level ${lvl}`}</p>
              <div className="thud-spell-list">
                {(byLvl[lvl] ?? []).map((spell) => {
                  const srd = srdSpellMap[spell.spellId]; const nm = srd?.name ?? spell.spellId; const sc = schoolAbbr(srd?.school);
                  const dmgN = srd ? spellDmgNot(srd, abilityScores, castAbility) : null;
                  const isOpen = pickerSpellId === spell.spellId; const isConc = concId === spell.spellId;
                  const spAtkN = srd?.attackType && srd.attackType !== 'none' && spAtk !== null ? hitNot(spAtk, rollMode) : null;
                  return (
                    <div key={spell.id}>
                      <div className={`thud-spell ${isConc ? 'thud-spell--conc' : ''}`} title={[srd?.school, srd?.castingTime, srd?.range, srd?.duration].filter(Boolean).join(' · ') || undefined}>
                        <span className="thud-spell__name">{nm}</span>
                        <div className="thud-spell__badges">{sc && <span className="thud-badge">{sc}</span>}{srd?.concentration && <span className={`thud-badge thud-badge--blue ${isConc ? 'thud-badge--conc-active' : ''}`}>C</span>}{srd?.ritual && <span className="thud-badge thud-badge--violet">R</span>}</div>
                        <div className="thud-spell__actions">
                          {spAtkN && onRollDice && <button type="button" disabled={isMutating} onClick={(e) => { e.stopPropagation(); onRollDice(spAtkN, `${nm} spell attack${rollMode !== 'normal' ? ` (${rollMode})` : ''}`); }} className={`thud-attack__roll thud-attack__roll--hit thud-attack__roll--xs ${rollMode === 'advantage' ? 'thud-attack__roll--adv' : rollMode === 'disadvantage' ? 'thud-attack__roll--disadv' : ''}`}><Ico20 size={8} /><span>Atk</span></button>}
                          {dmgN && onRollDice && <button type="button" disabled={isMutating} onClick={(e) => { e.stopPropagation(); onRollDice(dmgN, `${nm} damage`); }} className="thud-attack__roll thud-attack__roll--dmg thud-attack__roll--xs"><IcoSword size={9} /><span>{dmgN}</span></button>}
                          {onCastSpell && <button type="button" disabled={isMutating} onClick={() => handleCast(spell, lvl)} className={`thud-cast ${isOpen ? 'thud-cast--open' : ''} ${isConc ? 'thud-cast--conc' : ''}`}>{lvl === 0 ? 'Cast' : isOpen ? '▾' : 'Cast'}</button>}
                        </div>
                      </div>
                      {isOpen && onCastSpell && lvl > 0 && (
                        <div className="thud-slot-picker"><span className="thud-slot-picker__label">At level:</span>
                          {avail.filter((s) => s.slotLevel >= lvl).map((s) => <button key={s.slotLevel} type="button" disabled={isMutating} onClick={() => handleCast(spell, lvl, s.slotLevel)} className="thud-btn thud-btn--slot thud-btn--xs">{s.slotLevel}</button>)}
                          {avail.filter((s) => s.slotLevel >= lvl).length === 0 && <span className="thud-no-slots">No slots</span>}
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

      {/* Spell Slots */}
      {activeSlots.length > 0 && (<><Divider /><Section>Spell Slots</Section><SlotPips slots={activeSlots} onSpellSlotChange={onSpellSlotChange} isMutating={isMutating} /></>)}

      {/* Resources */}
      {resources.length > 0 && (
        <><Divider /><Section>Resources</Section><div className="thud-resources">
          {resources.map((res) => (
            <div key={res.id} className="thud-resource"><span className="thud-resource__name">{res.name}</span><div className="thud-slot-pips">
              {Array.from({ length: Math.min(res.max, 12) }).map((_, i) => {
                const f = i < res.current;
                if (onResourceChange) return <button key={i} type="button" disabled={isMutating} className={`thud-res-pip ${f ? 'thud-res-pip--full' : ''}`} onClick={() => f && onResourceChange(res.id, Math.max(0, res.current - 1))} onContextMenu={(e) => { e.preventDefault(); if (!f) onResourceChange(res.id, Math.min(res.max, res.current + 1)); }} />;
                return <span key={i} className={`thud-res-pip ${f ? 'thud-res-pip--full' : ''}`} />;
              })}
              {res.max > 12 && <span className="thud-pip-count">{res.current}/{res.max}</span>}
            </div></div>
          ))}
        </div></>
      )}

      {/* Features */}
      {combatFeats.length > 0 && (
        <><Divider /><Section>Abilities</Section><div className="thud-features">
          {(['action', 'bonus_action', 'reaction', 'passive'] as ActionType[]).map((type) => {
            const grp = combatFeats.filter((f) => f.actionType === type); if (grp.length === 0) return null;
            return (
              <div key={type} className="thud-feature-group">
                <p className="thud-feature-type" style={{ color: ACT_CLR[type] }}><span className="thud-feature-type__dot" style={{ background: ACT_CLR[type] }} />{ACT_LABEL[type]}</p>
                {grp.map((feat) => (
                  <div key={feat.id} className="thud-feature"><div className="thud-feature__info"><span className="thud-feature__name">{feat.name}</span>{feat.source && <span className="thud-feature__source">{feat.source}</span>}</div>
                    {feat.usesMax !== null && <div className="thud-slot-pips">
                      {Array.from({ length: Math.min(feat.usesMax, 10) }).map((_, i) => {
                        const f = i < (feat.usesRemaining ?? 0);
                        if (onFeatureUse) return <button key={i} type="button" disabled={isMutating || !f} className={`thud-res-pip ${f ? 'thud-res-pip--full' : ''}`} onClick={() => f && onFeatureUse(feat.id)} />;
                        return <span key={i} className={`thud-res-pip ${f ? 'thud-res-pip--full' : ''}`} />;
                      })}
                      {feat.usesMax > 10 && <span className="thud-pip-count">{feat.usesRemaining ?? 0}/{feat.usesMax}</span>}
                    </div>}
                  </div>
                ))}
              </div>
            );
          })}
        </div></>
      )}
      {noContent && <><Divider /><p className="thud-empty">No combat data</p></>}
    </div>
  );
}

// ── Spells Tab ────────────────────────────────────────────────────────────────

function SpellsTab({ spells, srdSpellMap, spellSlots, onCastSpell, onSpellSlotChange, onRollDice, abilityScores, spellcastingAbility, proficiencyBonus, isMutating }: {
  spells: CharacterSpell[]; srdSpellMap: Record<string, SrdSpell>; spellSlots: CharacterSpellSlot[];
  onCastSpell?: (id: string, l: number) => void; onSpellSlotChange?: (l: number, u: number) => void;
  onRollDice?: (n: string, l: string) => void; abilityScores?: CharacterAbilityScores; spellcastingAbility?: string; proficiencyBonus?: number; isMutating?: boolean;
}) {
  const [pickerId, setPickerId] = useState<string | null>(null);
  const [concId, setConcId] = useState<string | null>(null);
  const active = spells.filter((s) => s.prepared || s.known || s.alwaysPrepared);
  const avail = spellSlots.filter((s) => s.total > 0 && s.used < s.total);
  const castScore = abilityScores && spellcastingAbility ? abilityScores[ABILITY_KEY[spellcastingAbility] ?? 'intelligence'] ?? 10 : 10;
  const pr = proficiencyBonus ?? 2;
  const spAtk = castScore !== undefined ? Math.floor((castScore - 10) / 2) + pr : null;
  const saveDC = spAtk !== null ? 8 + spAtk : null;
  const byLvl: Record<number, CharacterSpell[]> = {};
  for (const s of active) { const srd = srdSpellMap[s.spellId]; const l = srd?.level ?? 0; if (!byLvl[l]) byLvl[l] = []; byLvl[l].push(s); }
  const lvls = Object.keys(byLvl).map(Number).sort((a, b) => a - b);
  const activeSlots = spellSlots.filter((s) => s.total > 0);

  const handleCast = (spell: CharacterSpell, spLvl: number, over?: number) => {
    if (!onCastSpell) return;
    const srd = srdSpellMap[spell.spellId];
    if (srd?.concentration && concId && concId !== spell.spellId) { if (!window.confirm(`Concentrating on ${srdSpellMap[concId]?.name ?? concId}. Replace?`)) return; }
    if (spLvl === 0) { onCastSpell(spell.spellId, 0); return; }
    const sl = avail.filter((s) => s.slotLevel >= spLvl);
    if (over !== undefined) { onCastSpell(spell.spellId, over); setPickerId(null); if (srd?.concentration) setConcId(spell.spellId); return; }
    if (sl.length === 0) { onCastSpell(spell.spellId, over ?? spLvl); if (srd?.concentration) setConcId(spell.spellId); return; }
    if (sl.length === 1 && sl[0]) { onCastSpell(spell.spellId, sl[0].slotLevel); setPickerId(null); if (srd?.concentration) setConcId(spell.spellId); return; }
    setPickerId((prev) => (prev === spell.spellId ? null : spell.spellId));
  };

  if (active.length === 0 && activeSlots.length === 0) return <div className="thud-content"><p className="thud-empty">No prepared spells</p></div>;
  const concSpell = concId ? spells.find((s) => s.spellId === concId) : null;
  const concSrd = concSpell ? srdSpellMap[concSpell.spellId] : null;

  return (
    <div className="thud-content">
      {(spAtk !== null || saveDC !== null) && abilityScores && (
        <div className="thud-spell-stats">
          {spAtk !== null && <div className="thud-spell-chip"><span className="thud-spell-chip__val">{spAtk >= 0 ? `+${spAtk}` : `${spAtk}`}</span><span className="thud-spell-chip__label">Atk</span></div>}
          {saveDC !== null && <div className="thud-spell-chip"><span className="thud-spell-chip__val">{saveDC}</span><span className="thud-spell-chip__label">Save DC</span></div>}
          {spellcastingAbility && <div className="thud-spell-chip thud-spell-chip--ability"><span className="thud-spell-chip__val">{(ABILITY_ABBREVIATIONS as Record<string, string>)[spellcastingAbility] ?? spellcastingAbility.slice(0, 3).toUpperCase()}</span><span className="thud-spell-chip__label">Ability</span></div>}
        </div>
      )}
      {concSpell && concSrd && (
        <div className="thud-conc"><div className="thud-conc__header"><IcoConc size={11} /><span>Concentrating</span></div>
          <div className="thud-conc__body"><span className="thud-conc__name">{concSrd.name}</span>{concSrd.duration && <span className="thud-conc__dur">{concSrd.duration}</span>}<button type="button" onClick={() => setConcId(null)} className="thud-btn thud-btn--ghost thud-btn--xs">Drop</button></div>
        </div>
      )}
      {activeSlots.length > 0 && (<><Section>Spell Slots</Section><SlotPips slots={activeSlots} onSpellSlotChange={onSpellSlotChange} isMutating={isMutating} />{active.length > 0 && <Divider />}</>)}
      {lvls.map((lvl, li) => (
        <div key={lvl}>{li > 0 && <Divider />}<Section>{lvl === 0 ? 'Cantrips' : `Level ${lvl}`}</Section>
          <div className="thud-spell-list">
            {(byLvl[lvl] ?? []).map((spell) => {
              const srd = srdSpellMap[spell.spellId]; const nm = srd?.name ?? spell.spellId; const sc = schoolAbbr(srd?.school);
              const dmgN = srd ? spellDmgNot(srd, abilityScores, spellcastingAbility) : null;
              const isOpen = pickerId === spell.spellId; const isConc = concId === spell.spellId;
              const spAtkN = srd?.attackType && srd.attackType !== 'none' && spAtk !== null ? hitNot(spAtk, 'normal') : null;
              return (
                <div key={spell.id}>
                  <div className={`thud-spell ${isConc ? 'thud-spell--conc' : ''}`} title={[srd?.school, srd?.castingTime, srd?.range, srd?.duration].filter(Boolean).join(' · ') || undefined}>
                    <span className="thud-spell__name">{nm}</span>
                    <div className="thud-spell__badges">{sc && <span className="thud-badge">{sc}</span>}{srd?.concentration && <span className={`thud-badge thud-badge--blue ${isConc ? 'thud-badge--conc-active' : ''}`}>C</span>}{srd?.ritual && <span className="thud-badge thud-badge--violet">R</span>}{spell.alwaysPrepared && <span className="thud-badge thud-badge--gold">★</span>}</div>
                    <div className="thud-spell__actions">
                      {spAtkN && onRollDice && <button type="button" disabled={isMutating} onClick={(e) => { e.stopPropagation(); onRollDice(spAtkN, `${nm} spell attack`); }} className="thud-attack__roll thud-attack__roll--hit thud-attack__roll--xs"><Ico20 size={8} /><span>Atk</span></button>}
                      {dmgN && onRollDice && <button type="button" disabled={isMutating} onClick={(e) => { e.stopPropagation(); onRollDice(dmgN, `${nm} damage`); }} className="thud-attack__roll thud-attack__roll--dmg thud-attack__roll--xs"><IcoSword size={9} /><span>{dmgN}</span></button>}
                      {onCastSpell && <button type="button" disabled={isMutating} onClick={() => handleCast(spell, lvl)} className={`thud-cast ${isOpen ? 'thud-cast--open' : ''} ${isConc ? 'thud-cast--conc' : ''}`}>{lvl === 0 ? 'Cast' : isOpen ? '▾' : 'Cast'}</button>}
                    </div>
                  </div>
                  {isOpen && onCastSpell && lvl > 0 && (
                    <div className="thud-slot-picker"><span className="thud-slot-picker__label">At level:</span>
                      {avail.filter((s) => s.slotLevel >= lvl).map((s) => <button key={s.slotLevel} type="button" disabled={isMutating} onClick={() => handleCast(spell, lvl, s.slotLevel)} className="thud-btn thud-btn--slot thud-btn--xs">{s.slotLevel}</button>)}
                      {avail.filter((s) => s.slotLevel >= lvl).length === 0 && <span className="thud-no-slots">No slots</span>}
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

function SkillsTab({ abilityScores, skills, proficiencyBonus, onRollDice }: {
  abilityScores: CharacterAbilityScores; skills: CharacterSkill[]; proficiencyBonus: number; onRollDice?: (n: string, l: string) => void;
}) {
  const profMap = new Map(skills.map((s) => [s.skillName, s]));
  const SAVES: Array<{ ability: keyof CharacterAbilityScores; profKey: keyof CharacterAbilityScores; abbr: string; label: string }> = [
    { ability: 'strength', profKey: 'strengthSaveProficient', abbr: 'STR', label: 'Strength' },
    { ability: 'dexterity', profKey: 'dexteritySaveProficient', abbr: 'DEX', label: 'Dexterity' },
    { ability: 'constitution', profKey: 'constitutionSaveProficient', abbr: 'CON', label: 'Constitution' },
    { ability: 'intelligence', profKey: 'intelligenceSaveProficient', abbr: 'INT', label: 'Intelligence' },
    { ability: 'wisdom', profKey: 'wisdomSaveProficient', abbr: 'WIS', label: 'Wisdom' },
    { ability: 'charisma', profKey: 'charismaSaveProficient', abbr: 'CHA', label: 'Charisma' },
  ];

  return (
    <div className="thud-content">
      {/* Abilities */}
      <div className="thud-abilities">
        {ABILITY_NAMES.map((ab) => {
          const score = abilityScores[ab]; const mod = abilityModifier(score); const abbr = ABILITY_ABBREVIATIONS[ab]; const lbl = ab.charAt(0).toUpperCase() + ab.slice(1);
          const n = mod >= 0 ? `1d20+${mod}` : `1d20${mod}`;
          return <button key={ab} type="button" onClick={onRollDice ? () => onRollDice(n, `${lbl} check`) : undefined} className={`thud-ability ${onRollDice ? 'thud-ability--roll' : ''}`} title={`${lbl}: ${score}`}><span className="thud-ability__mod">{formatModifier(mod)}</span><span className="thud-ability__score">{score}</span><span className="thud-ability__abbr">{abbr}</span></button>;
        })}
      </div>
      <Divider />
      {/* Saves */}
      <Section>Saving Throws</Section>
      <div className="thud-saves">
        {SAVES.map(({ ability, profKey, abbr, label }) => {
          const isP = abilityScores[profKey] as boolean;
          const mod = abilityModifier(abilityScores[ability] as number);
          const bonus = isP ? mod + proficiencyBonus : mod;
          const n = bonus >= 0 ? `1d20+${bonus}` : `1d20${bonus}`;
          return (
            <button key={ability} type="button" onClick={onRollDice ? () => onRollDice(n, `${label} Save`) : undefined} className={`thud-save ${onRollDice ? 'thud-save--roll' : ''}`}>
              <span className="thud-save__pip" style={{ background: isP ? 'var(--color-primary)' : 'transparent', borderColor: isP ? 'transparent' : 'rgba(30,40,64,0.8)', boxShadow: isP ? '0 0 4px rgba(124,92,191,0.4)' : 'none' }} />
              <span className="thud-save__abbr">{abbr}</span>
              <span className="thud-save__bonus">{formatModifier(bonus)}</span>
            </button>
          );
        })}
      </div>
      <Divider />
      {/* Skills */}
      <Section>Skills</Section>
      <div className="thud-skills">
        {SKILL_NAMES.map((sn) => {
          const e = profMap.get(sn); const p = e?.proficient ?? false; const ex = e?.expertise ?? false;
          const bonus = skillBonus(sn, abilityScores, p, ex, proficiencyBonus);
          const n = bonus >= 0 ? `1d20+${bonus}` : `1d20${bonus}`;
          return (
            <button key={sn} type="button" onClick={onRollDice ? () => onRollDice(n, `${sn} check`) : undefined} className={`thud-skill ${onRollDice ? 'thud-skill--roll' : ''}`}>
              <span className="thud-skill__pip" style={{ background: ex ? '#fcd34d' : p ? 'var(--color-primary)' : 'transparent', borderColor: (ex || p) ? 'transparent' : 'rgba(30,40,64,0.8)', boxShadow: ex ? '0 0 4px rgba(252,211,77,0.5)' : p ? '0 0 4px rgba(124,92,191,0.4)' : 'none' }} />
              <span className="thud-skill__name">{sn}</span>
              <span className="thud-skill__bonus">{formatModifier(bonus)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ── Inventory Tab ─────────────────────────────────────────────────────────────

function InventoryTab({ items, currencies, onCurrencyChange, onAddItem, onUpdateItem, onDeleteItem, isMutating, srdItemMap }: {
  items: CharacterItem[]; currencies?: CharacterCurrencies; onCurrencyChange?: (i: UpdateCurrenciesInput) => void;
  onAddItem?: (i: AddItemInput) => void; onUpdateItem?: (id: string, i: UpdateItemInput) => void;
  onDeleteItem?: (id: string) => void; isMutating?: boolean; srdItemMap?: Record<string, SrdItemInfo>;
}) {
  const [editCurr, setEditCurr] = useState(false);
  const [draft, setDraft] = useState<Record<CurrKey, number>>({ copper: currencies?.copper ?? 0, silver: currencies?.silver ?? 0, electrum: currencies?.electrum ?? 0, gold: currencies?.gold ?? 0, platinum: currencies?.platinum ?? 0 });
  const [addOpen, setAddOpen] = useState(false);
  const [addName, setAddName] = useState('');
  const [addQty, setAddQty] = useState(1);
  const [editQtyId, setEditQtyId] = useState<string | null>(null);
  const [qtyDraft, setQtyDraft] = useState(1);
  const [hovId, setHovId] = useState<string | null>(null);

  return (
    <div className="thud-content">
      {currencies !== undefined && (
        <>
          <div className="thud-currency-header"><Section>Currency</Section>{onCurrencyChange && !editCurr && <button type="button" onClick={() => setEditCurr(true)} className="thud-btn thud-btn--ghost thud-btn--xs">Edit</button>}</div>
          {editCurr ? (
            <div className="thud-currency-editor"><div className="thud-currency-inputs">
              {CURRENCY.map(({ key, label, color }) => <div key={key} className="thud-currency-field"><span className="thud-currency-label" style={{ color }}>{label}</span><input type="number" min={0} value={draft[key as CurrKey]} onChange={(e) => setDraft((d) => ({ ...d, [key]: Math.max(0, parseInt(e.target.value, 10) || 0) }))} className="thud-currency-input" /></div>)}
            </div><div className="flex gap-1.5"><button type="button" disabled={isMutating} onClick={() => { onCurrencyChange?.(draft); setEditCurr(false); }} className="thud-btn thud-btn--primary thud-btn--sm flex-1">Save</button><button type="button" onClick={() => setEditCurr(false)} className="thud-btn thud-btn--ghost thud-btn--sm">Cancel</button></div></div>
          ) : (
            <div className="thud-currency-row">{CURRENCY.map(({ key, label, color }) => <div key={key} className="thud-currency-chip" title={label}><span className="thud-currency-amount" style={{ color }}>{currencies[key as CurrKey] ?? 0}</span><span className="thud-currency-denom">{label}</span></div>)}</div>
          )}
          <Divider />
        </>
      )}
      <div className="thud-items-header">
        <Section>Items ({items.length})</Section>
        <div className="flex items-center gap-2">
          <span className="thud-items-sub">{items.filter((i) => i.equipped).length} equipped</span>
          {items.some((i) => i.attuned) && <span className="thud-badge thud-badge--violet">Att {items.filter((i) => i.attuned).length}/3</span>}
        </div>
      </div>
      {items.length === 0 ? <p className="thud-empty">No items</p> : (
        <div className="thud-item-list">
          {items.map((item) => {
            const name = item.customName ?? item.srdItemName ?? 'Unknown';
            const isEq = editQtyId === item.id;
            const srdItem = item.itemId ? srdItemMap?.[item.itemId] : undefined;
            return (
              <div key={item.id} className="thud-item" style={{ position: 'relative' }} onMouseEnter={() => srdItem && setHovId(item.id)} onMouseLeave={() => setHovId(null)}>
                {onUpdateItem && <button type="button" disabled={isMutating} onClick={() => onUpdateItem(item.id, { equipped: !item.equipped })} className={`thud-equip ${item.equipped ? 'thud-equip--on' : ''}`}>{item.equipped ? 'Eq' : '—'}</button>}
                <span className={`thud-item__name truncate ${!item.equipped ? 'opacity-60' : ''}`} title={item.notes ?? name}>{name}</span>
                {item.attuned && <span className="thud-badge thud-badge--violet">Att</span>}
                {isEq ? (
                  <input type="number" min={1} autoFocus value={qtyDraft} onChange={(e) => setQtyDraft(Math.max(1, parseInt(e.target.value, 10) || 1))} onBlur={() => { onUpdateItem?.(item.id, { quantity: qtyDraft }); setEditQtyId(null); }} onKeyDown={(e) => { if (e.key === 'Enter') { onUpdateItem?.(item.id, { quantity: qtyDraft }); setEditQtyId(null); } if (e.key === 'Escape') setEditQtyId(null); }} className="thud-qty-input" />
                ) : (
                  <button type="button" disabled={!onUpdateItem || isMutating} onClick={() => { if (onUpdateItem) { setQtyDraft(item.quantity); setEditQtyId(item.id); } }} className="thud-qty">×{item.quantity}</button>
                )}
                {onDeleteItem && <button type="button" disabled={isMutating} onClick={() => onDeleteItem(item.id)} className="thud-item-del"><IcoX size={9} /></button>}
                {hovId === item.id && srdItem && <ItemTooltip srdItem={srdItem} />}
              </div>
            );
          })}
        </div>
      )}
      {onAddItem && (
        <>{addOpen ? (
          <div className="thud-add-form">
            <input type="text" placeholder="Item name…" autoFocus value={addName} onChange={(e) => setAddName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && addName.trim()) { onAddItem({ customName: addName.trim(), quantity: addQty, equipped: false }); setAddName(''); setAddQty(1); setAddOpen(false); } if (e.key === 'Escape') setAddOpen(false); }} className="thud-add-input" />
            <div className="flex items-center gap-2"><span className="thud-add-qty-label">Qty</span><input type="number" min={1} value={addQty} onChange={(e) => setAddQty(Math.max(1, parseInt(e.target.value, 10) || 1))} className="thud-qty-input" /><button type="button" disabled={!addName.trim() || isMutating} onClick={() => { onAddItem({ customName: addName.trim(), quantity: addQty, equipped: false }); setAddName(''); setAddQty(1); setAddOpen(false); }} className="thud-btn thud-btn--primary thud-btn--sm">Add</button><button type="button" onClick={() => setAddOpen(false)} className="thud-btn thud-btn--ghost thud-btn--sm">✕</button></div>
          </div>
        ) : <button type="button" onClick={() => setAddOpen(true)} className="thud-add-trigger">+ Add item</button>}</>
      )}
    </div>
  );
}

// ── Token Tab (DM) ────────────────────────────────────────────────────────────

function TokenTab({ token, onUpdateToken, onDeleteToken, onUpdateTokenHp, tokenHp, isSaving, onClose }: {
  token: CanvasToken; onUpdateToken?: (id: string, i: UpdateTokenInput) => void; onDeleteToken?: (id: string) => void;
  onUpdateTokenHp?: (id: string, hp: TokenHpEntry) => void; tokenHp?: TokenHpEntry; isSaving?: boolean; onClose?: () => void;
}) {
  const [label, setLabel] = useState(token.label);
  const [width, setWidth] = useState(token.width);
  const [height, setHeight] = useState(token.height);
  const [visible, setVisible] = useState(token.visible);
  const [sizePreset, setSizePreset] = useState<CreatureSizeValue | 'custom'>(detectSize(token.width, token.height));
  const [confirmDel, setConfirmDel] = useState(false);
  const confirmRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [hpCur, setHpCur] = useState(0);
  const [hpMax, setHpMax] = useState(0);
  const isPlayer = token.tokenType === 'character';
  const isNpc = token.tokenType === 'npc';
  const [npcSt, setNpcSt] = useState<NpcStatus>('enemy');
  const [condsOpen, setCondsOpen] = useState(false);
  const [aurasOpen, setAurasOpen] = useState(false);
  const prevId = useRef<string | null>(null);

  useEffect(() => {
    if (token.id !== prevId.current) {
      setLabel(token.label); setWidth(token.width); setHeight(token.height); setVisible(token.visible);
      setSizePreset(detectSize(token.width, token.height));
      if (token.tokenType === 'npc') setNpcSt(getNpcStatus((token.conditions as string[]) ?? []));
      if (getActiveConditions((token.conditions as string[]) ?? []).length > 0) setCondsOpen(true);
      prevId.current = token.id;
    }
  }, [token]);

  useEffect(() => {
    if (tokenHp) { setHpCur(tokenHp.current); setHpMax(tokenHp.max); }
    else { setHpCur(token.hp?.current ?? 10); setHpMax(token.hp?.max ?? 10); }
  }, [tokenHp, token?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const quickSize = useCallback((p: CreatureSizeValue) => { const s = CREATURE_SIZE_PRESETS.find((x) => x.value === p); if (!s) return; setSizePreset(p); setWidth(s.width); setHeight(s.height); onUpdateToken?.(token.id, { width: s.width, height: s.height }); }, [token, onUpdateToken]);
  const toggleVis = useCallback(() => { const nv = !visible; setVisible(nv); onUpdateToken?.(token.id, { visible: nv }); }, [token, visible, onUpdateToken]);
  const changeStatus = useCallback((st: NpcStatus) => { setNpcSt(st); onUpdateToken?.(token.id, { conditions: setNpcStatus((token.conditions as string[]) ?? [], st) }); }, [token, onUpdateToken]);
  const toggleCond = useCallback((cid: string) => { onUpdateToken?.(token.id, { conditions: toggleCondition((token.conditions as string[]) ?? [], cid) }); }, [token, onUpdateToken]);
  const clearConds = useCallback(() => { onUpdateToken?.(token.id, { conditions: clearAllConditions((token.conditions as string[]) ?? []) }); }, [token, onUpdateToken]);
  const changeAuras = useCallback((a: TokenAura[]) => { onUpdateToken?.(token.id, { auras: a }); }, [token, onUpdateToken]);
  const hpCurChange = useCallback((raw: string) => { const v = Math.max(0, Math.min(hpMax, parseInt(raw, 10) || 0)); setHpCur(v); onUpdateTokenHp?.(token.id, { current: v, max: hpMax }); }, [token, hpMax, onUpdateTokenHp]);
  const hpMaxChange = useCallback((raw: string) => { const v = Math.max(0, parseInt(raw, 10) || 0); const cc = Math.min(hpCur, v); setHpMax(v); setHpCur(cc); onUpdateTokenHp?.(token.id, { current: cc, max: v }); }, [token, hpCur, onUpdateTokenHp]);
  const save = useCallback(() => { const ch: UpdateTokenInput = {}; if (label !== token.label) ch.label = label; if (width !== token.width) ch.width = width; if (height !== token.height) ch.height = height; if (visible !== token.visible) ch.visible = visible; if (Object.keys(ch).length > 0) onUpdateToken?.(token.id, ch); }, [token, label, width, height, visible, onUpdateToken]);
  const del = useCallback(() => { if (!confirmDel) { setConfirmDel(true); if (confirmRef.current) clearTimeout(confirmRef.current); confirmRef.current = setTimeout(() => { setConfirmDel(false); confirmRef.current = null; }, 3000); } else { if (confirmRef.current) clearTimeout(confirmRef.current); setConfirmDel(false); onDeleteToken?.(token.id); onClose?.(); } }, [token, confirmDel, onDeleteToken, onClose]);

  const hasChanges = label !== token.label || width !== token.width || height !== token.height || visible !== token.visible;
  const persistSt = isNpc ? getNpcStatus((token.conditions as string[]) ?? []) : null;
  const hpP = hpMax > 0 ? Math.max(0, Math.min(1, hpCur / hpMax)) : 0;
  const hpBarClr = hpGradientColor(hpP);
  const conds = (token.conditions as string[]) ?? [];
  const activeIds = getActiveConditions(conds);

  return (
    <div className="thud-content">
      <div><label className="thud-section">Name</label><input type="text" value={label} onChange={(e) => setLabel(e.target.value)} className="w-full rounded border border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-1 text-xs outline-none focus:ring-1 focus:ring-[var(--color-primary)]" placeholder="Token name" /></div>
      <div><label className="thud-section">Size</label><div className="mb-1.5 flex flex-wrap gap-1">
        {CREATURE_SIZE_PRESETS.map((ps) => { const isA = sizePreset === ps.value && width === ps.width && height === ps.height; return <button key={ps.value} onClick={() => quickSize(ps.value)} disabled={isSaving} className={`rounded border px-1.5 py-0.5 text-[10px] font-medium transition ${isA ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/20 text-[var(--color-primary)]' : 'border-[var(--color-border)] text-[var(--color-text-muted)] hover:bg-[var(--color-surface-alt)] hover:text-[var(--color-text)]'}`}>{ps.label}</button>; })}
      </div></div>
      <div className="flex items-center justify-between"><label className="text-[10px] font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">Visible to players</label>
        <button onClick={toggleVis} disabled={isSaving} className={`relative h-5 w-9 rounded-full transition ${visible ? 'bg-[var(--color-primary)]' : 'bg-[var(--color-border)]'}`}><span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${visible ? 'left-[18px]' : 'left-0.5'}`} /></button>
      </div>
      {isNpc && (<div><label className="thud-section">Disposition</label><div className="flex gap-1.5">
        {(['friendly', 'neutral', 'enemy'] as NpcStatus[]).map((st) => { const isA = (persistSt ?? npcSt) === st; const clr = NPC_STATUS_COLORS[st]; return <button key={st} onClick={() => changeStatus(st)} disabled={isSaving} className="flex-1 rounded border px-1.5 py-1 text-[10px] font-semibold transition" style={{ borderColor: isA ? clr : 'var(--color-border)', background: isA ? `${clr}22` : 'transparent', color: isA ? clr : 'var(--color-text-muted)' }}>{st.charAt(0).toUpperCase() + st.slice(1)}</button>; })}
      </div></div>)}
      <div>
        <button onClick={() => setCondsOpen((v) => !v)} className="flex w-full items-center justify-between rounded px-1 py-0.5 hover:bg-[var(--color-surface-alt)] transition">
          <div className="flex items-center gap-1.5"><span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">Conditions</span>{activeIds.length > 0 && <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[9px] font-bold" style={{ background: '#ef444440', color: '#f87171' }}>{activeIds.length}</span>}</div>
          <span className="text-[10px] transition-transform duration-150" style={{ color: 'var(--color-text-muted)', display: 'inline-block', transform: condsOpen ? 'rotate(180deg)' : 'rotate(0deg)' }}>▾</span>
        </button>
        {!condsOpen && activeIds.length > 0 && <div className="mt-1.5 flex flex-wrap gap-1">{DND_CONDITIONS.filter((c) => hasCondition(conds, c.id)).map((c) => <span key={c.id} className="flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold" style={{ background: `${c.color}22`, border: `1px solid ${c.color}55`, color: c.color }}><span>{c.icon}</span><span>{c.label}</span></span>)}</div>}
        {condsOpen && <div className="mt-2 space-y-1.5">
          {activeIds.length > 0 && <button onClick={clearConds} disabled={isSaving} className="mb-1 w-full rounded border border-[var(--color-border)] px-2 py-1 text-[10px] font-medium text-[var(--color-text-muted)] transition hover:border-red-700/50 hover:bg-red-900/10 hover:text-red-400">✕ Clear all</button>}
          {[3, 2, 1].map((sev) => { const grp = DND_CONDITIONS.filter((c) => c.severity === sev); return (<div key={sev}><p className="mb-1 text-[9px] font-bold uppercase tracking-widest" style={{ color: 'var(--color-text-muted)', opacity: 0.6 }}>{sev === 3 ? 'Severe' : sev === 2 ? 'Moderate' : 'Minor'}</p><div className="grid grid-cols-2 gap-1">{grp.map((c) => { const a = hasCondition(conds, c.id); return <button key={c.id} onClick={() => toggleCond(c.id)} disabled={isSaving} title={c.description} className="flex items-center gap-1.5 rounded px-2 py-1.5 text-left text-[10px] font-medium transition" style={{ background: a ? `${c.color}22` : 'transparent', border: a ? `1px solid ${c.color}88` : '1px solid var(--color-border)', color: a ? c.color : 'var(--color-text-muted)' }}><span className="text-sm leading-none">{c.icon}</span><span>{c.label}</span></button>; })}</div></div>); })}
        </div>}
      </div>
      <div>
        <button onClick={() => setAurasOpen((v) => !v)} className="flex w-full items-center justify-between rounded px-1 py-0.5 hover:bg-[var(--color-surface-alt)] transition">
          <div className="flex items-center gap-1.5"><span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">Auras</span>{(token.auras?.length ?? 0) > 0 && <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[9px] font-bold" style={{ background: '#3b82f640', color: '#3b82f6' }}>{token.auras!.length}</span>}</div>
          <span className="text-[10px] transition-transform duration-150" style={{ color: 'var(--color-text-muted)', display: 'inline-block', transform: aurasOpen ? 'rotate(180deg)' : 'rotate(0deg)' }}>▾</span>
        </button>
        {aurasOpen && <div className="mt-2"><TokenAuraEditor auras={token.auras ?? []} onChange={changeAuras} disabled={isSaving} /></div>}
      </div>
      {isPlayer ? (
        <div className="rounded-md px-3 py-2 text-[11px] italic" style={{ background: 'rgba(124,92,191,0.08)', border: '1px solid rgba(124,92,191,0.2)', color: 'var(--color-text-muted)' }}>Player HP is managed from their character HUD.</div>
      ) : (
        <div><label className="thud-section">Hit Points</label>
          <div className="mb-2 h-2 w-full overflow-hidden rounded-full" style={{ background: 'var(--color-border)' }}><div className="h-full rounded-full transition-all duration-150" style={{ width: `${hpP * 100}%`, background: hpBarClr }} /></div>
          <div className="flex items-center gap-2"><div className="flex items-center gap-1"><label className="text-[10px] text-[var(--color-text-muted)]">Current</label><input type="number" min={0} max={hpMax} value={hpCur} onChange={(e) => hpCurChange(e.target.value)} className="w-14 rounded border border-[var(--color-border)] bg-[var(--color-bg)] px-1.5 py-0.5 text-center text-xs outline-none focus:ring-1 focus:ring-[var(--color-primary)]" /></div><span className="text-[10px] text-[var(--color-text-muted)]">/</span><div className="flex items-center gap-1"><label className="text-[10px] text-[var(--color-text-muted)]">Max</label><input type="number" min={0} max={999} value={hpMax} onChange={(e) => hpMaxChange(e.target.value)} className="w-14 rounded border border-[var(--color-border)] bg-[var(--color-bg)] px-1.5 py-0.5 text-center text-xs outline-none focus:ring-1 focus:ring-[var(--color-primary)]" /></div><span className="text-[10px] text-[var(--color-text-muted)]">HP</span></div>
        </div>
      )}
      {hasChanges && <button onClick={save} disabled={isSaving || !label.trim()} className="w-full rounded bg-[var(--color-primary)] px-3 py-1.5 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-50">{isSaving ? 'Saving…' : '💾 Save Changes'}</button>}
      <div className="border-t border-[var(--color-border)] pt-2">
        <button onClick={del} disabled={isSaving} className={`w-full rounded border px-3 py-1.5 text-xs font-semibold transition ${confirmDel ? 'border-red-500 bg-red-900/30 text-red-300 hover:bg-red-900/50' : 'border-red-700/50 text-red-400 hover:bg-red-900/20'} disabled:cursor-not-allowed disabled:opacity-50`}>{confirmDel ? '⚠ Confirm Delete' : '🗑 Delete Token'}</button>
        {confirmDel && <p className="mt-0.5 text-center text-[9px] text-red-400/70">Click again to confirm</p>}
      </div>
    </div>
  );
}

// ── Bestiary Tab ──────────────────────────────────────────────────────────────

function BestiaryTab({ campaignId, bestiaryId }: { campaignId: string; bestiaryId: string }) {
  const { data, isLoading, error } = useContentDetail(campaignId, 'monster', bestiaryId);
  if (isLoading) return <div className="thud-content"><p className="thud-empty" style={{ color: 'var(--color-text-muted)' }}>Loading stat block…</p></div>;
  if (error || !data) return <div className="thud-content"><p className="thud-empty">Could not load bestiary entry</p></div>;
  const monster = data.content;
  if (!monster) return <div className="thud-content"><p className="thud-empty">Bestiary entry not found</p></div>;
  return <div className="thud-content thud-content--bestiary"><div className="thud-bestiary"><StatBlockClassic data={monster.resolvedData} name={monster.name} /></div></div>;
}

// ── NPC Player View ───────────────────────────────────────────────────────────

function NpcPlayerView({ token, tokenHp, onClose }: { token: CanvasToken; tokenHp?: TokenHpEntry; onClose?: () => void }) {
  const hp = tokenHp ?? token.hp;
  const hasHp = hp && hp.max > 0;
  const p = hasHp ? Math.max(0, Math.min(1, hp.current / hp.max)) : 0;
  const barClr = hasHp ? hpGradientColor(p) : '#888';
  const activeConds = getActiveConditionObjects((token.conditions as string[]) ?? []);

  return (
    <div className="absolute right-3 top-3 z-20 w-[260px]">
      <div className="thud-panel">
        <div className="thud-header">
          <span className="thud-header__title">Creature</span>
          <div className="flex items-center gap-1.5 ml-auto">
            {onClose && <button type="button" onClick={onClose} className="thud-close" aria-label="Close"><IcoX size={9} /></button>}
          </div>
        </div>
        <div className="thud-accent" />
        <div className="px-3 pt-2.5 pb-1"><Identity token={token} /></div>
        <div className="thud-body">
          <div className="thud-content">
            {hasHp ? (
              <><div className="thud-hp__bar"><div className="thud-hp__fill" style={{ width: `${p * 100}%`, background: barClr, borderRadius: '99px', boxShadow: `0 0 8px ${barClr}60` }} /></div>
              <p className="text-center text-xs font-medium" style={{ color: barClr }}>{healthLabel(p)}</p></>
            ) : <p className="thud-empty">No HP data</p>}
            {activeConds.length > 0 && (
              <div className="rounded-md p-2 space-y-1.5" style={{ background: 'rgba(239,68,68,0.06)', border: '1px solid rgba(239,68,68,0.18)' }}>
                <p className="text-[9px] font-bold uppercase tracking-widest" style={{ color: 'rgba(248,113,113,0.7)' }}>Conditions</p>
                <div className="flex flex-wrap gap-1">
                  {activeConds.map((c) => <div key={c.id} title={c.description} className="flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold cursor-help" style={{ background: `${c.color}18`, border: `1px solid ${c.color}44`, color: c.color }}><span className="text-sm leading-none">{c.icon}</span><span>{c.label}</span></div>)}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Main TokenHud ─────────────────────────────────────────────────────────────

export function TokenHud({
  character, abilityScores, classes, attacks = [], spellSlots = [], resources = [], spells = [],
  items = [], currencies, skills = [], features = [], srdSpellMap = {}, srdItemMap,
  token, tokenHp, campaignId, isDm = false, isOwnToken, isLoading = false,
  onClose, onRollDice, onRollInitiative, onHpChange, onSpellSlotChange, onResourceChange,
  onCastSpell, onFeatureUse, onShortRest, onLongRest, isMutating = false,
  onCurrencyChange, onAddItem, onUpdateItem, onDeleteItem, visionRange, onVisionChange,
  onHeroicInspirationToggle, onUpdateToken, onDeleteToken, onUpdateTokenHp, isSaving,
}: TokenHudProps) {
  const [collapsed, setCollapsed] = useState(!isDm);
  const [activeTab, setActiveTab] = useState<HudTab>('vitals');

  const isNpcToken = !!token && !character && token.tokenType !== 'character';
  const isCharMode = !!character;

  // Player viewing NPC → limited view
  if (!isDm && !character && token && !isOwnToken) return <NpcPlayerView token={token} tokenHp={tokenHp} onClose={onClose} />;
  if (!isDm && !character && !isLoading) return null;
  if (isDm && !character && !token && !isLoading) return null;

  if (isLoading) return (
    <div className="pointer-events-none absolute right-3 top-3 z-20 w-[300px] animate-pulse">
      <div className="h-12 rounded-xl" style={{ border: '1px solid rgba(30,40,64,0.8)', background: 'rgba(14,19,32,0.9)' }} />
    </div>
  );

  if (!character && !token) return null;

  const combatFeats = features.filter((f) => f.actionType !== null);
  const hasSpells = spells.some((s) => s.prepared || s.known || s.alwaysPrepared) || spellSlots.some((s) => s.total > 0);
  const hasInv = items.length > 0 || currencies !== undefined || !!onAddItem;
  const hasTokenTab = isDm && !!token;
  const hasBestiary = !!token?.bestiaryId && !!campaignId;
  const npcOnly = isDm && !character && !!token;

  const tabs: TabDef[] = npcOnly ? [
    { id: 'bestiary', label: 'Bestiary', show: hasBestiary },
    { id: 'token', label: 'Token', show: true },
  ] : [
    { id: 'vitals', label: 'Vitals', show: isCharMode },
    { id: 'combat', label: 'Combat', show: isCharMode },
    { id: 'spells', label: 'Spells', show: isCharMode && hasSpells },
    { id: 'skills', label: 'Skills', show: isCharMode && !!abilityScores },
    { id: 'inventory', label: 'Bag', show: isCharMode && hasInv },
    { id: 'bestiary', label: 'Bestiary', show: hasBestiary },
    { id: 'token', label: 'Token', show: hasTokenTab },
  ];

  const effTab = npcOnly && activeTab === 'vitals' ? (hasBestiary ? 'bestiary' : 'token') : activeTab;
  const tab = tabs.find((t) => t.id === effTab && t.show) ? effTab : (tabs.find((t) => t.show)?.id ?? 'vitals');
  const castAbility = SPELL_CLASS[classes?.[0]?.className ?? ''] ?? undefined;

  return (
    <div className="absolute right-3 top-3 z-20 w-[300px] max-w-[calc(100vw-1.5rem)]">
      {collapsed ? (
        <Capsule character={character} classes={classes} token={token} tokenHp={tokenHp} isDm={isDm} onExpand={() => setCollapsed(false)} />
      ) : (
        <div className="thud-panel">
          {/* Header */}
          <div className="thud-header">
            <button type="button" onClick={() => setCollapsed(true)} className="flex flex-1 items-center gap-2 text-left" aria-label="Collapse HUD">
              <span className={`thud-header__title ${isDm ? 'thud-header__title--dm' : ''}`}>{npcOnly ? 'NPC' : isDm ? 'Inspecting' : 'Character'}</span>
              <IcoChevUp size={9} />
            </button>
            <div className="flex items-center gap-1.5">
              {(isMutating || isSaving) && <span className="thud-spinner" title="Saving…" />}
              {onClose && <button type="button" onClick={(e) => { e.stopPropagation(); onClose(); }} className="thud-close" aria-label="Close HUD"><IcoX size={9} /></button>}
            </div>
          </div>
          <div className="thud-accent" />

          {/* Identity */}
          <div className="px-3 pt-2.5 pb-1"><Identity character={character} classes={classes} token={token} isDm={isDm} isNpc={isNpcToken} /></div>

          {/* NPC inline HP */}
          {npcOnly && token && (() => {
            const hp = tokenHp ?? token.hp; const hasHp = hp && hp.max > 0;
            if (!hasHp) return null;
            const p = hpPct(hp.current, hp.max);
            return (<div className="px-3 pb-1"><div className="thud-hp"><div className="thud-hp__main"><div className="thud-hp__nums"><span className="thud-hp__current">{hp.current}</span><span className="thud-hp__sep">/ {hp.max}</span></div><span className="thud-hp__unit">HP</span></div><div className="thud-hp__bar"><div className="thud-hp__fill" style={{ width: `${p}%`, background: hpClr(p) }} /></div></div></div>);
          })()}

          {/* Tabs */}
          <TabNav tabs={tabs} active={tab} onChange={setActiveTab} />

          {/* Body */}
          <div className="thud-body">
            {tab === 'vitals' && character && <VitalsTab character={character} onRollDice={onRollDice} onRollInitiative={onRollInitiative} onHpChange={onHpChange} onShortRest={onShortRest} onLongRest={onLongRest} isMutating={isMutating} visionRange={visionRange} onVisionChange={onVisionChange} />}
            {tab === 'combat' && character && <CombatTab attacks={attacks} abilityScores={abilityScores} proficiencyBonus={character.proficiencyBonus ?? 2} spellSlots={spellSlots} resources={resources} spells={spells} srdSpellMap={srdSpellMap} features={features} classes={classes} onRollDice={onRollDice} onSpellSlotChange={onSpellSlotChange} onResourceChange={onResourceChange} onCastSpell={onCastSpell} onFeatureUse={onFeatureUse} isMutating={isMutating} heroicInspiration={character.heroicInspiration} onHeroicInspirationToggle={onHeroicInspirationToggle} />}
            {tab === 'spells' && character && <SpellsTab spells={spells} srdSpellMap={srdSpellMap} spellSlots={spellSlots} onCastSpell={onCastSpell} onSpellSlotChange={onSpellSlotChange} onRollDice={onRollDice} abilityScores={abilityScores} spellcastingAbility={castAbility} proficiencyBonus={character.proficiencyBonus ?? 2} isMutating={isMutating} />}
            {tab === 'skills' && character && abilityScores && <SkillsTab abilityScores={abilityScores} skills={skills} proficiencyBonus={character.proficiencyBonus ?? 2} onRollDice={onRollDice} />}
            {tab === 'inventory' && character && <InventoryTab items={items} currencies={currencies} onCurrencyChange={onCurrencyChange} onAddItem={onAddItem} onUpdateItem={onUpdateItem} onDeleteItem={onDeleteItem} isMutating={isMutating} srdItemMap={srdItemMap} />}
            {tab === 'bestiary' && token?.bestiaryId && campaignId && <BestiaryTab campaignId={campaignId} bestiaryId={token.bestiaryId} />}
            {tab === 'token' && token && <TokenTab token={token} onUpdateToken={onUpdateToken} onDeleteToken={onDeleteToken} onUpdateTokenHp={onUpdateTokenHp} tokenHp={tokenHp} isSaving={isSaving} onClose={onClose} />}
          </div>
        </div>
      )}
    </div>
  );
}
