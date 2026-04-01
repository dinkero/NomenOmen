// ---------------------------------------------------------------------------
// Map / VTT HTTP service — Milestones 3-4
// ---------------------------------------------------------------------------

import { apiFetch } from './api';
import type {
  GameMap,
  MapDetailResponse,
  MapListResponse,
  MapResponse,
  TokenResponse,
  TokenListResponse,
  CreateMapInput,
  UpdateMapInput,
  CreateTokenInput,
  UpdateTokenInput,
} from '@baldur/shared';

// ── Maps ──────────────────────────────────────────────────────────────────

export async function listMaps(campaignId: string): Promise<GameMap[]> {
  const data = await apiFetch<MapListResponse>(
    `/campaigns/${campaignId}/maps`,
  );
  return data.maps;
}

export async function getMap(
  campaignId: string,
  mapId: string,
): Promise<MapDetailResponse> {
  return apiFetch<MapDetailResponse>(
    `/campaigns/${campaignId}/maps/${mapId}`,
  );
}

export async function createMap(
  campaignId: string,
  input: CreateMapInput,
): Promise<GameMap> {
  const data = await apiFetch<MapResponse>(
    `/campaigns/${campaignId}/maps`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );
  return data.map;
}

export async function updateMap(
  campaignId: string,
  mapId: string,
  input: UpdateMapInput,
): Promise<GameMap> {
  const data = await apiFetch<MapResponse>(
    `/campaigns/${campaignId}/maps/${mapId}`,
    {
      method: 'PATCH',
      body: JSON.stringify(input),
    },
  );
  return data.map;
}

export async function deleteMap(
  campaignId: string,
  mapId: string,
): Promise<void> {
  await apiFetch<void>(`/campaigns/${campaignId}/maps/${mapId}`, {
    method: 'DELETE',
  });
}

// ── Tokens ────────────────────────────────────────────────────────────────

export async function listTokens(
  campaignId: string,
  mapId: string,
): Promise<TokenListResponse> {
  return apiFetch<TokenListResponse>(
    `/campaigns/${campaignId}/maps/${mapId}/tokens`,
  );
}

export async function createToken(
  campaignId: string,
  mapId: string,
  input: CreateTokenInput,
): Promise<TokenResponse> {
  return apiFetch<TokenResponse>(
    `/campaigns/${campaignId}/maps/${mapId}/tokens`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );
}

export async function updateToken(
  campaignId: string,
  mapId: string,
  tokenId: string,
  input: UpdateTokenInput,
): Promise<TokenResponse> {
  return apiFetch<TokenResponse>(
    `/campaigns/${campaignId}/maps/${mapId}/tokens/${tokenId}`,
    {
      method: 'PATCH',
      body: JSON.stringify(input),
    },
  );
}

export async function deleteToken(
  campaignId: string,
  mapId: string,
  tokenId: string,
): Promise<void> {
  await apiFetch<void>(
    `/campaigns/${campaignId}/maps/${mapId}/tokens/${tokenId}`,
    { method: 'DELETE' },
  );
}

export async function moveToken(
  campaignId: string,
  mapId: string,
  tokenId: string,
  x: number,
  y: number,
): Promise<TokenResponse> {
  return apiFetch<TokenResponse>(
    `/campaigns/${campaignId}/maps/${mapId}/tokens/${tokenId}/move`,
    {
      method: 'POST',
      body: JSON.stringify({ x, y }),
    },
  );
}
