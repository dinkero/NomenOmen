// ---------------------------------------------------------------------------
// TokenHud — Unified character + token panel
//
// Replaces both GameplayHud (player HUD) and DmTokenEditPanel (DM token editor).
//
// Modes:
//   1. Character mode  — player viewing own character (full tabs)
//   2. DM inspect mode — DM viewing any character (full tabs + Token tab)
//   3. NPC mode (DM)   — DM viewing an NPC token (HP + Token tab)
//   4. NPC mode (player)— player viewing NPC token (qualitative HP + conditions)
//
// Collapsed → micro-bar. Expanded → tabbed panel.
// Item hover tooltips show SRD descriptions.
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
  CreateAttackInput,
  CreateFeatureInput,
  CreateResourceInput,
  AddSpellInput,
  SrdSpell,
} from '../../types';
import type { UpdateTokenInput, TokenHpEntry, TokenAura } from '@nomenomen/shared';
import { ImportJsonButton, ImportJsonModal } from './ImportJsonModal';
import type { ImportTarget } from './ImportJsonModal';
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

// ── SRD Item info for hover tooltips ──────────────────────────────────────────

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

// ── Types ─────────────────────────────────────────────────────────────────────

export interface TokenHudProps {
  // Character data (for player/character tokens)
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

  // Token data (for NPC tokens or when DM selects any token)
  token?: CanvasToken | null;
  tokenHp?: TokenHpEntry;

  // Context
  campaignId?: string;
  isDm?: boolean;
  isOwnToken?: boolean;
  isLoading?: boolean;

  // Character mutation callbacks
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

  // Token mutation callbacks (DM only)
  onUpdateToken?: (tokenId: string, input: UpdateTokenInput) => void;
  onDeleteToken?: (tokenId: string) => void;
  onUpdateTokenHp?: (tokenId: string, hp: TokenHpEntry) => void;
  isSaving?: boolean;
  // ── Bulk import callbacks (5e.tools JSON paste) ──
  onImportSpells?: (items: AddSpellInput[]) => Promise<void> | void;
  onImportItems?: (items: AddItemInput[]) => Promise<void> | void;
  onImportAttacks?: (items: CreateAttackInput[]) => Promise<void> | void;
  onImportFeatures?: (items: CreateFeatureInput[]) => Promise<void> | void;
  onImportResources?: (items: CreateResourceInput[]) => Promise<void> | void;
}

// ── Tab type ──────────────────────────────────────────────────────────────────

type HudTab = 'vitals' | 'combat' | 'spells' | 'skills' | 'inventory' | 'token' | 'bestiary';

// ── Constants ─────────────────────────────────────────────────────────────────

const SPELLCASTING_ABILITY_BY_CLASS: Record<string, keyof CharacterAbilityScores> = {
  Bard: 'charisma', Cleric: 'wisdom', Druid: 'wisdom', Paladin: 'charisma',
  Ranger: 'wisdom', Sorcerer: 'charisma', Warlock: 'charisma', Wizard: 'intelligence',
  Artificer: 'intelligence', 'Eldritch Knight': 'intelligence', 'Arcane Trickster': 'intelligence',
};

// ── Helpers ───────────────────────────────────────────────────────────────────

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
    Abjuration: 'Abj', Conjuration: 'Conj', Divination: 'Div', Enchantment: 'Ench',
    Evocation: 'Evoc', Illusion: 'Illu', Necromancy: 'Nec', Transmutation: 'Trans',
  };
  return map[school] ?? school.slice(0, 4);
}

type AbilityScoreKey = 'strength' | 'dexterity' | 'constitution' | 'intelligence' | 'wisdom' | 'charisma';

const ABILITY_KEY_MAP: Record<string, AbilityScoreKey> = {
  str: 'strength', dex: 'dexterity', con: 'constitution', int: 'intelligence',
  wis: 'wisdom', cha: 'charisma', strength: 'strength', dexterity: 'dexterity',
  constitution: 'constitution', intelligence: 'intelligence', wisdom: 'wisdom', charisma: 'charisma',
};

type RollMode = 'normal' | 'advantage' | 'disadvantage';

function buildToHitNotation(bonus: number, mode: RollMode): string {
  const bonusPart = bonus >= 0 ? `+${bonus}` : `${bonus}`;
  if (mode === 'advantage') return bonus !== 0 ? `2d20kh1${bonusPart}` : '2d20kh1';
  if (mode === 'disadvantage') return bonus !== 0 ? `2d20kl1${bonusPart}` : '2d20kl1';
  return bonus !== 0 ? `1d20${bonusPart}` : '1d20';
}

