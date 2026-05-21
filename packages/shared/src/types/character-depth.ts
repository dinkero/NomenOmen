// ---------------------------------------------------------------------------
// Character depth domain types — Milestone 2
// Covers the new DB tables: skills, spells, spell slots, resources,
// currencies, features, items, attacks, and proficiencies.
// ---------------------------------------------------------------------------

import type { RechargeType } from '../constants/rest.js';
import type { CurrencyType } from '../constants/currencies.js';

/** Action type for combat categorization of features. */
export type ActionType = 'action' | 'bonus_action' | 'reaction' | 'passive';

// ── Skills ─────────────────────────────────────────────────────────────────

/** One skill entry per character per skill. */
export interface CharacterSkill {
  characterId: string;
  skillName: string; // matches SkillName constant
  proficient: boolean;
  expertise: boolean;
}

// ── Spells ─────────────────────────────────────────────────────────────────

/** A spell entry in a character's spellbook/known/prepared list. */
export interface CharacterSpell {
  id: string;
  characterId: string;
  spellId: string;
  /** Permanently known (Sorcerer, Bard, Ranger, Warlock, etc.) */
  known: boolean;
  /** In spellbook (Wizard) */
  inSpellbook: boolean;
  /** Currently prepared (Wizard, Cleric, Druid, Paladin) */
  prepared: boolean;
  /** Always prepared (domain/subclass/racial spells) */
  alwaysPrepared: boolean;
  /** e.g. "class", "race", "subclass", "item", "feat" */
  source: string | null;
  /** FK to the character_classes entry responsible for this spell */
  sourceClassId: string | null;
}

// ── Spell slots ────────────────────────────────────────────────────────────

/** Current spell slot state for one level (1-9). */
export interface CharacterSpellSlot {
  characterId: string;
  /** 1-9 */
  slotLevel: number;
  total: number;
  used: number;
}

/** Derived: remaining spell slots for one level. */
export interface SpellSlotStatus {
  slotLevel: number;
  total: number;
  used: number;
  remaining: number;
}

// ── Class resources ────────────────────────────────────────────────────────

/** A tracked class resource (Ki Points, Rage, Bardic Inspiration, etc.). */
export interface CharacterResource {
  id: string;
  characterId: string;
  name: string;
  current: number;
  max: number;
  recharge: RechargeType;
  source: string | null;
}

// ── Currencies ─────────────────────────────────────────────────────────────

/** Character currency wallet (one-to-one with characters). */
export interface CharacterCurrencies {
  characterId: string;
  copper: number;
  silver: number;
  electrum: number;
  gold: number;
  platinum: number;
}

/** Partial update for currencies. */
export type UpdateCurrenciesInput = Partial<Record<CurrencyType, number>>;

// ── Features ───────────────────────────────────────────────────────────────

/** A class feature, racial trait, feat, or background feature. */
export interface CharacterFeature {
  id: string;
  characterId: string;
  name: string;
  description: string | null;
  /** Free-form source label (e.g. "class", "race", "Fighter 5") */
  source: string | null;
  /** null = unlimited uses */
  usesMax: number | null;
  usesRemaining: number | null;
  recharge: RechargeType;
  /** Combat action category — null means uncategorized */
  actionType: ActionType | null;
}

// ── Items / Inventory ──────────────────────────────────────────────────────

/** An item in a character's inventory. */
export interface CharacterItem {
  id: string;
  characterId: string;
  /** null for custom items not in the SRD */
  itemId: string | null;
  /** Resolved SRD item name (null if custom item) */
  srdItemName: string | null;
  /** Overrides SRD item name when set */
  customName: string | null;
  quantity: number;
  equipped: boolean;
  attuned: boolean;
  notes: string | null;
}

// ── Attacks ────────────────────────────────────────────────────────────────

/** Attack entry (weapon or spell attack) configured on the character sheet. */
export interface CharacterAttack {
  id: string;
  characterId: string;
  name: string;
  /** null for natural attacks */
  itemId: string | null;
  /** "melee_weapon" | "ranged_weapon" | "melee_spell" | "ranged_spell" */
  attackType: string;
  /** "str" | "dex" | "con" | "int" | "wis" | "cha" */
  ability: string;
  proficient: boolean;
  magicBonus: number;
  damageDice: string | null;
  damageType: string | null;
  /** "str" | "dex" | "con" | "int" | "wis" | "cha" | "none" */
  damageAbility: string;
  reachRange: string | null;
  properties: Record<string, unknown>;
  notes: string | null;
}

// ── Proficiencies ──────────────────────────────────────────────────────────

/** A single proficiency entry (weapon, armor, tool, language, other). */
export interface CharacterProficiency {
  id: string;
  characterId: string;
  /** "weapon" | "armor" | "tool" | "language" | "other" */
  type: string;
  name: string;
  source: string | null;
}

// ── SRD reference entities ─────────────────────────────────────────────────

/** SRD spell record (read-only reference). */
export interface SrdSpell {
  id: string;
  name: string;
  level: number;
  school: string | null;
  castingTime: string | null;
  castingTimeType: string;
  range: string | null;
  rangeFeet: number | null;
  components: string | null;
  material: string | null;
  materialCost: number | null;
  materialConsumed: boolean;
  duration: string | null;
  durationRounds: number | null;
  concentration: boolean;
  ritual: boolean;
  description: string | null;
  higherLevels: string | null;
  damage: string | null;
  damageScaling: unknown | null;
  damageType: string | null;
  healing: string | null;
  healingScaling: unknown | null;
  saveAbility: string | null;
  saveEffect: string | null;
  attackType: string | null;
  aoeShape: string | null;
  aoeSize: number | null;
  conditionsApplied: string[];
  classes: string[];
  vfxCategory: string | null;
  vfxData: unknown | null;
  isSrd: boolean;
  source: string | null;
}

