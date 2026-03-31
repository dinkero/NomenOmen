// ---------------------------------------------------------------------------
// Character service — API calls for characters — Milestone 1
// ---------------------------------------------------------------------------

import { apiFetch } from './api';
import type {
  CharacterListResponse,
  CharacterDetailResponse,
  CharacterResponse,
  CreateCharacterInput,
  UpdateCharacterInput,
} from '../types';

export function listCharacters(): Promise<CharacterListResponse> {
  return apiFetch<CharacterListResponse>('/characters');
}

export function getCharacter(id: string): Promise<CharacterDetailResponse> {
  return apiFetch<CharacterDetailResponse>(`/characters/${id}`);
}

export function createCharacter(
  input: CreateCharacterInput,
): Promise<CharacterDetailResponse> {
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