function attackToHitNotation(atk: CharacterAttack, scores: CharacterAbilityScores, prof: number, mode: RollMode = 'normal'): string {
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

function spellDamageNotation(srd: SrdSpell, scores?: CharacterAbilityScores, castingAbility?: string): string | null {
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

function healthLabel(p: number): string {
  if (p > 0.75) return 'Healthy';
  if (p > 0.5) return 'Wounded';
  if (p > 0.25) return 'Bloodied';
  if (p > 0) return 'Near Death';
  return 'Dead';
}

function detectSizePreset(w: number, h: number): CreatureSizeValue | 'custom' {
  const match = CREATURE_SIZE_PRESETS.find((p) => p.width === w && p.height === h);
  return match ? match.value : 'custom';
}

// ── Micro SVG icons ───────────────────────────────────────────────────────────

function IconD20({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden>
      <polygon points="10,1 18,6 18,14 10,19 2,14 2,6" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" fill="none" />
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
      <path d="M10 2L14 6L12 4L10 2Z" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" fill="currentColor" opacity="0.6" />
      <path d="M3 13L2 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M6 11L4 13" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" opacity="0.5" />
    </svg>
  );
}

function IconShield({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 18" fill="none" aria-hidden>
      <path d="M8 1L1 4V9C1 13.4 4.1 16.7 8 18C11.9 16.7 15 13.4 15 9V4L8 1Z" fill="currentColor" opacity="0.12" stroke="currentColor" strokeWidth="1.2" />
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
      <path d="M1 7C1 7 4 1 10 1C16 1 19 7 19 7C19 7 16 13 10 13C4 13 1 7 1 7Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" fill="currentColor" opacity="0.1" />
      <circle cx="10" cy="7" r="2.5" stroke="currentColor" strokeWidth="1.4" fill="currentColor" opacity="0.2" />
    </svg>
  );
}

// ── Section / Divider ─────────────────────────────────────────────────────────

function SectionLabel({ children }: { children: React.ReactNode }) {
  return <p className="hud-section-head">{children}</p>;
}

function Divider() {
  return <div className="hud-divider" />;
}

// ── Tab Bar ───────────────────────────────────────────────────────────────────

const TAB_ICONS: Record<HudTab, string> = {
  vitals: '♥', combat: '⚔', spells: '✦', skills: '◎', inventory: '⊞', token: '⚙', bestiary: '📖',
};

interface TabConfig { id: HudTab; label: string; show: boolean; }

function TabBar({ tabs, active, onChange }: { tabs: TabConfig[]; active: HudTab; onChange: (t: HudTab) => void }) {
  const visible = tabs.filter((t) => t.show);
  return (
    <div className="hud-tab-bar">
      {visible.map((t) => (
        <button key={t.id} type="button" onClick={() => onChange(t.id)}
          className={`hud-tab ${active === t.id ? 'hud-tab--active' : ''}`}
          title={t.label}>
          <span className="hud-tab-icon">{TAB_ICONS[t.id]}</span>
          <span className="hud-tab-label">{t.label}</span>
        </button>
      ))}
    </div>
  );
}

// ── Item Tooltip ──────────────────────────────────────────────────────────────

function ItemTooltip({ srdItem }: { srdItem: SrdItemInfo }) {
  return (
    <div className="thud-item-tooltip">
      <p className="thud-item-tooltip-name">{srdItem.name}</p>
      {(srdItem.type || srdItem.rarity) && (
        <p className="thud-item-tooltip-type">
          {srdItem.type}{srdItem.type && srdItem.rarity ? ' · ' : ''}{srdItem.rarity ?? ''}
        </p>
      )}
      {srdItem.damage && (
        <p className="thud-item-tooltip-damage">
          {srdItem.damage}{srdItem.damageType ? ` ${srdItem.damageType}` : ''}
        </p>
      )}
      {(srdItem.weight || srdItem.cost) && (
        <p className="thud-item-tooltip-meta">
          {srdItem.weight ? `${srdItem.weight} lb` : ''}{srdItem.weight && srdItem.cost ? ' · ' : ''}{srdItem.cost ?? ''}
        </p>
      )}
      {srdItem.requiresAttunement && (
        <p className="thud-item-tooltip-attune">Requires Attunement</p>
      )}
      {srdItem.description && (
        <p className="thud-item-tooltip-desc">{srdItem.description}</p>
      )}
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
  return classes.map((c) => `${c.className} ${c.level}`).join(' / ');
}

function MicroBar({
  character,
  classes,
  token,
  tokenHp,
  isDm,
  onExpand,
}: {
  character?: Character;
  classes?: CharacterClass[];
  token?: CanvasToken | null;
  tokenHp?: TokenHpEntry;
  isDm?: boolean;
  onExpand: () => void;
}) {
  // Character mode
  if (character) {
    const pct = hpPercent(character.hitPointsCurrent, character.hitPointsMax);
    const classLabel = buildClassLabel(classes);
    return (
      <button onClick={onExpand} className="hud-glow-bar" aria-label="Expand character HUD">
        <div className="hud-ring-inner" style={{ width: 30, height: 30, borderRadius: '50%', overflow: 'hidden', background: 'rgba(10,14,24,0.9)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          {character.portraitUrl ? (
            <img src={character.portraitUrl} alt={character.name} className="h-full w-full rounded-full object-cover" />
          ) : (
            <span className="hud-ring-initial">{character.name.charAt(0).toUpperCase()}</span>
          )}
        </div>
        <div className="hud-glow-info">
          <div className="hud-glow-name-row">
            <span className="hud-glow-name">{character.name}</span>
            {classLabel && <span className="hud-glow-class">{classLabel}</span>}
          </div>
          <div className="hud-glow-hp-track">
            <div className="hud-glow-hp-fill" style={{ width: `${pct}%`, background: hpColor(pct) }} />
          </div>
          <div className="hud-glow-hp-text">
            <span style={{ color: hpColor(pct), fontWeight: 700 }}>{character.hitPointsCurrent}</span>
            <span className="hud-glow-hp-sep">/{character.hitPointsMax} HP</span>
          </div>
        </div>
        <div className="hud-glow-ac" title="Armor Class">
          <span className="hud-glow-ac-val">{character.armorClass}</span>
        </div>
        {character.heroicInspiration && <span className="hud-glow-star" title="Heroic Inspiration active">★</span>}
        <span className="hud-glow-chevron"><IconChevronDown size={9} /></span>
      </button>
    );
  }

  // NPC/token mode
  if (token) {
    const hp = tokenHp ?? token.hp;
    const hasHp = hp && hp.max > 0;
    const pct = hasHp ? hpPercent(hp.current, hp.max) : 0;
    const conditions = getActiveConditions((token.conditions as string[]) ?? []);
    return (
      <button onClick={onExpand} className="hud-glow-bar" aria-label="Expand token HUD">
        <div className="hud-ring-inner" style={{ width: 30, height: 30, borderRadius: '50%', overflow: 'hidden', background: token.color ? `${token.color}22` : 'rgba(10,14,24,0.9)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, border: token.color ? `1.5px solid ${token.color}66` : '1.5px solid rgba(124,92,191,0.25)' }}>
          {token.imageUrl ? (
            <img src={token.imageUrl} alt={token.label} className="h-full w-full rounded-full object-cover" />
          ) : (
            <span style={{ color: token.color ?? 'var(--color-primary)', fontWeight: 700, fontSize: 12 }}>{token.label.charAt(0).toUpperCase()}</span>
          )}
        </div>
        <div className="hud-glow-info">
          <div className="hud-glow-name-row">
            <span className="hud-glow-name">{token.label}</span>
            {conditions.length > 0 && <span className="hud-glow-class">{conditions.length} cond</span>}
          </div>
          {hasHp && (
            <>
              <div className="hud-glow-hp-track">
                <div className="hud-glow-hp-fill" style={{ width: `${pct}%`, background: hpColor(pct) }} />
              </div>
              <div className="hud-glow-hp-text">
                {isDm ? (
                  <><span style={{ color: hpColor(pct), fontWeight: 700 }}>{hp.current}</span><span className="hud-glow-hp-sep">/{hp.max} HP</span></>
                ) : (
                  <span style={{ color: hpGradientColor(pct / 100) }}>{healthLabel(pct / 100)}</span>
                )}
              </div>
            </>
          )}
        </div>
        <span className="hud-glow-chevron"><IconChevronDown size={9} /></span>
      </button>
    );
  }

  return null;
}

// ── Identity strip ────────────────────────────────────────────────────────────

function IdentityStrip({
  character,
  classes,
  token,
  isDm,
  isNpc,
}: {
  character?: Character;
  classes?: CharacterClass[];
  token?: CanvasToken | null;
  isDm?: boolean;
  isNpc?: boolean;
}) {
  if (character) {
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
        <div className="hud-ring-inner" style={{ width: 38, height: 38, borderRadius: '50%', overflow: 'hidden', background: 'rgba(10,14,24,0.9)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, border: '1.5px solid rgba(124,92,191,0.25)' }}>
          {character.portraitUrl ? (
            <img src={character.portraitUrl} alt={character.name} className="h-full w-full rounded-full object-cover" />
          ) : (
            <span className="hud-ring-initial">{character.name.charAt(0).toUpperCase()}</span>
          )}
        </div>
        <div className="hud-identity-text">
          {isDm && <p className="hud-identity-dm">Inspecting</p>}
          <p className="hud-identity-name">{character.name}</p>
          <p className="hud-identity-sub">{[character.race, classLabel].filter(Boolean).join(' · ')}</p>
        </div>
      </div>
    );
  }

  if (token) {
    return (
      <div className="hud-identity">
        <div className="hud-ring-inner" style={{ width: 38, height: 38, borderRadius: '50%', overflow: 'hidden', background: token.color ? `${token.color}22` : 'rgba(10,14,24,0.9)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, border: token.color ? `1.5px solid ${token.color}66` : '1.5px solid rgba(124,92,191,0.25)' }}>
          {token.imageUrl ? (
            <img src={token.imageUrl} alt={token.label} className="h-full w-full rounded-full object-cover" />
          ) : (
            <span style={{ color: token.color ?? 'var(--color-primary)', fontWeight: 700, fontSize: 15 }}>{token.label.charAt(0).toUpperCase()}</span>
          )}
        </div>
        <div className="hud-identity-text">
          {isDm && <p className="hud-identity-dm">{isNpc ? 'NPC Token' : 'Token'}</p>}
          <p className="hud-identity-name">{token.label}</p>
          <p className="hud-identity-sub">
            {token.tokenType === 'character' ? 'Player' : token.tokenType === 'npc' ? 'Creature' : 'Object'}
            {token.width > 1 || token.height > 1 ? ` · ${token.width}×${token.height}` : ''}
            {!token.visible && ' · Hidden'}
          </p>
        </div>
      </div>
    );
  }

  return null;
}

// ── Vision Range Control ───────────────────────────────────────────────────────

const VISION_PRESETS = [30, 60, 120] as const;

function VisionRangeControl({ visionRange, onVisionChange, disabled }: { visionRange: number; onVisionChange?: (feet: number) => void; disabled?: boolean }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const canEdit = !!onVisionChange;

  const startEdit = () => { if (!canEdit) return; setDraft(String(visionRange)); setEditing(true); setTimeout(() => inputRef.current?.select(), 0); };
  const commit = () => { const v = parseInt(draft, 10); if (!isNaN(v) && v > 0 && v !== visionRange) onVisionChange!(Math.round(v / 5) * 5); setEditing(false); };

  return (
    <div className="hud-vision-row">
      <div className="hud-vision-body">
        <span className="hud-section-head">Vision</span>
        {canEdit && !editing && <button type="button" disabled={disabled} onClick={startEdit} className="hud-btn hud-btn--ghost hud-btn--xs">Edit</button>}
      </div>
      {editing ? (
        <div className="hud-vision-edit-row">
          <input ref={inputRef} type="number" min={5} max={600} step={5} value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') setEditing(false); }} className="hud-vision-input" />
          <span className="hud-vision-ft">ft</span>
          <div className="hud-vision-edit-row">
            {VISION_PRESETS.map((p) => <button key={p} type="button" onClick={() => { onVisionChange!(p); setEditing(false); }} className={`hud-btn hud-btn--xs ${visionRange === p ? 'hud-btn--primary' : 'hud-btn--ghost'}`}>{p}</button>)}
          </div>
        </div>
      ) : (
        <div className="hud-vision-body">
          <button type="button" onClick={canEdit ? startEdit : undefined} disabled={disabled || !canEdit} className={`hud-vision-val ${canEdit ? 'hud-vision-btn--edit' : ''}`} title={canEdit ? 'Click to change vision range' : undefined}>
            <IconEye size={11} /><span>{visionRange} ft</span>
          </button>
          <span className="hud-vision-type">{visionRange <= 30 ? 'Normal' : visionRange <= 60 ? 'Darkvision' : 'Superior Darkvision'}</span>
        </div>
      )}
    </div>
  );
}

// ── Vitals Tab ────────────────────────────────────────────────────────────────

function VitalsTab({ character, onRollDice, onRollInitiative, onHpChange, onShortRest, onLongRest, isMutating, visionRange, onVisionChange }: {
  character: Character; onRollDice?: (n: string, l: string) => void; onRollInitiative?: () => void; onHpChange?: (c: number, t: number) => void;
  onShortRest?: () => void; onLongRest?: () => void; isMutating?: boolean; visionRange?: number; onVisionChange?: (f: number) => void;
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

  const startHp = useCallback(() => { if (!onHpChange) return; setHpDraft(String(character.hitPointsCurrent)); setEditingHp(true); setTimeout(() => hpInputRef.current?.select(), 0); }, [onHpChange, character.hitPointsCurrent]);
  const commitHp = useCallback(() => { const v = parseInt(hpDraft, 10); const next = isNaN(v) ? character.hitPointsCurrent : Math.max(0, Math.min(v, character.hitPointsMax)); onHpChange?.(next, character.hitPointsTemp); setEditingHp(false); }, [hpDraft, character, onHpChange]);
  const startTemp = useCallback(() => { if (!onHpChange) return; setTempDraft(String(character.hitPointsTemp)); setEditingTemp(true); setTimeout(() => tempInputRef.current?.select(), 0); }, [onHpChange, character.hitPointsTemp]);
  const commitTemp = useCallback(() => { const v = parseInt(tempDraft, 10); const next = isNaN(v) ? 0 : Math.max(0, v); onHpChange?.(character.hitPointsCurrent, next); setEditingTemp(false); }, [tempDraft, character, onHpChange]);
  const handleInit = () => { const bonus = character.initiativeBonus ?? 0; const n = bonus >= 0 ? `1d20+${bonus}` : `1d20${bonus}`; onRollDice?.(n, 'Initiative'); onRollInitiative?.(); };
  const hasRest = !!(onShortRest || onLongRest);

  return (
    <div className="hud-tab-content">
      <div className="hud-hp-card">
        <div className="hud-hp-main">
          <div className="hud-hp-nums">
            {editingHp ? (
              <input ref={hpInputRef} type="number" value={hpDraft} onChange={(e) => setHpDraft(e.target.value)} onBlur={commitHp} onKeyDown={(e) => { if (e.key === 'Enter') commitHp(); if (e.key === 'Escape') setEditingHp(false); }} className="hud-hp-input" />
            ) : (
              <button type="button" onClick={onHpChange ? startHp : undefined} className={`hud-hp-big ${onHpChange ? 'hud-hp-big--edit' : ''}`} title={onHpChange ? 'Click to edit HP' : undefined}>{character.hitPointsCurrent}</button>
            )}
            <span className="hud-hp-sep">/ {character.hitPointsMax}</span>
            {character.hitPointsTemp > 0 && !editingTemp && (
              <button type="button" onClick={onHpChange ? startTemp : undefined} className={`hud-hp-temp ${onHpChange ? 'hud-hp-temp--editable' : ''}`} title={onHpChange ? 'Click to edit temp HP' : undefined}>+{character.hitPointsTemp}</button>
            )}
            {editingTemp && (
              <input ref={tempInputRef} type="number" value={tempDraft} onChange={(e) => setTempDraft(e.target.value)} onBlur={commitTemp} onKeyDown={(e) => { if (e.key === 'Enter') commitTemp(); if (e.key === 'Escape') setEditingTemp(false); }} className="hud-hp-input hud-hp-input--temp" />
            )}
            {!character.hitPointsTemp && !editingTemp && onHpChange && <button type="button" onClick={startTemp} className="hud-thp-add">+THP</button>}
          </div>
          <span className="hud-hp-unit">HP</span>
        </div>
        <div className="hud-hp-track">
          <div className="hud-hp-fill" style={{ width: `${pct}%`, background: hpColor(pct) }} />
        </div>
        {character.hitPointsTemp > 0 && (
          <div className="hud-hp-track" style={{ marginTop: 2 }}>
            <div className="hud-hp-temp-fill" style={{ width: `${Math.min(100, (character.hitPointsTemp / character.hitPointsMax) * 100)}%` }} />
          </div>
        )}
      </div>
      <div className="hud-stat-grid">
        <div className="hud-stat-tile"><div className="hud-stat-tile-icon"><IconShield size={11} /></div><span className="hud-stat-tile-val">{character.armorClass}</span><span className="hud-stat-tile-lbl">AC</span></div>
        <div className="hud-stat-tile"><span className="hud-stat-tile-val">{walkSpeed}</span><span className="hud-stat-tile-lbl">ft / spd</span></div>
        <button type="button" onClick={onRollInitiative || onRollDice ? handleInit : undefined} className={`hud-stat-tile ${onRollInitiative || onRollDice ? 'hud-stat-tile--roll' : ''}`} title="Roll initiative"><span className="hud-stat-tile-val">{formatModifier(character.initiativeBonus ?? 0)}</span><span className="hud-stat-tile-lbl">Init</span></button>
        <div className="hud-stat-tile"><span className="hud-stat-tile-val">{formatModifier(character.proficiencyBonus ?? 2)}</span><span className="hud-stat-tile-lbl">Prof</span></div>
      </div>
      {visionRange !== undefined && <VisionRangeControl visionRange={visionRange} onVisionChange={onVisionChange} disabled={isMutating} />}
      {hasRest && (
        <>
          <Divider />
          {confirm ? (
            <div className="hud-confirm-row">
              <span className="hud-confirm-text">{confirm === 'short' ? 'Short rest?' : 'Long rest?'}</span>
              <button type="button" onClick={() => { if (confirm === 'short') onShortRest?.(); else onLongRest?.(); setConfirm(null); }} disabled={isMutating} className="hud-btn hud-btn--primary hud-btn--xs">Confirm</button>
              <button type="button" onClick={() => setConfirm(null)} className="hud-btn hud-btn--ghost hud-btn--xs">Cancel</button>
            </div>
          ) : (
            <div className="hud-rest-row">
              {onShortRest && <button type="button" disabled={isMutating} onClick={() => setConfirm('short')} className="hud-btn hud-btn--ghost hud-btn--sm flex-1" title="Short Rest">Short Rest</button>}
              {onLongRest && <button type="button" disabled={isMutating} onClick={() => setConfirm('long')} className="hud-btn hud-btn--ghost hud-btn--sm flex-1" title="Long Rest">Long Rest</button>}
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ── Adv/Disadv Toggle ─────────────────────────────────────────────────────────

function AdvDisadvToggle({ mode, onChange }: { mode: RollMode; onChange: (m: RollMode) => void }) {
  return (
    <div className="hud-adv-group">
      <button type="button" onClick={() => onChange(mode === 'advantage' ? 'normal' : 'advantage')} className={`hud-adv-btn ${mode === 'advantage' ? 'hud-adv-btn--active hud-adv-btn--adv' : ''}`} title="Advantage — roll 2d20 keep highest">
        <span className="hud-adv-btn-icon">▲</span><span className="hud-adv-btn-label">ADV</span>
      </button>
      <button type="button" onClick={() => onChange(mode === 'disadvantage' ? 'normal' : 'disadvantage')} className={`hud-adv-btn ${mode === 'disadvantage' ? 'hud-adv-btn--active hud-adv-btn--disadv' : ''}`} title="Disadvantage — roll 2d20 keep lowest">
        <span className="hud-adv-btn-icon">▼</span><span className="hud-adv-btn-label">DIS</span>
      </button>
    </div>
  );
}

// ── Action Economy Tracker ────────────────────────────────────────────────────

type ActionEconomy = { action: boolean; bonusAction: boolean; reaction: boolean };

function ActionEconomyTracker({ economy, onChange }: { economy: ActionEconomy; onChange: (next: ActionEconomy) => void }) {
  return (
    <div className="hud-economy">
      <span className="hud-section-head" style={{ marginBottom: 0 }}>Actions</span>
      <div className="hud-economy" style={{ gap: 4 }}>
        {([{ key: 'action', label: 'Action' }, { key: 'bonusAction', label: 'Bonus' }, { key: 'reaction', label: 'Reaction' }] as const).map(({ key, label }) => (
          <button key={key} type="button" onClick={() => onChange({ ...economy, [key]: !economy[key] })} className={`hud-economy-dot ${economy[key] ? 'hud-economy-dot--used' : ''}`} title={`${label}: ${economy[key] ? 'used (click to restore)' : 'available (click to use)'}`}>
            <span className="hud-economy-letter">{label[0]}</span>
          </button>
        ))}
        <button type="button" onClick={() => onChange({ action: false, bonusAction: false, reaction: false })} className="hud-btn hud-btn--ghost hud-btn--xs" title="Reset all actions">↺</button>
      </div>
    </div>
  );
}

// ── Spell Slot Pips ───────────────────────────────────────────────────────────

function SpellSlotPips({ slots, onSpellSlotChange, isMutating }: { slots: CharacterSpellSlot[]; onSpellSlotChange?: (l: number, u: number) => void; isMutating?: boolean }) {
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
                    <button key={i} type="button" disabled={isMutating} title={filled ? `Level ${slot.slotLevel} — click to expend` : `Level ${slot.slotLevel} — right-click to restore`} className={`hud-slot-pip ${filled ? 'hud-slot-pip--full' : 'hud-slot-pip--empty'}`}
                      onClick={() => filled && onSpellSlotChange(slot.slotLevel, slot.used + 1)}
                      onContextMenu={(e) => { e.preventDefault(); if (!filled) onSpellSlotChange(slot.slotLevel, Math.max(0, slot.used - 1)); }}
                    />
                  );
                }
                return <span key={i} className={`hud-slot-pip ${filled ? 'hud-slot-pip--full' : 'hud-slot-pip--empty'}`} />;
              })}
              <span className="hud-slot-count">{remaining}/{slot.total}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── Action type labels ────────────────────────────────────────────────────────

const ACTION_TYPE_LABELS: Record<ActionType, string> = { action: 'Action', bonus_action: 'Bonus Action', reaction: 'Reaction', passive: 'Passive' };
const ACTION_TYPE_COLORS: Record<ActionType, string> = { action: 'var(--color-primary)', bonus_action: 'var(--color-gold, #fbbf24)', reaction: '#5ecfb0', passive: 'var(--color-text-dim)' };

// ── Combat Tab ────────────────────────────────────────────────────────────────

function CombatTab({ attacks, abilityScores, proficiencyBonus: prof, spellSlots, resources, spells, srdSpellMap, features, classes, onRollDice, onSpellSlotChange, onResourceChange, onCastSpell, onFeatureUse, isMutating, heroicInspiration, onHeroicInspirationToggle, onOpenImport }: {
  attacks: CharacterAttack[]; abilityScores?: CharacterAbilityScores; proficiencyBonus: number; spellSlots: CharacterSpellSlot[];
  resources: CharacterResource[]; spells: CharacterSpell[]; srdSpellMap: Record<string, SrdSpell>; features: CharacterFeature[];
  classes?: CharacterClass[]; onRollDice?: (n: string, l: string) => void; onSpellSlotChange?: (l: number, u: number) => void;
  onResourceChange?: (id: string, c: number) => void; onCastSpell?: (id: string, l: number) => void; onFeatureUse?: (id: string) => void;
  isMutating?: boolean; heroicInspiration?: boolean; onHeroicInspirationToggle?: () => void; onOpenImport?: (target: ImportTarget) => void;
}) {
  const [rollMode, setRollMode] = useState<RollMode>('normal');
  const [economy, setEconomy] = useState<ActionEconomy>({ action: false, bonusAction: false, reaction: false });
  const [pickerSpellId, setPickerSpellId] = useState<string | null>(null);
  const [concentrationSpellId, setConcentrationSpellId] = useState<string | null>(null);

  const activeSlots = spellSlots.filter((s) => s.total > 0);
  const availableSlots = spellSlots.filter((s) => s.total > 0 && s.used < s.total);
  const spellcastingAbility = SPELLCASTING_ABILITY_BY_CLASS[classes?.[0]?.className ?? ''] ?? undefined;
  const spellAbilityKey = spellcastingAbility ? (ABILITY_KEY_MAP[spellcastingAbility] ?? undefined) : undefined;
  const spellAbilityScore = abilityScores && spellAbilityKey ? (abilityScores[spellAbilityKey] ?? 10) : null;
  const spellAtk = spellAbilityScore !== null ? spellAttackBonus(spellAbilityScore, prof) : null;
  const saveDC = spellAbilityScore !== null ? spellSaveDC(spellAbilityScore, prof) : null;
  const activeSpells = spells.filter((s) => s.prepared || s.known || s.alwaysPrepared);
  const byLevel: Record<number, CharacterSpell[]> = {};
  for (const s of activeSpells) { const srd = srdSpellMap[s.spellId]; const lvl = srd?.level ?? 0; if (!byLevel[lvl]) byLevel[lvl] = []; byLevel[lvl].push(s); }
  const spellLevels = Object.keys(byLevel).map(Number).sort((a, b) => a - b);
  const combatFeatures = features.filter((f) => f.actionType !== null);

  const handleCast = (spell: CharacterSpell, spellLevel: number, slotOverride?: number) => {
    if (!onCastSpell) return;
    const srd = srdSpellMap[spell.spellId];
    if (srd?.concentration && concentrationSpellId && concentrationSpellId !== spell.spellId) {
      const prevSrd = srdSpellMap[concentrationSpellId];
      if (!window.confirm(`You are already concentrating on ${prevSrd?.name ?? concentrationSpellId}. Replace concentration?`)) return;
    }
    if (spellLevel === 0) { onCastSpell(spell.spellId, 0); return; }
    const slots = availableSlots.filter((s) => s.slotLevel >= spellLevel);
    if (slotOverride !== undefined) { onCastSpell(spell.spellId, slotOverride); setPickerSpellId(null); if (srd?.concentration) setConcentrationSpellId(spell.spellId); return; }
    if (slots.length === 0) { onCastSpell(spell.spellId, slotOverride ?? spellLevel); if (srd?.concentration) setConcentrationSpellId(spell.spellId); return; }
    if (slots.length === 1 && slots[0]) { onCastSpell(spell.spellId, slots[0].slotLevel); setPickerSpellId(null); if (srd?.concentration) setConcentrationSpellId(spell.spellId); return; }
    setPickerSpellId((prev) => (prev === spell.spellId ? null : spell.spellId));
  };

  const hasNoContent = attacks.length === 0 && activeSlots.length === 0 && resources.length === 0 && activeSpells.length === 0 && combatFeatures.length === 0;
  const concentratingSpell = concentrationSpellId ? spells.find((s) => s.spellId === concentrationSpellId) : null;
  const concentratingSrd = concentratingSpell ? srdSpellMap[concentratingSpell.spellId] : null;

  return (
    <div className="hud-tab-content">
      {heroicInspiration !== undefined && (
        <div className="hud-inspiration-block">
          <button type="button" onClick={onHeroicInspirationToggle} disabled={!onHeroicInspirationToggle} className={`hud-inspiration-btn ${heroicInspiration ? 'hud-inspiration-btn--active' : ''}`} title={heroicInspiration ? 'Heroic Inspiration — active (click to use)' : 'Heroic Inspiration — not active (click to gain)'}>
            <span className="">{heroicInspiration ? '★' : '☆'}</span>
            <span className="">Heroic Inspiration</span>
          </button>
        </div>
      )}
      <ActionEconomyTracker economy={economy} onChange={setEconomy} />
      {onRollDice && (
        <div className="hud-adv-group">
          <span className="hud-section-head" style={{ marginBottom: 0 }}>Roll Mode</span>
          <AdvDisadvToggle mode={rollMode} onChange={setRollMode} />
          {rollMode !== 'normal' && <span className="hud-glow-class">{rollMode === 'advantage' ? 'Adv' : 'Disadv'}</span>}
        </div>
      )}
      {spellAtk !== null && saveDC !== null && activeSpells.length > 0 && (
        <><Divider /><div className="hud-spell-stats">
          <div className="hud-spell-stat-chip"><span className="hud-spell-stat-v">{spellAtk >= 0 ? `+${spellAtk}` : `${spellAtk}`}</span><span className="hud-spell-stat-l">Spell Atk</span></div>
          <div className="hud-spell-stat-chip"><span className="hud-spell-stat-v">{saveDC}</span><span className="hud-spell-stat-l">Save DC</span></div>
          {spellcastingAbility && <div className="hud-spell-stat-chip hud-spell-stat-chip--ability"><span className="hud-spell-stat-v">{(ABILITY_ABBREVIATIONS as Record<string, string>)[spellcastingAbility] ?? spellcastingAbility.slice(0, 3).toUpperCase()}</span><span className="hud-spell-stat-l">Ability</span></div>}
        </div></>
      )}
      {concentratingSpell && concentratingSrd && (
        <div className="hud-conc-block"><div className="hud-conc-header"><IconConcentration size={11} /><span className="hud-conc-title">Concentrating</span></div>
          <div className="hud-conc-body"><span className="hud-conc-name">{concentratingSrd.name}</span>{concentratingSrd.duration && <span className="hud-conc-dur">{concentratingSrd.duration}</span>}<button type="button" onClick={() => setConcentrationSpellId(null)} className="hud-btn hud-btn--ghost hud-btn--xs" title="Drop concentration">Drop</button></div>
        </div>
      )}
      {attacks.length > 0 && (
        <><Divider /><div className="hud-section-with-import"><SectionLabel>Attacks</SectionLabel>{onOpenImport && <ImportJsonButton onClick={() => onOpenImport('attack')} title="Import attacks from 5e.tools JSON" />}</div><div className="hud-attacks-list">
          {attacks.slice(0, 8).map((atk) => {
            const canRoll = !!(onRollDice && abilityScores);
            const toHit = canRoll ? attackToHitNotation(atk, abilityScores!, prof, rollMode) : null;
            const dmg = canRoll ? attackDamageNotation(atk, abilityScores!) : null;
            const displayHit = toHit ? toHit.replace('2d20kh1', 'd20').replace('2d20kl1', 'd20').replace('1d20', 'd20') : null;
            return (
              <div key={atk.id} className="hud-attack-row" title={[atk.attackType, atk.reachRange, atk.damageType, atk.notes].filter(Boolean).join(' · ') || undefined}>
                <span className="hud-attack-name">{atk.name}</span>
                {atk.damageType && <span className="hud-attack-tag">{atk.damageType}</span>}
                {toHit && displayHit && <button type="button" onClick={() => onRollDice!(toHit, `${atk.name} attack${rollMode !== 'normal' ? ` (${rollMode})` : ''}`)} className={`hud-roll-btn hud-roll-btn--hit ${rollMode === 'advantage' ? 'hud-roll-btn--adv' : rollMode === 'disadvantage' ? 'hud-roll-btn--disadv' : ''}`} title={`To-hit: ${toHit}`}><IconD20 size={10} /><span>{displayHit}</span></button>}
                {dmg && <button type="button" onClick={() => onRollDice!(dmg, `${atk.name} damage`)} className="hud-roll-btn hud-roll-btn--dmg" title={`Damage: ${dmg}`}><IconSword size={9} /><span>{dmg}</span></button>}
                {!canRoll && atk.damageDice && <span className="hud-attack-dice">{atk.damageDice}</span>}
              </div>
            );
          })}
        </div></>
      )}
      {activeSpells.length > 0 && (
        <><Divider /><SectionLabel>Spells</SectionLabel>
          {spellLevels.map((lvl) => (
            <div key={lvl}>
              <p className="hud-spell-level-label">{lvl === 0 ? 'Cantrips' : `Level ${lvl}`}</p>
              <div className="hud-spell-list">
                {(byLevel[lvl] ?? []).map((spell) => {
                  const srd = srdSpellMap[spell.spellId]; const name = srd?.name ?? spell.spellId; const school = schoolAbbr(srd?.school);
                  const dmgN = srd ? spellDamageNotation(srd, abilityScores, spellcastingAbility) : null;
                  const isOpen = pickerSpellId === spell.spellId; const isConcentrating = concentrationSpellId === spell.spellId;
                  const spellAtkNotation = srd?.attackType && srd.attackType !== 'none' && spellAtk !== null ? buildToHitNotation(spellAtk, rollMode) : null;
                  return (
                    <div key={spell.id}>
                      <div className={`hud-spell-row ${isConcentrating ? 'hud-spell-row--concentrating' : ''}`} title={[srd?.school, srd?.castingTime, srd?.range, srd?.duration].filter(Boolean).join(' · ') || undefined}>
                        <span className="hud-spell-name">{name}</span>
                        <div className="hud-spell-badges">
                          {school && <span className="hud-badge">{school}</span>}
                          {srd?.concentration && <span className={`hud-badge hud-badge--blue ${isConcentrating ? 'hud-badge--conc-active' : ''}`} title="Concentration">C</span>}
                          {srd?.ritual && <span className="hud-badge hud-badge--violet" title="Ritual">R</span>}
                        </div>
                        <div className="hud-spell-actions">
                          {spellAtkNotation && onRollDice && <button type="button" disabled={isMutating} onClick={(e) => { e.stopPropagation(); onRollDice(spellAtkNotation, `${name} spell attack${rollMode !== 'normal' ? ` (${rollMode})` : ''}`); }} className={`hud-roll-btn hud-roll-btn--hit hud-roll-btn--xs ${rollMode === 'advantage' ? 'hud-roll-btn--adv' : rollMode === 'disadvantage' ? 'hud-roll-btn--disadv' : ''}`} title={`Spell attack: ${spellAtkNotation}`}><IconD20 size={8} /><span>Atk</span></button>}
                          {dmgN && onRollDice && <button type="button" disabled={isMutating} onClick={(e) => { e.stopPropagation(); onRollDice(dmgN, `${name} damage`); }} className="hud-roll-btn hud-roll-btn--dmg hud-roll-btn--xs" title={`Roll damage: ${dmgN}`}><IconSword size={9} /><span>{dmgN}</span></button>}
                          {onCastSpell && <button type="button" disabled={isMutating} onClick={() => handleCast(spell, lvl)} className={`hud-cast-btn ${isOpen ? 'hud-cast-btn--open' : ''} ${isConcentrating ? 'hud-cast-btn--concentrating' : ''}`} title={lvl === 0 ? 'Cast cantrip' : 'Cast — choose slot'}>{lvl === 0 ? 'Cast' : isOpen ? '▾' : 'Cast'}</button>}
                        </div>
                      </div>
                      {isOpen && onCastSpell && lvl > 0 && (
                        <div className="hud-slot-picker"><span className="hud-slot-picker-label">At level:</span>
                          {availableSlots.filter((s) => s.slotLevel >= lvl).map((s) => <button key={s.slotLevel} type="button" disabled={isMutating} onClick={() => handleCast(spell, lvl, s.slotLevel)} className="hud-btn hud-btn--slot hud-btn--xs">{s.slotLevel}</button>)}
                          {availableSlots.filter((s) => s.slotLevel >= lvl).length === 0 && <span className="hud-no-slots">No slots</span>}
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
      {activeSlots.length > 0 && (<><Divider /><SectionLabel>Spell Slots</SectionLabel><SpellSlotPips slots={activeSlots} onSpellSlotChange={onSpellSlotChange} isMutating={isMutating} /></>)}
      {resources.length > 0 && (
        <><Divider /><div className="hud-section-with-import"><SectionLabel>Resources</SectionLabel>{onOpenImport && <ImportJsonButton onClick={() => onOpenImport('resource')} title="Import resources from 5e.tools JSON" />}</div><div className="hud-resources">
          {resources.map((res) => (
            <div key={res.id} className="hud-resource-row"><span className="hud-resource-name">{res.name}</span><div className="hud-slot-pips">
              {Array.from({ length: Math.min(res.max, 12) }).map((_, i) => {
                const filled = i < res.current;
                if (onResourceChange) return <button key={i} type="button" disabled={isMutating} title={filled ? 'Click to expend' : 'Right-click to restore'} className={`hud-res-pip ${filled ? 'hud-res-pip--full' : ''}`} onClick={() => filled && onResourceChange(res.id, Math.max(0, res.current - 1))} onContextMenu={(e) => { e.preventDefault(); if (!filled) onResourceChange(res.id, Math.min(res.max, res.current + 1)); }} />;
                return <span key={i} className={`hud-res-pip ${filled ? 'hud-res-pip--full' : ''}`} />;
              })}
              {res.max > 12 && <span className="hud-slot-count">{res.current}/{res.max}</span>}
            </div></div>
          ))}
        </div></>
      )}
      {combatFeatures.length > 0 && (
        <><Divider /><div className="hud-section-with-import"><SectionLabel>Abilities</SectionLabel>{onOpenImport && <ImportJsonButton onClick={() => onOpenImport('feature')} title="Import features from 5e.tools JSON" />}</div><div className="hud-features">
          {(['action', 'bonus_action', 'reaction', 'passive'] as ActionType[]).map((type) => {
            const group = combatFeatures.filter((f) => f.actionType === type); if (group.length === 0) return null;
            return (
              <div key={type} className="hud-feature-group">
                <p className="hud-feature-type-label" style={{ color: ACTION_TYPE_COLORS[type] }}><span className="hud-feature-type-dot" style={{ background: ACTION_TYPE_COLORS[type] }} />{ACTION_TYPE_LABELS[type]}</p>
                {group.map((feat) => (
                  <div key={feat.id} className="hud-feature-row"><div className="hud-feature-info"><span className="hud-feature-name">{feat.name}</span>{feat.source && <span className="hud-feature-source">{feat.source}</span>}</div>
                    {feat.usesMax !== null && <div className="hud-slot-pips">
                      {Array.from({ length: Math.min(feat.usesMax, 10) }).map((_, i) => {
                        const filled = i < (feat.usesRemaining ?? 0);
                        if (onFeatureUse) return <button key={i} type="button" disabled={isMutating || !filled} title={filled ? 'Click to use' : 'Expended'} className={`hud-res-pip ${filled ? 'hud-res-pip--full' : ''}`} onClick={() => filled && onFeatureUse(feat.id)} />;
                        return <span key={i} className={`hud-res-pip ${filled ? 'hud-res-pip--full' : ''}`} />;
                      })}
                      {feat.usesMax > 10 && <span className="hud-slot-count">{feat.usesRemaining ?? 0}/{feat.usesMax}</span>}
                    </div>}
                  </div>
                ))}
              </div>
            );
          })}
        </div></>
      )}
      {hasNoContent && (<><Divider /><p className="hud-empty">No combat data</p></>)}
    </div>
  );
}

// ── Spells Tab ────────────────────────────────────────────────────────────────

function SpellsTab({ spells, srdSpellMap, spellSlots, onCastSpell, onSpellSlotChange, onRollDice, abilityScores, spellcastingAbility, proficiencyBonus, isMutating, onOpenImport }: {
  spells: CharacterSpell[]; srdSpellMap: Record<string, SrdSpell>; spellSlots: CharacterSpellSlot[];
  onCastSpell?: (id: string, l: number) => void; onSpellSlotChange?: (l: number, u: number) => void;
  onRollDice?: (n: string, l: string) => void; abilityScores?: CharacterAbilityScores; spellcastingAbility?: string; proficiencyBonus?: number; isMutating?: boolean;
  onOpenImport?: (target: ImportTarget) => void;
}) {
  const [pickerSpellId, setPickerSpellId] = useState<string | null>(null);
  const [concentrationSpellId, setConcentrationSpellId] = useState<string | null>(null);
  const active = spells.filter((s) => s.prepared || s.known || s.alwaysPrepared);
  const availableSlots = spellSlots.filter((s) => s.total > 0 && s.used < s.total);
  const spellAbilityScore = abilityScores && spellcastingAbility ? abilityScores[ABILITY_KEY_MAP[spellcastingAbility] ?? 'intelligence'] ?? 10 : 10;
  const prof = proficiencyBonus ?? 2;
  const spellAtk = spellAbilityScore !== undefined ? Math.floor((spellAbilityScore - 10) / 2) + prof : null;
  const saveDC = spellAtk !== null ? 8 + spellAtk : null;
  const byLevel: Record<number, CharacterSpell[]> = {};
  for (const s of active) { const srd = srdSpellMap[s.spellId]; const lvl = srd?.level ?? 0; if (!byLevel[lvl]) byLevel[lvl] = []; byLevel[lvl].push(s); }
  const levels = Object.keys(byLevel).map(Number).sort((a, b) => a - b);

  const handleCast = (spell: CharacterSpell, spellLevel: number, slotOverride?: number) => {
    if (!onCastSpell) return;
    const srd = srdSpellMap[spell.spellId];
    if (srd?.concentration && concentrationSpellId && concentrationSpellId !== spell.spellId) {
      if (!window.confirm(`You are already concentrating on ${srdSpellMap[concentrationSpellId]?.name ?? concentrationSpellId}. Replace concentration?`)) return;
    }
    if (spellLevel === 0) { onCastSpell(spell.spellId, 0); return; }
    const slots = availableSlots.filter((s) => s.slotLevel >= spellLevel);
    if (slotOverride !== undefined) { onCastSpell(spell.spellId, slotOverride); setPickerSpellId(null); if (srd?.concentration) setConcentrationSpellId(spell.spellId); return; }
    if (slots.length === 0) { onCastSpell(spell.spellId, slotOverride ?? spellLevel); if (srd?.concentration) setConcentrationSpellId(spell.spellId); return; }
    if (slots.length === 1 && slots[0]) { onCastSpell(spell.spellId, slots[0].slotLevel); setPickerSpellId(null); if (srd?.concentration) setConcentrationSpellId(spell.spellId); return; }
    setPickerSpellId((prev) => (prev === spell.spellId ? null : spell.spellId));
  };

  const activeSlots = spellSlots.filter((s) => s.total > 0);
  if (active.length === 0 && activeSlots.length === 0) return <div className="hud-tab-content"><p className="hud-empty">No prepared spells</p></div>;
  const concentratingSpell = concentrationSpellId ? spells.find((s) => s.spellId === concentrationSpellId) : null;
  const concentratingSrd = concentratingSpell ? srdSpellMap[concentratingSpell.spellId] : null;

  return (
    <div className="hud-tab-content">
      {onOpenImport && <div className="hud-section-with-import" style={{ marginBottom: 4 }}><SectionLabel>Spellbook</SectionLabel><ImportJsonButton onClick={() => onOpenImport('spell')} title="Import spells from 5e.tools JSON" /></div>}
      {(spellAtk !== null || saveDC !== null) && abilityScores && (
        <div className="hud-spell-stats">
          {spellAtk !== null && <div className="hud-spell-stat-chip"><span className="hud-spell-stat-v">{spellAtk >= 0 ? `+${spellAtk}` : `${spellAtk}`}</span><span className="hud-spell-stat-l">Atk</span></div>}
          {saveDC !== null && <div className="hud-spell-stat-chip"><span className="hud-spell-stat-v">{saveDC}</span><span className="hud-spell-stat-l">Save DC</span></div>}
          {spellcastingAbility && <div className="hud-spell-stat-chip hud-spell-stat-chip--ability"><span className="hud-spell-stat-v">{(ABILITY_ABBREVIATIONS as Record<string, string>)[spellcastingAbility] ?? spellcastingAbility.slice(0, 3).toUpperCase()}</span><span className="hud-spell-stat-l">Ability</span></div>}
        </div>
      )}
      {concentratingSpell && concentratingSrd && (
        <div className="hud-conc-block"><div className="hud-conc-header"><IconConcentration size={11} /><span className="hud-conc-title">Concentrating</span></div>
          <div className="hud-conc-body"><span className="hud-conc-name">{concentratingSrd.name}</span>{concentratingSrd.duration && <span className="hud-conc-dur">{concentratingSrd.duration}</span>}<button type="button" onClick={() => setConcentrationSpellId(null)} className="hud-btn hud-btn--ghost hud-btn--xs" title="Drop concentration">Drop</button></div>
        </div>
      )}
      {activeSlots.length > 0 && (<><SectionLabel>Spell Slots</SectionLabel><SpellSlotPips slots={activeSlots} onSpellSlotChange={onSpellSlotChange} isMutating={isMutating} />{active.length > 0 && <Divider />}</>)}
      {levels.map((lvl, li) => (
        <div key={lvl}>{li > 0 && <Divider />}<SectionLabel>{lvl === 0 ? 'Cantrips' : `Level ${lvl}`}</SectionLabel>
          <div className="hud-spell-list">
            {(byLevel[lvl] ?? []).map((spell) => {
              const srd = srdSpellMap[spell.spellId]; const name = srd?.name ?? spell.spellId; const school = schoolAbbr(srd?.school);
              const dmgN = srd ? spellDamageNotation(srd, abilityScores, spellcastingAbility) : null;
              const isOpen = pickerSpellId === spell.spellId; const isConcentrating = concentrationSpellId === spell.spellId;
              const spellAtkNotation = srd?.attackType && srd.attackType !== 'none' && spellAtk !== null ? buildToHitNotation(spellAtk, 'normal') : null;
              return (
                <div key={spell.id}>
                  <div className={`hud-spell-row ${isConcentrating ? 'hud-spell-row--concentrating' : ''}`} title={[srd?.school, srd?.castingTime, srd?.range, srd?.duration].filter(Boolean).join(' · ') || undefined}>
                    <span className="hud-spell-name">{name}</span>
                    <div className="hud-spell-badges">{school && <span className="hud-badge">{school}</span>}{srd?.concentration && <span className={`hud-badge hud-badge--blue ${isConcentrating ? 'hud-badge--conc-active' : ''}`} title="Concentration">C</span>}{srd?.ritual && <span className="hud-badge hud-badge--violet" title="Ritual">R</span>}{spell.alwaysPrepared && <span className="hud-badge hud-badge--gold" title="Always prepared">★</span>}</div>
                    <div className="hud-spell-actions">
                      {spellAtkNotation && onRollDice && <button type="button" disabled={isMutating} onClick={(e) => { e.stopPropagation(); onRollDice(spellAtkNotation, `${name} spell attack`); }} className="hud-roll-btn hud-roll-btn--hit hud-roll-btn--xs" title={`Spell attack: ${spellAtkNotation}`}><IconD20 size={8} /><span>Atk</span></button>}
                      {dmgN && onRollDice && <button type="button" disabled={isMutating} onClick={(e) => { e.stopPropagation(); onRollDice(dmgN, `${name} damage`); }} className="hud-roll-btn hud-roll-btn--dmg hud-roll-btn--xs" title={`Roll damage: ${dmgN}`}><IconSword size={9} /><span>{dmgN}</span></button>}
                      {onCastSpell && <button type="button" disabled={isMutating} onClick={() => handleCast(spell, lvl)} className={`hud-cast-btn ${isOpen ? 'hud-cast-btn--open' : ''} ${isConcentrating ? 'hud-cast-btn--concentrating' : ''}`} title={lvl === 0 ? 'Cast cantrip' : 'Cast — choose slot'}>{lvl === 0 ? 'Cast' : isOpen ? '▾' : 'Cast'}</button>}
                    </div>
                  </div>
                  {isOpen && onCastSpell && lvl > 0 && (
                    <div className="hud-slot-picker"><span className="hud-slot-picker-label">At level:</span>
                      {availableSlots.filter((s) => s.slotLevel >= lvl).map((s) => <button key={s.slotLevel} type="button" disabled={isMutating} onClick={() => handleCast(spell, lvl, s.slotLevel)} className="hud-btn hud-btn--slot hud-btn--xs">{s.slotLevel}</button>)}
                      {availableSlots.filter((s) => s.slotLevel >= lvl).length === 0 && <span className="hud-no-slots">No slots</span>}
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
  const SAVE_ABILITIES: Array<{ ability: keyof CharacterAbilityScores; profKey: keyof CharacterAbilityScores; abbr: string; label: string }> = [
    { ability: 'strength', profKey: 'strengthSaveProficient', abbr: 'STR', label: 'Strength' },
    { ability: 'dexterity', profKey: 'dexteritySaveProficient', abbr: 'DEX', label: 'Dexterity' },
    { ability: 'constitution', profKey: 'constitutionSaveProficient', abbr: 'CON', label: 'Constitution' },
    { ability: 'intelligence', profKey: 'intelligenceSaveProficient', abbr: 'INT', label: 'Intelligence' },
    { ability: 'wisdom', profKey: 'wisdomSaveProficient', abbr: 'WIS', label: 'Wisdom' },
    { ability: 'charisma', profKey: 'charismaSaveProficient', abbr: 'CHA', label: 'Charisma' },
  ];

  return (
    <div className="hud-tab-content">
      <div className="hud-section-head"><span className="hud-section-head">Proficiency Bonus</span><span className="hud-glow-ac-val">{formatModifier(proficiencyBonus)}</span></div>
      <Divider />
      <SectionLabel>Saving Throws</SectionLabel>
      <div className="hud-skill-list">
        {SAVE_ABILITIES.map(({ ability, profKey, abbr, label }) => {
          const isProficient = abilityScores[profKey] as boolean;
          const mod = abilityModifier(abilityScores[ability] as number);
          const bonus = isProficient ? mod + proficiencyBonus : mod;
          const n = bonus >= 0 ? `1d20+${bonus}` : `1d20${bonus}`;
          return (
            <button key={ability} type="button" onClick={onRollDice ? () => onRollDice(n, `${label} Save`) : undefined} className={`hud-skill-row ${onRollDice ? 'hud-skill-row--roll' : ''}`} title={onRollDice ? `Roll ${label} save (${n})` : undefined}>
              <span className="hud-skill-pip" style={{ background: isProficient ? 'var(--color-primary)' : 'transparent', borderColor: isProficient ? 'transparent' : 'rgba(30,40,64,0.8)', boxShadow: isProficient ? '0 0 4px rgba(124,92,191,0.4)' : 'none' }} title={isProficient ? 'Proficient' : 'Not proficient'} />
              <span className="hud-skill-name">{abbr} Save</span>
              <span className="hud-skill-bonus">{formatModifier(bonus)}</span>
            </button>
          );
        })}
      </div>
      <Divider />
      <SectionLabel>Ability Checks</SectionLabel>
      <div className="hud-ability-strip">
        {ABILITY_NAMES.map((ability) => {
          const score = abilityScores[ability]; const mod = abilityModifier(score); const abbr = ABILITY_ABBREVIATIONS[ability]; const label = ability.charAt(0).toUpperCase() + ability.slice(1);
          const n = mod >= 0 ? `1d20+${mod}` : `1d20${mod}`;
          return <button key={ability} type="button" onClick={onRollDice ? () => onRollDice(n, `${label} check`) : undefined} className={`hud-ability-hex ${onRollDice ? 'hud-ability-hex--roll' : ''}`} title={onRollDice ? `${label}: ${score} — roll ${n}` : `${label}: ${score}`}><span className="hud-ability-mod">{formatModifier(mod)}</span><span className="hud-ability-abbr">{abbr}</span></button>;
        })}
      </div>
      <Divider /><SectionLabel>Skills</SectionLabel>
      <div className="hud-skill-list">
        {SKILL_NAMES.map((skillName) => {
          const entry = profMap.get(skillName); const proficient = entry?.proficient ?? false; const expertise = entry?.expertise ?? false;
          const bonus = skillBonus(skillName, abilityScores, proficient, expertise, proficiencyBonus);
          const n = bonus >= 0 ? `1d20+${bonus}` : `1d20${bonus}`;
          return (
            <button key={skillName} type="button" onClick={onRollDice ? () => onRollDice(n, `${skillName} check`) : undefined} className={`hud-skill-row ${onRollDice ? 'hud-skill-row--roll' : ''}`} title={onRollDice ? `Roll ${skillName} (${n})` : undefined}>
              <span className="hud-skill-pip" style={{ background: expertise ? '#fcd34d' : proficient ? 'var(--color-primary)' : 'transparent', borderColor: expertise || proficient ? 'transparent' : 'rgba(30,40,64,0.8)', boxShadow: expertise ? '0 0 4px rgba(252,211,77,0.5)' : proficient ? '0 0 4px rgba(124,92,191,0.4)' : 'none' }} title={expertise ? 'Expertise' : proficient ? 'Proficient' : 'Not proficient'} />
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

function InventoryTab({ items, currencies, onCurrencyChange, onAddItem, onUpdateItem, onDeleteItem, isMutating, srdItemMap, onOpenImport }: {
  items: CharacterItem[]; currencies?: CharacterCurrencies; onCurrencyChange?: (i: UpdateCurrenciesInput) => void;
  onAddItem?: (i: AddItemInput) => void; onUpdateItem?: (id: string, i: UpdateItemInput) => void;
  onDeleteItem?: (id: string) => void; isMutating?: boolean; srdItemMap?: Record<string, SrdItemInfo>;
  onOpenImport?: (target: ImportTarget) => void;
}) {
  const [editCurrency, setEditCurrency] = useState(false);
  const [draft, setDraft] = useState<Record<CurrencyKey, number>>({ copper: currencies?.copper ?? 0, silver: currencies?.silver ?? 0, electrum: currencies?.electrum ?? 0, gold: currencies?.gold ?? 0, platinum: currencies?.platinum ?? 0 });
  const [addOpen, setAddOpen] = useState(false);
  const [addName, setAddName] = useState('');
  const [addQty, setAddQty] = useState(1);
  const [editingQtyId, setEditingQtyId] = useState<string | null>(null);
  const [qtyDraft, setQtyDraft] = useState(1);
  const [hoveredItemId, setHoveredItemId] = useState<string | null>(null);

  const saveCurrency = () => { onCurrencyChange?.(draft); setEditCurrency(false); };

  return (
    <div className="hud-tab-content">
      {currencies !== undefined && (
        <>
          <div className="hud-currency-header"><SectionLabel>Currency</SectionLabel>{onCurrencyChange && !editCurrency && <button type="button" onClick={() => setEditCurrency(true)} className="hud-btn hud-btn--ghost hud-btn--xs">Edit</button>}</div>
          {editCurrency ? (
            <div className="hud-currency-editor"><div className="hud-currency-inputs">
              {CURRENCY_DENOM.map(({ key, label, color }) => <div key={key} className="hud-currency-field"><span className="hud-currency-label" style={{ color }}>{label}</span><input type="number" min={0} value={draft[key as CurrencyKey]} onChange={(e) => setDraft((d) => ({ ...d, [key]: Math.max(0, parseInt(e.target.value, 10) || 0) }))} className="hud-currency-input" /></div>)}
            </div><div className="flex gap-1.5"><button type="button" disabled={isMutating} onClick={saveCurrency} className="hud-btn hud-btn--primary hud-btn--sm flex-1">Save</button><button type="button" onClick={() => setEditCurrency(false)} className="hud-btn hud-btn--ghost hud-btn--sm">Cancel</button></div></div>
          ) : (
            <div className="hud-currency-row">{CURRENCY_DENOM.map(({ key, label, color }) => <div key={key} className="hud-currency-chip" title={label}><span className="hud-currency-amount" style={{ color }}>{currencies[key as CurrencyKey] ?? 0}</span><span className="hud-currency-denom">{label}</span></div>)}</div>
          )}
          <Divider />
        </>
      )}
      <div className="hud-items-header">
        <SectionLabel>Items ({items.length})</SectionLabel>
        <div className="flex items-center gap-2">
          {onOpenImport && <ImportJsonButton onClick={() => onOpenImport('item')} title="Import items from 5e.tools JSON" />}
          <span className="hud-items-sub">{items.filter((i) => i.equipped).length} equipped</span>
          {items.some((i) => i.attuned) && <span className="hud-badge hud-badge--violet" title={`Attuned ${items.filter((i) => i.attuned).length}/3`}>Att {items.filter((i) => i.attuned).length}/3</span>}
        </div>
      </div>
      {items.length === 0 ? <p className="hud-empty">No items</p> : (
        <div className="hud-item-list">
          {items.map((item) => {
            const name = item.customName ?? item.srdItemName ?? 'Unknown';
            const isEditQty = editingQtyId === item.id;
            const srdItem = item.itemId ? srdItemMap?.[item.itemId] : undefined;
            const isHovered = hoveredItemId === item.id;
            return (
              <div key={item.id} className="hud-item-row" style={{ position: 'relative' }}
                onMouseEnter={() => srdItem && setHoveredItemId(item.id)}
                onMouseLeave={() => setHoveredItemId(null)}
              >
                {onUpdateItem && <button type="button" disabled={isMutating} onClick={() => onUpdateItem(item.id, { equipped: !item.equipped })} className={`hud-equip-toggle ${item.equipped ? 'hud-equip-toggle--on' : ''}`} title={item.equipped ? 'Unequip' : 'Equip'}>{item.equipped ? 'Eq' : '—'}</button>}
                <span className={`hud-item-name truncate ${!item.equipped ? 'opacity-60' : ''}`} title={item.notes ?? name}>{name}</span>
                {item.attuned && <span className="hud-badge hud-badge--violet">Att</span>}
                {isEditQty ? (
                  <input type="number" min={1} autoFocus value={qtyDraft} onChange={(e) => setQtyDraft(Math.max(1, parseInt(e.target.value, 10) || 1))} onBlur={() => { onUpdateItem?.(item.id, { quantity: qtyDraft }); setEditingQtyId(null); }} onKeyDown={(e) => { if (e.key === 'Enter') { onUpdateItem?.(item.id, { quantity: qtyDraft }); setEditingQtyId(null); } if (e.key === 'Escape') setEditingQtyId(null); }} className="hud-qty-input" />
                ) : (
                  <button type="button" disabled={!onUpdateItem || isMutating} onClick={() => { if (onUpdateItem) { setQtyDraft(item.quantity); setEditingQtyId(item.id); } }} className="hud-qty-badge">×{item.quantity}</button>
                )}
                {onDeleteItem && <button type="button" disabled={isMutating} onClick={() => onDeleteItem(item.id)} className="hud-item-del" title="Remove"><IconX size={9} /></button>}
                {isHovered && srdItem && <ItemTooltip srdItem={srdItem} />}
              </div>
            );
          })}
        </div>
      )}
      {onAddItem && (
        <>{addOpen ? (
          <div className="hud-add-form">
            <input type="text" placeholder="Item name…" autoFocus value={addName} onChange={(e) => setAddName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && addName.trim()) { onAddItem({ customName: addName.trim(), quantity: addQty, equipped: false }); setAddName(''); setAddQty(1); setAddOpen(false); } if (e.key === 'Escape') setAddOpen(false); }} className="hud-add-input" />
            <div className="flex items-center gap-2"><span className="hud-add-qty-label">Qty</span><input type="number" min={1} value={addQty} onChange={(e) => setAddQty(Math.max(1, parseInt(e.target.value, 10) || 1))} className="hud-qty-input" /><button type="button" disabled={!addName.trim() || isMutating} onClick={() => { onAddItem({ customName: addName.trim(), quantity: addQty, equipped: false }); setAddName(''); setAddQty(1); setAddOpen(false); }} className="hud-btn hud-btn--primary hud-btn--sm">Add</button><button type="button" onClick={() => setAddOpen(false)} className="hud-btn hud-btn--ghost hud-btn--sm">✕</button></div>
          </div>
        ) : <button type="button" onClick={() => setAddOpen(true)} className="hud-add-trigger">+ Add item</button>}</>
      )}
    </div>
  );
}

// ── Token Tab (DM-only token controls) ────────────────────────────────────────

function TokenTab({ token, onUpdateToken, onDeleteToken, onUpdateTokenHp, tokenHp, isSaving, onClose }: {
  token: CanvasToken; onUpdateToken?: (id: string, i: UpdateTokenInput) => void;
  onDeleteToken?: (id: string) => void; onUpdateTokenHp?: (id: string, hp: TokenHpEntry) => void;
  tokenHp?: TokenHpEntry; isSaving?: boolean; onClose?: () => void;
}) {
  const [label, setLabel] = useState(token.label);
  const [width, setWidth] = useState(token.width);
  const [height, setHeight] = useState(token.height);
  const [visible, setVisible] = useState(token.visible);
  const [sizePreset, setSizePreset] = useState<CreatureSizeValue | 'custom'>(detectSizePreset(token.width, token.height));
  const [confirmDelete, setConfirmDelete] = useState(false);
  const confirmTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [hpCurrent, setHpCurrent] = useState(0);
  const [hpMax, setHpMax] = useState(0);
  const isPlayer = token.tokenType === 'character';
  const isNpc = token.tokenType === 'npc';
  const [npcStatus, setNpcStatusState] = useState<NpcStatus>('enemy');
  const [conditionsExpanded, setConditionsExpanded] = useState(false);
  const [aurasExpanded, setAurasExpanded] = useState(false);
  const prevTokenId = useRef<string | null>(null);

  useEffect(() => {
    if (token.id !== prevTokenId.current) {
      setLabel(token.label); setWidth(token.width); setHeight(token.height); setVisible(token.visible);
      setSizePreset(detectSizePreset(token.width, token.height));
      if (token.tokenType === 'npc') setNpcStatusState(getNpcStatus((token.conditions as string[]) ?? []));
      const activeConds = getActiveConditions((token.conditions as string[]) ?? []);
      if (activeConds.length > 0) setConditionsExpanded(true);
      prevTokenId.current = token.id;
    }
  }, [token]);

  useEffect(() => {
    if (tokenHp) { setHpCurrent(tokenHp.current); setHpMax(tokenHp.max); }
    else { setHpCurrent(token.hp?.current ?? 10); setHpMax(token.hp?.max ?? 10); }
  }, [tokenHp, token?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleQuickSize = useCallback((preset: CreatureSizeValue) => {
    const p = CREATURE_SIZE_PRESETS.find((s) => s.value === preset); if (!p) return;
    setSizePreset(preset); setWidth(p.width); setHeight(p.height);
    onUpdateToken?.(token.id, { width: p.width, height: p.height });
  }, [token, onUpdateToken]);

  const handleToggleVisibility = useCallback(() => {
    const newVisible = !visible; setVisible(newVisible);
    onUpdateToken?.(token.id, { visible: newVisible });
  }, [token, visible, onUpdateToken]);

  const handleNpcStatusChange = useCallback((status: NpcStatus) => {
    setNpcStatusState(status);
    const updated = setNpcStatus((token.conditions as string[]) ?? [], status);
    onUpdateToken?.(token.id, { conditions: updated });
  }, [token, onUpdateToken]);

  const handleToggleCondition = useCallback((conditionId: string) => {
    const updated = toggleCondition((token.conditions as string[]) ?? [], conditionId);
    onUpdateToken?.(token.id, { conditions: updated });
  }, [token, onUpdateToken]);

  const handleClearAllConditions = useCallback(() => {
    const updated = clearAllConditions((token.conditions as string[]) ?? []);
    onUpdateToken?.(token.id, { conditions: updated });
  }, [token, onUpdateToken]);

  const handleAurasChange = useCallback((newAuras: TokenAura[]) => {
    onUpdateToken?.(token.id, { auras: newAuras });
  }, [token, onUpdateToken]);

  const handleHpCurrentChange = useCallback((raw: string) => {
    const value = Math.max(0, Math.min(hpMax, parseInt(raw, 10) || 0));
    setHpCurrent(value); onUpdateTokenHp?.(token.id, { current: value, max: hpMax });
  }, [token, hpMax, onUpdateTokenHp]);

  const handleHpMaxChange = useCallback((raw: string) => {
    const value = Math.max(0, parseInt(raw, 10) || 0);
    const clampedCurrent = Math.min(hpCurrent, value);
    setHpMax(value); setHpCurrent(clampedCurrent);
    onUpdateTokenHp?.(token.id, { current: clampedCurrent, max: value });
  }, [token, hpCurrent, onUpdateTokenHp]);

  const handleSave = useCallback(() => {
    const changes: UpdateTokenInput = {};
    if (label !== token.label) changes.label = label;
    if (width !== token.width) changes.width = width;
    if (height !== token.height) changes.height = height;
    if (visible !== token.visible) changes.visible = visible;
    if (Object.keys(changes).length === 0) return;
    onUpdateToken?.(token.id, changes);
  }, [token, label, width, height, visible, onUpdateToken]);

  const handleDeleteClick = useCallback(() => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
      confirmTimerRef.current = setTimeout(() => { setConfirmDelete(false); confirmTimerRef.current = null; }, 3000);
    } else {
      if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
      setConfirmDelete(false); onDeleteToken?.(token.id); onClose?.();
    }
  }, [token, confirmDelete, onDeleteToken, onClose]);

  const hasChanges = label !== token.label || width !== token.width || height !== token.height || visible !== token.visible;
  const persistedNpcStatus = isNpc ? getNpcStatus((token.conditions as string[]) ?? []) : null;
  const hpPct = hpMax > 0 ? Math.max(0, Math.min(1, hpCurrent / hpMax)) : 0;
  const hpBarColor = hpGradientColor(hpPct);
  const tokenConditions = (token.conditions as string[]) ?? [];
  const activeConditionIds = getActiveConditions(tokenConditions);
  const activeCount = activeConditionIds.length;

  return (
    <div className="hud-tab-content">
      {/* Name */}
      <div>
        <label className="hud-section-head">Name</label>
        <input type="text" value={label} onChange={(e) => setLabel(e.target.value)} className="w-full rounded border border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-1 text-xs outline-none focus:ring-1 focus:ring-[var(--color-primary)]" placeholder="Token name" />
      </div>

      {/* Size */}
      <div>
        <label className="hud-section-head">Size</label>
        <div className="mb-1.5 flex flex-wrap gap-1">
          {CREATURE_SIZE_PRESETS.map((p) => {
            const isActive = sizePreset === p.value && width === p.width && height === p.height;
            return <button key={p.value} onClick={() => handleQuickSize(p.value)} disabled={isSaving} className={`rounded border px-1.5 py-0.5 text-[10px] font-medium transition ${isActive ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/20 text-[var(--color-primary)]' : 'border-[var(--color-border)] text-[var(--color-text-muted)] hover:bg-[var(--color-surface-alt)] hover:text-[var(--color-text)]'}`} title={`${p.label} — ${p.width}×${p.height}`}>{p.label}</button>;
          })}
        </div>
      </div>

      {/* Visibility */}
      <div className="flex items-center justify-between">
        <label className="text-[10px] font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">Visible to players</label>
        <button onClick={handleToggleVisibility} disabled={isSaving} className={`relative h-5 w-9 rounded-full transition ${visible ? 'bg-[var(--color-primary)]' : 'bg-[var(--color-border)]'}`} title={visible ? 'Click to hide' : 'Click to show'}>
          <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${visible ? 'left-[18px]' : 'left-0.5'}`} />
        </button>
      </div>

      {/* NPC Disposition */}
      {isNpc && (
        <div>
          <label className="hud-section-head">Disposition</label>
          <div className="flex gap-1.5">
            {(['friendly', 'neutral', 'enemy'] as NpcStatus[]).map((status) => {
              const isActive = (persistedNpcStatus ?? npcStatus) === status;
              const color = NPC_STATUS_COLORS[status];
              return <button key={status} onClick={() => handleNpcStatusChange(status)} disabled={isSaving} className="flex-1 rounded border px-1.5 py-1 text-[10px] font-semibold transition" style={{ borderColor: isActive ? color : 'var(--color-border)', background: isActive ? `${color}22` : 'transparent', color: isActive ? color : 'var(--color-text-muted)' }} title={`Mark as ${status}`}>{status.charAt(0).toUpperCase() + status.slice(1)}</button>;
            })}
          </div>
        </div>
      )}

      {/* Conditions */}
      <div>
        <button onClick={() => setConditionsExpanded((v) => !v)} className="flex w-full items-center justify-between rounded px-1 py-0.5 hover:bg-[var(--color-surface-alt)] transition">
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">Conditions</span>
            {activeCount > 0 && <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[9px] font-bold" style={{ background: '#ef444440', color: '#f87171' }}>{activeCount}</span>}
          </div>
          <span className="text-[10px] transition-transform duration-150" style={{ color: 'var(--color-text-muted)', display: 'inline-block', transform: conditionsExpanded ? 'rotate(180deg)' : 'rotate(0deg)' }}>▾</span>
        </button>
        {!conditionsExpanded && activeCount > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-1">
            {DND_CONDITIONS.filter((c) => hasCondition(tokenConditions, c.id)).map((cond) => (
              <span key={cond.id} className="flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold" style={{ background: `${cond.color}22`, border: `1px solid ${cond.color}55`, color: cond.color }}><span>{cond.icon}</span><span>{cond.label}</span></span>
            ))}
          </div>
        )}
        {conditionsExpanded && (
          <div className="mt-2 space-y-1.5">
            {activeCount > 0 && <button onClick={handleClearAllConditions} disabled={isSaving} className="mb-1 w-full rounded border border-[var(--color-border)] px-2 py-1 text-[10px] font-medium text-[var(--color-text-muted)] transition hover:border-red-700/50 hover:bg-red-900/10 hover:text-red-400">✕ Clear all conditions</button>}
            {[3, 2, 1].map((severity) => {
              const group = DND_CONDITIONS.filter((c) => c.severity === severity);
              const groupLabel = severity === 3 ? 'Severe' : severity === 2 ? 'Moderate' : 'Minor';
              return (
                <div key={severity}>
                  <p className="mb-1 text-[9px] font-bold uppercase tracking-widest" style={{ color: 'var(--color-text-muted)', opacity: 0.6 }}>{groupLabel}</p>
                  <div className="grid grid-cols-2 gap-1">
                    {group.map((cond) => {
                      const active = hasCondition(tokenConditions, cond.id);
                      return <button key={cond.id} onClick={() => handleToggleCondition(cond.id)} disabled={isSaving} title={cond.description} className="flex items-center gap-1.5 rounded px-2 py-1.5 text-left text-[10px] font-medium transition" style={{ background: active ? `${cond.color}22` : 'transparent', border: active ? `1px solid ${cond.color}88` : '1px solid var(--color-border)', color: active ? cond.color : 'var(--color-text-muted)' }}><span className="text-sm leading-none">{cond.icon}</span><span className="leading-tight">{cond.label}</span></button>;
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Auras */}
      <div>
        <button onClick={() => setAurasExpanded((v) => !v)} className="flex w-full items-center justify-between rounded px-1 py-0.5 hover:bg-[var(--color-surface-alt)] transition">
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">Auras</span>
            {(token.auras?.length ?? 0) > 0 && <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[9px] font-bold" style={{ background: '#3b82f640', color: '#3b82f6' }}>{token.auras!.length}</span>}
          </div>
          <span className="text-[10px] transition-transform duration-150" style={{ color: 'var(--color-text-muted)', display: 'inline-block', transform: aurasExpanded ? 'rotate(180deg)' : 'rotate(0deg)' }}>▾</span>
        </button>
        {aurasExpanded && <div className="mt-2"><TokenAuraEditor auras={token.auras ?? []} onChange={handleAurasChange} disabled={isSaving} /></div>}
      </div>

      {/* HP (NPC only) */}
      {isPlayer ? (
        <div className="rounded-md px-3 py-2 text-[11px] italic" style={{ background: 'rgba(124,92,191,0.08)', border: '1px solid rgba(124,92,191,0.2)', color: 'var(--color-text-muted)', fontFamily: 'var(--font-body)' }}>
          Player HP is managed from their character HUD.
        </div>
      ) : (
        <div>
          <label className="hud-section-head">Hit Points</label>
          <div className="mb-2 h-2 w-full overflow-hidden rounded-full" style={{ background: 'var(--color-border)' }}>
            <div className="h-full rounded-full transition-all duration-150" style={{ width: `${hpPct * 100}%`, background: hpBarColor }} />
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1"><label className="text-[10px] text-[var(--color-text-muted)]">Current</label><input type="number" min={0} max={hpMax} value={hpCurrent} onChange={(e) => handleHpCurrentChange(e.target.value)} className="w-14 rounded border border-[var(--color-border)] bg-[var(--color-bg)] px-1.5 py-0.5 text-center text-xs outline-none focus:ring-1 focus:ring-[var(--color-primary)]" /></div>
            <span className="text-[10px] text-[var(--color-text-muted)]">/</span>
            <div className="flex items-center gap-1"><label className="text-[10px] text-[var(--color-text-muted)]">Max</label><input type="number" min={0} max={999} value={hpMax} onChange={(e) => handleHpMaxChange(e.target.value)} className="w-14 rounded border border-[var(--color-border)] bg-[var(--color-bg)] px-1.5 py-0.5 text-center text-xs outline-none focus:ring-1 focus:ring-[var(--color-primary)]" /></div>
            <span className="text-[10px] text-[var(--color-text-muted)]">HP</span>
          </div>
        </div>
      )}

      {/* Save / Delete */}
      {hasChanges && <button onClick={handleSave} disabled={isSaving || !label.trim()} className="w-full rounded bg-[var(--color-primary)] px-3 py-1.5 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-50">{isSaving ? 'Saving…' : '💾 Save Changes'}</button>}
      <div className="border-t border-[var(--color-border)] pt-2">
        <button onClick={handleDeleteClick} disabled={isSaving} className={`w-full rounded border px-3 py-1.5 text-xs font-semibold transition ${confirmDelete ? 'border-red-500 bg-red-900/30 text-red-300 hover:bg-red-900/50' : 'border-red-700/50 text-red-400 hover:bg-red-900/20'} disabled:cursor-not-allowed disabled:opacity-50`} title={confirmDelete ? 'Click again to confirm deletion' : 'Delete this token from the map'}>{confirmDelete ? '⚠ Confirm Delete' : '🗑 Delete Token'}</button>
        {confirmDelete && <p className="mt-0.5 text-center text-[9px] text-red-400/70">Click again to permanently remove</p>}
      </div>
    </div>
  );
}

// ── Bestiary Tab ──────────────────────────────────────────────────────────────

function BestiaryTab({ campaignId, bestiaryId }: { campaignId: string; bestiaryId: string }) {
  const { data, isLoading, error } = useContentDetail(campaignId, 'monster', bestiaryId);

  if (isLoading) {
    return (
      <div className="hud-tab-content">
        <p className="hud-empty" style={{ color: 'var(--color-text-muted)' }}>Loading stat block…</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="hud-tab-content">
        <p className="hud-empty">Could not load bestiary entry</p>
      </div>
    );
  }

  const monster = data.content;
  if (!monster) {
    return (
      <div className="hud-tab-content">
        <p className="hud-empty">Bestiary entry not found</p>
      </div>
    );
  }

  return (
    <div className="hud-tab-content hud-tab-content--bestiary">
      <div className="hud-bestiary-block">
        <StatBlockClassic data={monster.resolvedData} name={monster.name} />
      </div>
    </div>
  );
}

// ── NPC Player View (limited info) ────────────────────────────────────────────

function NpcPlayerView({ token, tokenHp, onClose }: { token: CanvasToken; tokenHp?: TokenHpEntry; onClose?: () => void }) {
  const hp = tokenHp ?? token.hp;
  const hasHp = hp && hp.max > 0;
  const pct = hasHp ? Math.max(0, Math.min(1, hp.current / hp.max)) : 0;
  const barColor = hasHp ? hpGradientColor(pct) : '#888';
  const activeConditions = getActiveConditionObjects((token.conditions as string[]) ?? []);

  return (
    <div className="absolute right-3 top-3 z-20 w-[260px]">
      <div className="gameplay-hud">
        <div className="gameplay-hud-header">
          <span className="gameplay-hud-title">Creature</span>
          <div className="flex items-center gap-1.5 ml-auto">
            {onClose && <button type="button" onClick={onClose} className="hud-close-btn" aria-label="Close"><IconX size={9} /></button>}
          </div>
        </div>
        <div className="gameplay-hud-accent" />
        <div className="px-3 pt-2.5 pb-1">
          <IdentityStrip token={token} />
        </div>
        <div className="hud-body">
          <div className="hud-tab-content">
            {hasHp ? (
              <>
                <div className="hud-hp-track">
                  <div className="hud-hp-fill" style={{ width: `${pct * 100}%`, background: barColor, borderRadius: '99px', boxShadow: `0 0 8px ${barColor}60` }} />
                </div>
                <p className="text-center text-xs font-medium" style={{ color: barColor }}>{healthLabel(pct)}</p>
              </>
            ) : (
              <p className="hud-empty">No HP data</p>
            )}
            {activeConditions.length > 0 && (
              <div className="rounded-md p-2 space-y-1.5" style={{ background: 'rgba(239,68,68,0.06)', border: '1px solid rgba(239,68,68,0.18)' }}>
                <p className="text-[9px] font-bold uppercase tracking-widest" style={{ color: 'rgba(248,113,113,0.7)' }}>Conditions</p>
                <div className="flex flex-wrap gap-1">
                  {activeConditions.map((cond) => (
                    <div key={cond.id} title={cond.description} className="flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold cursor-help" style={{ background: `${cond.color}18`, border: `1px solid ${cond.color}44`, color: cond.color }}>
                      <span className="text-sm leading-none">{cond.icon}</span><span>{cond.label}</span>
                    </div>
                  ))}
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
  onImportSpells, onImportItems, onImportAttacks, onImportFeatures, onImportResources,
}: TokenHudProps) {
  const [collapsed, setCollapsed] = useState(!isDm);
  const [activeTab, setActiveTab] = useState<HudTab>('vitals');
  const [importModal, setImportModal] = useState<ImportTarget | null>(null);
  const hasAnyImport = !!(onImportSpells || onImportItems || onImportAttacks || onImportFeatures || onImportResources);

  const isNpcToken = !!token && !character && token.tokenType !== 'character';
  const isCharacterMode = !!character;

  // Player viewing NPC token → show limited NPC view
  if (!isDm && !character && token && !isOwnToken) {
    return <NpcPlayerView token={token} tokenHp={tokenHp} onClose={onClose} />;
  }

  // No data at all
  if (!isDm && !character && !isLoading) return null;
  if (isDm && !character && !token && !isLoading) return null;

  if (isLoading) {
    return (
      <div className="pointer-events-none absolute right-3 top-3 z-20 w-[300px] animate-pulse">
        <div className="h-12 rounded-xl" style={{ border: '1px solid rgba(30,40,64,0.8)', background: 'rgba(14,19,32,0.9)' }} />
      </div>
    );
  }

  if (!character && !token) return null;

  // Tab configuration
  const combatFeatures = features.filter((f) => f.actionType !== null);
  const hasSpells = spells.some((s) => s.prepared || s.known || s.alwaysPrepared) || spellSlots.some((s) => s.total > 0);
  const hasInventory = items.length > 0 || currencies !== undefined || !!onAddItem;
  const hasTokenTab = isDm && !!token;
  const hasBestiaryTab = !!token?.bestiaryId && !!campaignId;

  // For NPC-only mode (DM viewing NPC with no character data),
  // default to token tab and only show token tab
  const npcOnlyMode = isDm && !character && !!token;

  const tabs: TabConfig[] = npcOnlyMode ? [
    { id: 'bestiary', label: 'Bestiary', show: hasBestiaryTab },
    { id: 'token', label: 'Token', show: true },
  ] : [
    { id: 'vitals', label: 'Vitals', show: isCharacterMode },
    { id: 'combat', label: 'Combat', show: isCharacterMode },
    { id: 'spells', label: 'Spells', show: isCharacterMode && hasSpells },
    { id: 'skills', label: 'Skills', show: isCharacterMode && !!abilityScores },
    { id: 'inventory', label: 'Bag', show: isCharacterMode && hasInventory },
    { id: 'bestiary', label: 'Bestiary', show: hasBestiaryTab },
    { id: 'token', label: 'Token', show: hasTokenTab },
  ];

  // Default NPC-only: prefer bestiary tab if available, else token tab
  const effectiveTab = npcOnlyMode && activeTab === 'vitals'
    ? (hasBestiaryTab ? 'bestiary' : 'token')
    : activeTab;
  // If current tab is hidden, fall back to first visible
  const resolvedTab = tabs.find((t) => t.id === effectiveTab && t.show) ? effectiveTab : (tabs.find((t) => t.show)?.id ?? 'vitals');

  const spellcastingAbility = SPELLCASTING_ABILITY_BY_CLASS[classes?.[0]?.className ?? ''] ?? undefined;

  return (
    <div className="absolute right-3 top-3 z-20 w-[300px] max-w-[calc(100vw-1.5rem)]">
      {collapsed ? (
        <MicroBar character={character} classes={classes} token={token} tokenHp={tokenHp} isDm={isDm} onExpand={() => setCollapsed(false)} />
      ) : (
        <div className="gameplay-hud">
          {/* Header */}
          <div className="gameplay-hud-header">
            <button type="button" onClick={() => setCollapsed(true)} className="flex flex-1 items-center gap-2 text-left" aria-label="Collapse HUD">
              <span className={`gameplay-hud-title ${isDm ? 'gameplay-hud-title--dm' : ''}`}>
                {npcOnlyMode ? 'NPC' : isDm ? 'Inspecting' : 'Character'}
              </span>
              <IconChevronUp size={9} />
            </button>
            <div className="flex items-center gap-1.5">
              {(isMutating || isSaving) && <span className="hud-spinner" title="Saving…" />}
              {onClose && (
                <button type="button" onClick={(e) => { e.stopPropagation(); onClose(); }} className="hud-close-btn" aria-label="Close HUD">
                  <IconX size={9} />
                </button>
              )}
            </div>
          </div>
          <div className="gameplay-hud-accent" />

          {/* Identity */}
          <div className="px-3 pt-2.5 pb-1">
            <IdentityStrip character={character} classes={classes} token={token} isDm={isDm} isNpc={isNpcToken} />
          </div>

          {/* NPC HP block (for DM NPC mode, show HP inline before tabs) */}
          {npcOnlyMode && token && (
            <div className="px-3 pb-1">
              {(() => {
                const hp = tokenHp ?? token.hp;
                const hasHp = hp && hp.max > 0;
                if (!hasHp) return null;
                const pct = hpPercent(hp.current, hp.max);
                return (
                  <div className="hud-hp-card">
                    <div className="hud-hp-main">
                      <div className="hud-hp-nums">
                        <span className="hud-hp-big">{hp.current}</span>
                        <span className="hud-hp-sep">/ {hp.max}</span>
                      </div>
                      <span className="hud-hp-unit">HP</span>
                    </div>
                    <div className="hud-hp-track">
                      <div className="hud-hp-fill" style={{ width: `${pct}%`, background: hpColor(pct) }} />
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* Tab bar */}
          <TabBar tabs={tabs} active={resolvedTab} onChange={setActiveTab} />

          {/* Tab content */}
          <div className="hud-body">
            {resolvedTab === 'vitals' && character && (
              <VitalsTab character={character} onRollDice={onRollDice} onRollInitiative={onRollInitiative} onHpChange={onHpChange} onShortRest={onShortRest} onLongRest={onLongRest} isMutating={isMutating} visionRange={visionRange} onVisionChange={onVisionChange} />
            )}
            {resolvedTab === 'combat' && character && (
              <CombatTab attacks={attacks} abilityScores={abilityScores} proficiencyBonus={character.proficiencyBonus ?? 2} spellSlots={spellSlots} resources={resources} spells={spells} srdSpellMap={srdSpellMap} features={features} classes={classes} onRollDice={onRollDice} onSpellSlotChange={onSpellSlotChange} onResourceChange={onResourceChange} onCastSpell={onCastSpell} onFeatureUse={onFeatureUse} isMutating={isMutating} heroicInspiration={character.heroicInspiration} onHeroicInspirationToggle={onHeroicInspirationToggle} onOpenImport={hasAnyImport ? setImportModal : undefined} />
            )}
            {resolvedTab === 'spells' && character && (
              <SpellsTab spells={spells} srdSpellMap={srdSpellMap} spellSlots={spellSlots} onCastSpell={onCastSpell} onSpellSlotChange={onSpellSlotChange} onRollDice={onRollDice} abilityScores={abilityScores} spellcastingAbility={spellcastingAbility} proficiencyBonus={character.proficiencyBonus ?? 2} isMutating={isMutating} onOpenImport={hasAnyImport ? setImportModal : undefined} />
            )}
            {resolvedTab === 'skills' && character && abilityScores && (
              <SkillsTab abilityScores={abilityScores} skills={skills} proficiencyBonus={character.proficiencyBonus ?? 2} onRollDice={onRollDice} />
            )}
            {resolvedTab === 'inventory' && character && (
              <InventoryTab items={items} currencies={currencies} onCurrencyChange={onCurrencyChange} onAddItem={onAddItem} onUpdateItem={onUpdateItem} onDeleteItem={onDeleteItem} isMutating={isMutating} srdItemMap={srdItemMap} onOpenImport={hasAnyImport ? setImportModal : undefined} />
            )}
            {resolvedTab === 'bestiary' && token?.bestiaryId && campaignId && (
              <BestiaryTab campaignId={campaignId} bestiaryId={token.bestiaryId} />
            )}
            {resolvedTab === 'token' && token && (
              <TokenTab token={token} onUpdateToken={onUpdateToken} onDeleteToken={onDeleteToken} onUpdateTokenHp={onUpdateTokenHp} tokenHp={tokenHp} isSaving={isSaving} onClose={onClose} />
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
