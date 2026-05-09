// ---------------------------------------------------------------------------
// useCharacters — TanStack Query hooks for characters — Milestone 1 + 2
// ---------------------------------------------------------------------------

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as characterService from '../services/character.service';
import type {
  CreateCharacterInput,
  UpdateCharacterInput,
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

// ── Milestone 1 ─────────────────────────────────────────────────────────────

/** Fetch all characters owned by the current user. */
export function useCharacters() {
  return useQuery({
    queryKey: ['characters'],
    queryFn: characterService.listCharacters,
  });
}

/** Fetch a single character by ID (includes ability scores + classes). */
export function useCharacter(id: string) {
  return useQuery({
    queryKey: ['characters', id],
    queryFn: () => characterService.getCharacter(id),
    enabled: !!id,
  });
}

/** Create a new character. */
export function useCreateCharacter() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateCharacterInput) => characterService.createCharacter(input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['characters'] });
    },
  });
}

/** Update an existing character. */
export function useUpdateCharacter() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateCharacterInput }) =>
      characterService.updateCharacter(id, input),
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: ['characters', variables.id] });
      qc.invalidateQueries({ queryKey: ['characters'] });
    },
  });
}

/** Delete a character. */
export function useDeleteCharacter() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => characterService.deleteCharacter(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['characters'] });
    },
  });
}

// ── Milestone 2: Full character ──────────────────────────────────────────────

/** Fetch full character detail including all Milestone 2 data. */
export function useFullCharacter(id: string, options?: { refetchInterval?: number | false }) {
  return useQuery({
    queryKey: ['characters', id, 'full'],
    queryFn: () => characterService.getFullCharacter(id),
    enabled: !!id,
    refetchInterval: options?.refetchInterval,
  });
}

// ── Milestone 2: Skills ──────────────────────────────────────────────────────

export function useUpsertSkills(characterId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpsertSkillsInput) => characterService.upsertSkills(characterId, input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['characters', characterId, 'full'] });
    },
  });
}

// ── Milestone 2: Spellbook ───────────────────────────────────────────────────

export function useAddSpell(characterId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: AddSpellInput) => characterService.addSpell(characterId, input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['characters', characterId, 'full'] });
    },
  });
}

export function useUpdateSpell(characterId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ spellId, input }: { spellId: string; input: UpdateSpellInput }) =>
      characterService.updateSpell(characterId, spellId, input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['characters', characterId, 'full'] });
    },
  });
}

export function useRemoveSpell(characterId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (spellId: string) => characterService.removeSpell(characterId, spellId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['characters', characterId, 'full'] });
    },
  });
}

export function useCastSpell(characterId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ spellId, slotLevel }: { spellId: string; slotLevel?: number }) =>
      characterService.castSpell(characterId, spellId, slotLevel),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['characters', characterId, 'full'] });
    },
  });
}

// ── Milestone 2: Spell slots ─────────────────────────────────────────────────

export function useUpdateSpellSlot(characterId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateSpellSlotInput) =>
      characterService.updateSpellSlot(characterId, input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['characters', characterId, 'full'] });
    },
  });
}

// ── Milestone 2: Attacks ─────────────────────────────────────────────────────

export function useCreateAttack(characterId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateAttackInput) => characterService.createAttack(characterId, input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['characters', characterId, 'full'] });
    },
  });
}

export function useUpdateAttack(characterId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ attackId, input }: { attackId: string; input: UpdateAttackInput }) =>
      characterService.updateAttack(characterId, attackId, input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['characters', characterId, 'full'] });
    },
  });
}

export function useDeleteAttack(characterId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (attackId: string) => characterService.deleteAttack(characterId, attackId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['characters', characterId, 'full'] });
    },
  });
}

// ── Milestone 2: Resources ───────────────────────────────────────────────────

export function useCreateResource(characterId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateResourceInput) => characterService.createResource(characterId, input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['characters', characterId, 'full'] });
    },
  });
}

export function useUpdateResource(characterId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ resourceId, input }: { resourceId: string; input: UpdateResourceInput }) =>
      characterService.updateResource(characterId, resourceId, input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['characters', characterId, 'full'] });
    },
  });
}

export function useDeleteResource(characterId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (resourceId: string) => characterService.deleteResource(characterId, resourceId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['characters', characterId, 'full'] });
    },
  });
}

// ── Milestone 2: Currencies ──────────────────────────────────────────────────

export function useUpdateCurrencies(characterId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateCurrenciesInput) =>
      characterService.updateCurrencies(characterId, input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['characters', characterId, 'full'] });
    },
  });
}

// ── Milestone 2: Features ────────────────────────────────────────────────────

export function useCreateFeature(characterId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateFeatureInput) => characterService.createFeature(characterId, input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['characters', characterId, 'full'] });
    },
  });
}

export function useUpdateFeature(characterId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ featureId, input }: { featureId: string; input: UpdateFeatureInput }) =>
      characterService.updateFeature(characterId, featureId, input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['characters', characterId, 'full'] });
    },
  });
}

export function useDeleteFeature(characterId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (featureId: string) => characterService.deleteFeature(characterId, featureId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['characters', characterId, 'full'] });
    },
  });
}

// ── Milestone 2: Items ───────────────────────────────────────────────────────

export function useAddItem(characterId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: AddItemInput) => characterService.addItem(characterId, input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['characters', characterId, 'full'] });
    },
  });
}

export function useUpdateItem(characterId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ itemId, input }: { itemId: string; input: UpdateItemInput }) =>
      characterService.updateItem(characterId, itemId, input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['characters', characterId, 'full'] });
    },
  });
}

export function useDeleteItem(characterId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (itemId: string) => characterService.deleteItem(characterId, itemId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['characters', characterId, 'full'] });
    },
  });
}

// ── Milestone 2: Proficiencies ───────────────────────────────────────────────

export function useAddProficiency(characterId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: AddProficiencyInput) => characterService.addProficiency(characterId, input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['characters', characterId, 'full'] });
    },
  });
}

export function useDeleteProficiency(characterId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (proficiencyId: string) =>
      characterService.deleteProficiency(characterId, proficiencyId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['characters', characterId, 'full'] });
    },
  });
}

// ── Milestone 2: Rests ──────────────────────────────────────────────────────

export function useShortRest(characterId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (hitDice?: { size: number; roll: number }[]) =>
      characterService.shortRest(characterId, hitDice),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['characters', characterId, 'full'] });
      qc.invalidateQueries({ queryKey: ['characters', characterId] });
    },
  });
}

export function useLongRest(characterId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => characterService.longRest(characterId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['characters', characterId, 'full'] });
      qc.invalidateQueries({ queryKey: ['characters', characterId] });
    },
  });
}

// ── Milestone 2: Level up ─────────────────────────────────────────────────────

export function useLevelUp(characterId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (opts: { classId?: string; hpRoll?: number; conScore?: number }) =>
      characterService.levelUp(characterId, opts),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['characters', characterId, 'full'] });
      qc.invalidateQueries({ queryKey: ['characters', characterId] });
      qc.invalidateQueries({ queryKey: ['characters'] });
    },
  });
}

// ── Multiclassing ─────────────────────────────────────────────────────────────

export function useAddMulticlass(characterId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (opts: { className: string; hpRoll?: number; conScore?: number }) =>
      characterService.addMulticlass(characterId, opts),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['characters', characterId, 'full'] });
      qc.invalidateQueries({ queryKey: ['characters', characterId] });
      qc.invalidateQueries({ queryKey: ['characters'] });
    },
  });
}
