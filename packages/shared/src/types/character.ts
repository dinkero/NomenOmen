// ---------------------------------------------------------------------------
// Character domain types — Milestone 1
// ---------------------------------------------------------------------------

import type { AbilityName } from '../constants/ability-scores.js';

/** How the character was created. */
export type CharacterSource = 'manual' | 'pdf_import';

/** Movement speeds keyed by locomotion type. */
export interface SpeedMap {
  walk: number;
  fly?: number;
  swim?: number;
  climb?: number;
  burrow?: number;
}

// ── Domain entities ────────────────────────────────────────────────────────

export interface Character {
  id: string;
  userId: string;
  name: string;
  race: string | null;
  subrace: string | null;
  background: string | null;
  alignment: string | null;
  level: number;
  experiencePoints: number;
  hitPointsMax: number;
  hitPointsCurrent: number;
  hitPointsTemp: number;
  armorClass: number;
  speed: SpeedMap;
  initiativeBonus: number;
  proficiencyBonus: number;
  inspiration: boolean;
  /** Death saving throw successes (0-3) */
  deathSaveSuccesses: number;
  /** Death saving throw failures (0-3) */
  deathSaveFailures: number;
  /** Heroic Inspiration (D&D 5.5e 2024 — max 1 at a time) */
  heroicInspiration: boolean;
  /** Damage types this character is resistant to (half damage). */
  resistances: string[];
  /** Damage types this character is vulnerable to (double damage). */
  vulnerabilities: string[];
  /** Damage types and conditions this character is immune to. */
  immunities: string[];
  portraitUrl: string | null;
  notes: string | null;
  source: CharacterSource;
  createdAt: string; // ISO-8601
  updatedAt: string; // ISO-8601
}

export interface CharacterAbilityScores {
  characterId: string;
  strength: number;
  dexterity: number;
  constitution: number;
  intelligence: number;
  wisdom: number;
  charisma: number;
  strengthSaveProficient: boolean;
  dexteritySaveProficient: boolean;
  constitutionSaveProficient: boolean;
  intelligenceSaveProficient: boolean;
  wisdomSaveProficient: boolean;
  charismaSaveProficient: boolean;
}

export interface CharacterClass {
  id: string;
  characterId: string;
  className: string;
  subclassName: string | null;
  level: number;
  isPrimary: boolean;
}

// ── Helper: raw ability score map (used by schemas & creation) ─────────────

/** A plain object mapping each ability name to its score value. */
export type AbilityScoreMap = Record<AbilityName, number>;

/** A plain object mapping each ability name to its save proficiency flag. */
export type SaveProficiencyMap = Record<`${AbilityName}SaveProficient`, boolean>;

// ── CRUD DTOs ──────────────────────────────────────────────────────────────

export interface CreateCharacterInput {
  name: string;
  race?: string;
  subrace?: string;
  background?: string;
  alignment?: string;
  /** Primary class name. */
  className?: string;
  subclassName?: string;
  abilityScores?: AbilityScoreMap;
}

export interface UpdateCharacterInput {
  name?: string;
  race?: string;
  subrace?: string;
  background?: string;
  alignment?: string;
  level?: number;
  experiencePoints?: number;
  hitPointsMax?: number;
  hitPointsCurrent?: number;
  hitPointsTemp?: number;
  armorClass?: number;
  speed?: SpeedMap;
  initiativeBonus?: number;
  proficiencyBonus?: number;
  inspiration?: boolean;
  deathSaveSuccesses?: number;
  deathSaveFailures?: number;
  heroicInspiration?: boolean;
  resistances?: string[];
  vulnerabilities?: string[];
  immunities?: string[];
  notes?: string;
  /** Portrait as a data URL (base64) or external URL. Null clears it. */
  portraitUrl?: string | null;
  abilityScores?: Partial<AbilityScoreMap>;
  saveProficiencies?: Partial<SaveProficiencyMap>;
}

// ── API responses ──────────────────────────────────────────────────────────

export interface CharacterDetailResponse {
  character: Character;
  abilityScores: CharacterAbilityScores;
  classes: CharacterClass[];
}

export interface CharacterResponse {
  character: Character;
}

export interface CharacterListResponse {
  characters: Character[];
}