/** SRD item record (read-only reference). */
export interface SrdItem {
  id: string;
  name: string;
  type: string;
  rarity: string;
  description: string | null;
  weight: number | null;
  cost: string | null;
  requiresAttunement: boolean;
  attunementRequirement: string | null;
  properties: Record<string, unknown>;
  damage: string | null;
  damageType: string | null;
  isSrd: boolean;
  isMagic: boolean;
}

/** A single action/trait entry for a monster. */
export interface MonsterAction {
  name: string;
  desc: string;
  attackBonus?: number;
  damage?: string;
  damageType?: string;
}

/** SRD monster stat block (read-only reference). */
export interface SrdMonster {
  id: string;
  name: string;
  source: string;
  cr: string;
  type: string;
  size: string;
  alignment: string | null;
  ac: number;
  acNotes: string | null;
  hpAverage: number;
  hpFormula: string | null;
  speed: Record<string, number>;
  str: number;
  dex: number;
  con: number;
  int: number;
  wis: number;
  cha: number;
  savingThrows: Record<string, number>;
  skills: Record<string, number>;
  damageResistances: string[];
  damageImmunities: string[];
  conditionImmunities: string[];
  senses: string | null;
  languages: string | null;
  traits: MonsterAction[];
  actions: MonsterAction[];
  bonusActions: MonsterAction[];
  reactions: MonsterAction[];
  legendaryActions: MonsterAction[];
  isSrd: boolean;
  portraitUrl: string | null;
}

export interface SrdMonsterListResponse {
  monsters: SrdMonster[];
  total: number;
}

export interface SrdMonsterResponse {
  monster: SrdMonster;
}

/** SRD class record (read-only reference). */
export interface SrdClass {
  id: string;
  name: string;
  hitDie: number;
  primaryAbility: string | null;
  savingThrowProficiencies: string[];
  armorProficiencies: string[];
  weaponProficiencies: string[];
  toolProficiencies: string[];
  skillChoices: { choose: number; from: string[] } | null;
  spellcastingAbility: string | null;
  isSpellcaster: boolean;
  spellProgression: string;
  description: string | null;
}

// ── Full character detail (Milestone 2) ────────────────────────────────────

/** Extended character detail response including all Milestone 2 data. */
export interface CharacterFullDetailResponse {
  character: import('./character.js').Character;
  abilityScores: import('./character.js').CharacterAbilityScores;
  classes: import('./character.js').CharacterClass[];
  skills: CharacterSkill[];
  spells: CharacterSpell[];
  spellSlots: CharacterSpellSlot[];
  resources: CharacterResource[];
  currencies: CharacterCurrencies;
  features: CharacterFeature[];
  items: CharacterItem[];
  attacks: CharacterAttack[];
  proficiencies: CharacterProficiency[];
  /** The campaign this character is assigned to (if any). */
  campaignId?: string | null;
}

// ── CRUD DTOs ──────────────────────────────────────────────────────────────

export interface UpsertSkillsInput {
  skills: Pick<CharacterSkill, 'skillName' | 'proficient' | 'expertise'>[];
}

export interface AddSpellInput {
  spellId: string;
  known?: boolean;
  inSpellbook?: boolean;
  prepared?: boolean;
  alwaysPrepared?: boolean;
  source?: string;
  sourceClassId?: string;
}

export interface UpdateSpellInput {
  known?: boolean;
  inSpellbook?: boolean;
  prepared?: boolean;
  alwaysPrepared?: boolean;
}

export interface UpdateSpellSlotInput {
  slotLevel: number;
  used: number;
}

export interface CreateResourceInput {
  name: string;
  current?: number;
  max: number;
  recharge: RechargeType;
  source?: string;
}

export interface UpdateResourceInput {
  current?: number;
  max?: number;
  recharge?: RechargeType;
}

export interface CreateFeatureInput {
  name: string;
  description?: string;
  source?: string;
  usesMax?: number;
  recharge?: RechargeType;
  actionType?: ActionType;
}

export interface UpdateFeatureInput {
  usesRemaining?: number;
  usesMax?: number;
  description?: string;
  recharge?: RechargeType;
  source?: string;
  actionType?: ActionType | null;
}

export interface AddItemInput {
  itemId?: string;
  customName?: string;
  quantity?: number;
  equipped?: boolean;
  attuned?: boolean;
  notes?: string;
}

export interface UpdateItemInput {
  customName?: string;
  quantity?: number;
  equipped?: boolean;
  attuned?: boolean;
  notes?: string;
}

export interface CreateAttackInput {
  name: string;
  itemId?: string;
  attackType?: string;
  ability?: string;
  proficient?: boolean;
  magicBonus?: number;
  damageDice?: string;
  damageType?: string;
  damageAbility?: string;
  reachRange?: string;
  properties?: Record<string, unknown>;
  notes?: string;
}

export interface UpdateAttackInput extends Partial<Omit<CreateAttackInput, 'itemId'>> {}

export interface AddProficiencyInput {
  type: string;
  name: string;
  source?: string;
}

// ── SRD list/detail API responses ─────────────────────────────────────────

export interface SrdSpellListResponse {
  spells: SrdSpell[];
  total: number;
}

export interface SrdSpellResponse {
  spell: SrdSpell;
}

export interface SrdItemListResponse {
  items: SrdItem[];
  total: number;
}

export interface SrdItemResponse {
  item: SrdItem;
}

export interface SrdClassListResponse {
  classes: SrdClass[];
}

export interface SrdClassResponse {
  srdClass: SrdClass;
}
