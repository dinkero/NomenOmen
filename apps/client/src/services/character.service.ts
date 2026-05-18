// ---------------------------------------------------------------------------
// Character service — API calls for characters — Milestone 1 + 2
// ---------------------------------------------------------------------------

import { apiFetch } from './api';
import type {
  CharacterListResponse,
  CharacterDetailResponse,
  CharacterFullDetailResponse,
  CharacterResponse,
  CreateCharacterInput,
  UpdateCharacterInput,
  // Depth (Milestone 2)
  CharacterSkill,
  CharacterSpell,
  CharacterSpellSlot,
  CharacterResource,
  CharacterCurrencies,
  CharacterFeature,
  CharacterItem,
  CharacterAttack,
  CharacterProficiency,
  UpsertSkillsInput,
  AddSpellInput,
  UpdateSpellInput,
  UpdateSpellSlotInput,
  CreateResourceInput,
  UpdateResourceInput,
  UpdateCurrenciesInput,
  CreateFeatureInput,
  UpdateFeatureInput,
  AddItemInput,
  UpdateItemInput,
  CreateAttackInput,
  UpdateAttackInput,
  AddProficiencyInput,
} from '../types';

// ── Milestone 1 ────────────────────────────────────────────────────────────

export function listCharacters(): Promise<CharacterListResponse> {
  return apiFetch<CharacterListResponse>('/characters');
}

export function getCharacter(id: string): Promise<CharacterDetailResponse> {
  return apiFetch<CharacterDetailResponse>(`/characters/${id}`);
}

