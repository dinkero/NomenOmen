// ---------------------------------------------------------------------------
// useCharacters — TanStack Query hooks for characters — Milestone 1
// ---------------------------------------------------------------------------

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as characterService from '../services/character.service';
import type { CreateCharacterInput, UpdateCharacterInput } from '../types';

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
    mutationFn: (input: CreateCharacterInput) =>
      characterService.createCharacter(input),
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