export function createCharacter(input: CreateCharacterInput): Promise<CharacterDetailResponse> {
  return apiFetch<CharacterDetailResponse>('/characters', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateCharacter(
  id: string,
  input: UpdateCharacterInput,
): Promise<CharacterResponse> {
  return apiFetch<CharacterResponse>(`/characters/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function deleteCharacter(id: string): Promise<void> {
  return apiFetch<void>(`/characters/${id}`, { method: 'DELETE' });
}

// ── Milestone 2: PDF Import ────────────────────────────────────────────────

export interface PdfImportJobResponse {
  jobId: string;
  status: 'pending' | 'processing' | 'done' | 'failed';
  message?: string;
}

export interface PdfImportPreview {
  name: string | null;
  race: string | null;
  background: string | null;
  alignment: string | null;
  className: string | null;
  level: number | null;
  hitPointsMax: number | null;
  armorClass: number | null;
  speed: number | null;
  speedMap?: { walk?: number; swim?: number; fly?: number; climb?: number };
  abilityScores: {
    strength: number | null;
    dexterity: number | null;
    constitution: number | null;
    intelligence: number | null;
    wisdom: number | null;
    charisma: number | null;
  };
  saveProficiencies?: {
    strength: boolean;
    dexterity: boolean;
    constitution: boolean;
    intelligence: boolean;
    wisdom: boolean;
    charisma: boolean;
  };
  /** Extracted skill proficiencies */
  skillProficiencies?: Array<{ skillName: string; proficient: boolean; expertise: boolean }>;
  /** Extracted spells */
  spells?: Array<{
    name: string;
    level: number;
    prepared?: boolean;
    alwaysPrepared?: boolean;
    school?: string;
    concentration?: boolean;
    ritual?: boolean;
  }>;
  /** Spell slots per level */
  spellSlots?: Array<{ level: number; total: number; used: number }>;
  /** Spellcasting ability */
  spellcastingAbility?: string;
  /** Extracted equipment items */
  items?: Array<{
    name: string;
    quantity: number;
    type?: string;
    equipped?: boolean;
    attuned?: boolean;
    rarity?: string;
  }>;
  /** Extracted weapon attacks */
  attacks?: Array<{
    name: string;
    attackBonus: string;
    damage: string;
    damageType?: string;
    category?: string;
    ability?: string;
    range?: string;
  }>;
  /** Extracted feature/trait text blocks */
  features?: string[];
  /** Structured feature data */
  parsedFeatures?: Array<{
    name: string;
    description?: string;
    actionType?: string;
    source?: string;
    usesMax?: number;
    recharge?: string;
  }>;
  /** Proficiency strings */
  proficiencies?: string[];
  /** Currency amounts */
  currencies?: { cp: number; sp: number; ep: number; gp: number; pp: number };
  /** Extracted resources (Bardic Inspiration, etc.) */
  resources?: Array<{ name: string; max: number; current: number; recharge: string }>;
  /** Extracted defenses */
  defenses?: string[];
  /** Jack of All Trades */
  jackOfAllTrades?: boolean;
  parseConfidence: number;
  warnings: string[];
}

/** Submit a PDF file for parsing. Returns a job ID. */
export async function submitPdfImport(file: File): Promise<PdfImportJobResponse> {
  const { accessToken } = (await import('../stores/authStore')).useAuthStore.getState();
  const formData = new FormData();
  formData.append('file', file);
  const res = await fetch('/api/v1/characters/import-pdf', {
    method: 'POST',
    headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
    body: formData,
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err?.message ?? 'PDF upload failed');
  }
  return res.json() as Promise<PdfImportJobResponse>;
}

/** Poll job status and preview. */
export async function getPdfImportJob(jobId: string): Promise<{
  job: { status: string; preview: PdfImportPreview | null; error: string | null };
}> {
  return apiFetch(`/characters/import-pdf/${jobId}`);
}

/** Confirm import with optional field overrides. Returns the created character. */
export async function confirmPdfImport(
  jobId: string,
  overrides: {
    name?: string;
    race?: string;
    background?: string;
    alignment?: string;
    className?: string;
    level?: number | null;
    hitPointsMax?: number | null;
    armorClass?: number | null;
    abilityScores?: {
      strength?: number | null;
      dexterity?: number | null;
      constitution?: number | null;
      intelligence?: number | null;
      wisdom?: number | null;
      charisma?: number | null;
    };
  },
): Promise<import('../types').CharacterDetailResponse> {
  return apiFetch(`/characters/import-pdf/${jobId}/confirm`, {
    method: 'POST',
    body: JSON.stringify(overrides),
  });
}

// ── Milestone 2: Full character detail ────────────────────────────────────

export function getFullCharacter(id: string): Promise<CharacterFullDetailResponse> {
  return apiFetch<CharacterFullDetailResponse>(`/characters/${id}/full`);
}

// ── Milestone 2: Skills ────────────────────────────────────────────────────

export function upsertSkills(
  id: string,
  input: UpsertSkillsInput,
): Promise<{ skills: CharacterSkill[] }> {
  return apiFetch<{ skills: CharacterSkill[] }>(`/characters/${id}/skills`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

// ── Milestone 2: Spellbook ─────────────────────────────────────────────────

export function getSpellbook(id: string): Promise<{ spells: CharacterSpell[] }> {
  return apiFetch<{ spells: CharacterSpell[] }>(`/characters/${id}/spellbook`);
}

export function addSpell(id: string, input: AddSpellInput): Promise<CharacterSpell> {
  return apiFetch<CharacterSpell>(`/characters/${id}/spellbook`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateSpell(
  id: string,
  spellId: string,
  input: UpdateSpellInput,
): Promise<CharacterSpell> {
  return apiFetch<CharacterSpell>(`/characters/${id}/spellbook/${spellId}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function removeSpell(id: string, spellId: string): Promise<void> {
  return apiFetch<void>(`/characters/${id}/spellbook/${spellId}`, {
    method: 'DELETE',
  });
}

// ── Milestone 2: Cast spell ────────────────────────────────────────────────

export function castSpell(
  id: string,
  spellId: string,
  slotLevel?: number,
): Promise<{ spellSlots: CharacterSpellSlot[] }> {
  return apiFetch<{ spellSlots: CharacterSpellSlot[] }>(`/characters/${id}/cast-spell/${spellId}`, {
    method: 'POST',
    body: JSON.stringify({ slotLevel }),
  });
}

// ── Milestone 2: Spell slots ───────────────────────────────────────────────

export function getSpellSlots(id: string): Promise<{ spellSlots: CharacterSpellSlot[] }> {
  return apiFetch<{ spellSlots: CharacterSpellSlot[] }>(`/characters/${id}/spell-slots`);
}

export function updateSpellSlot(
  id: string,
  input: UpdateSpellSlotInput,
): Promise<CharacterSpellSlot> {
  return apiFetch<CharacterSpellSlot>(`/characters/${id}/spell-slots`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

// ── Milestone 2: Attacks ───────────────────────────────────────────────────

export function getAttacks(id: string): Promise<{ attacks: CharacterAttack[] }> {
  return apiFetch<{ attacks: CharacterAttack[] }>(`/characters/${id}/attacks`);
}

export function createAttack(id: string, input: CreateAttackInput): Promise<CharacterAttack> {
  return apiFetch<CharacterAttack>(`/characters/${id}/attacks`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateAttack(
  id: string,
  attackId: string,
  input: UpdateAttackInput,
): Promise<CharacterAttack> {
  return apiFetch<CharacterAttack>(`/characters/${id}/attacks/${attackId}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function deleteAttack(id: string, attackId: string): Promise<void> {
  return apiFetch<void>(`/characters/${id}/attacks/${attackId}`, {
    method: 'DELETE',
  });
}

// ── Milestone 2: Resources ─────────────────────────────────────────────────

export function getResources(id: string): Promise<{ resources: CharacterResource[] }> {
  return apiFetch<{ resources: CharacterResource[] }>(`/characters/${id}/resources`);
}

export function createResource(id: string, input: CreateResourceInput): Promise<CharacterResource> {
  return apiFetch<CharacterResource>(`/characters/${id}/resources`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateResource(
  id: string,
  resourceId: string,
  input: UpdateResourceInput,
): Promise<CharacterResource> {
  return apiFetch<CharacterResource>(`/characters/${id}/resources/${resourceId}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function deleteResource(id: string, resourceId: string): Promise<void> {
  return apiFetch<void>(`/characters/${id}/resources/${resourceId}`, {
    method: 'DELETE',
  });
}

// ── Milestone 2: Currencies ────────────────────────────────────────────────

export function getCurrencies(id: string): Promise<CharacterCurrencies> {
  return apiFetch<CharacterCurrencies>(`/characters/${id}/currencies`);
}

export function updateCurrencies(
  id: string,
  input: UpdateCurrenciesInput,
): Promise<CharacterCurrencies> {
  return apiFetch<CharacterCurrencies>(`/characters/${id}/currencies`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

// ── Milestone 2: Features ──────────────────────────────────────────────────

export function getFeatures(id: string): Promise<{ features: CharacterFeature[] }> {
  return apiFetch<{ features: CharacterFeature[] }>(`/characters/${id}/features`);
}

export function createFeature(id: string, input: CreateFeatureInput): Promise<CharacterFeature> {
  return apiFetch<CharacterFeature>(`/characters/${id}/features`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateFeature(
  id: string,
  featureId: string,
  input: UpdateFeatureInput,
): Promise<CharacterFeature> {
  return apiFetch<CharacterFeature>(`/characters/${id}/features/${featureId}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function deleteFeature(id: string, featureId: string): Promise<void> {
  return apiFetch<void>(`/characters/${id}/features/${featureId}`, {
    method: 'DELETE',
  });
}

// ── Milestone 2: Items ─────────────────────────────────────────────────────

export function getItems(id: string): Promise<{ items: CharacterItem[] }> {
  return apiFetch<{ items: CharacterItem[] }>(`/characters/${id}/items`);
}

export function addItem(id: string, input: AddItemInput): Promise<CharacterItem> {
  return apiFetch<CharacterItem>(`/characters/${id}/items`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateItem(
  id: string,
  itemId: string,
  input: UpdateItemInput,
): Promise<CharacterItem> {
  return apiFetch<CharacterItem>(`/characters/${id}/items/${itemId}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function deleteItem(id: string, itemId: string): Promise<void> {
  return apiFetch<void>(`/characters/${id}/items/${itemId}`, {
    method: 'DELETE',
  });
}

// ── Milestone 2: Proficiencies ─────────────────────────────────────────────

export function getProficiencies(id: string): Promise<{ proficiencies: CharacterProficiency[] }> {
  return apiFetch<{ proficiencies: CharacterProficiency[] }>(`/characters/${id}/proficiencies`);
}

export function addProficiency(
  id: string,
  input: AddProficiencyInput,
): Promise<CharacterProficiency> {
  return apiFetch<CharacterProficiency>(`/characters/${id}/proficiencies`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function deleteProficiency(id: string, proficiencyId: string): Promise<void> {
  return apiFetch<void>(`/characters/${id}/proficiencies/${proficiencyId}`, {
    method: 'DELETE',
  });
}

// ── Milestone 2: Rests ─────────────────────────────────────────────────────

export function shortRest(
  id: string,
  hitDice?: { size: number; roll: number }[],
): Promise<unknown> {
  return apiFetch<unknown>(`/characters/${id}/short-rest`, {
    method: 'POST',
    body: JSON.stringify({ hitDice }),
  });
}

export function longRest(id: string): Promise<unknown> {
  return apiFetch<unknown>(`/characters/${id}/long-rest`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

// ── Milestone 2: Level up ─────────────────────────────────────────────────

export interface LevelUpResult {
  character: unknown;
  newLevel: number;
  hitPointsGained: number;
}

export function levelUp(
  id: string,
  opts: { classId?: string; hpRoll?: number; conScore?: number },
): Promise<LevelUpResult> {
  return apiFetch<LevelUpResult>(`/characters/${id}/level-up`, {
    method: 'POST',
    body: JSON.stringify(opts),
  });
}

// ── Multiclassing ──────────────────────────────────────────────────────────

export interface AddMulticlassResult {
  character: unknown;
  newClass: unknown;
  hitPointsGained: number;
}

export function addMulticlass(
  id: string,
  opts: { className: string; hpRoll?: number; conScore?: number },
): Promise<AddMulticlassResult> {
  return apiFetch<AddMulticlassResult>(`/characters/${id}/multiclass`, {
    method: 'POST',
    body: JSON.stringify(opts),
  });
}
