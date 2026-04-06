// ---------------------------------------------------------------------------
// Map / VTT HTTP service — Milestones 3-4
// ---------------------------------------------------------------------------

import { apiFetch } from './api';
import { useAuthStore } from '../stores/authStore';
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
} from '@nomenomen/shared';

// ── Maps ──────────────────────────────────────────────────────────────────

export async function listMaps(campaignId: string): Promise<GameMap[]> {
  const data = await apiFetch<MapListResponse>(`/campaigns/${campaignId}/maps`);
  return data.maps;
}

export async function getMap(campaignId: string, mapId: string): Promise<MapDetailResponse> {
  return apiFetch<MapDetailResponse>(`/campaigns/${campaignId}/maps/${mapId}`);
}

export async function createMap(campaignId: string, input: CreateMapInput): Promise<GameMap> {
  const data = await apiFetch<MapResponse>(`/campaigns/${campaignId}/maps`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return data.map;
}

export async function updateMap(
  _campaignId: string,
  mapId: string,
  input: UpdateMapInput,
): Promise<GameMap> {
  const data = await apiFetch<MapResponse>(`/maps/${mapId}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
  return data.map;
}

export async function deleteMap(_campaignId: string, mapId: string): Promise<void> {
  await apiFetch<void>(`/maps/${mapId}`, {
    method: 'DELETE',
  });
}

// ── Tokens ────────────────────────────────────────────────────────────────

export async function listTokens(campaignId: string, mapId: string): Promise<TokenListResponse> {
  return apiFetch<TokenListResponse>(`/campaigns/${campaignId}/maps/${mapId}/tokens`);
}

export async function createToken(
  campaignId: string,
  mapId: string,
  input: CreateTokenInput,
): Promise<TokenResponse> {
  return apiFetch<TokenResponse>(`/campaigns/${campaignId}/maps/${mapId}/tokens`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function updateToken(
  campaignId: string,
  mapId: string,
  tokenId: string,
  input: UpdateTokenInput,
): Promise<TokenResponse> {
  return apiFetch<TokenResponse>(`/campaigns/${campaignId}/maps/${mapId}/tokens/${tokenId}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export async function deleteToken(
  campaignId: string,
  mapId: string,
  tokenId: string,
): Promise<void> {
  await apiFetch<void>(`/campaigns/${campaignId}/maps/${mapId}/tokens/${tokenId}`, {
    method: 'DELETE',
  });
}

export async function moveToken(
  campaignId: string,
  mapId: string,
  tokenId: string,
  x: number,
  y: number,
): Promise<TokenResponse> {
  return apiFetch<TokenResponse>(`/campaigns/${campaignId}/maps/${mapId}/tokens/${tokenId}/move`, {
    method: 'POST',
    body: JSON.stringify({ x, y }),
  });
}

// ── Map image upload (multipart) ──────────────────────────────────────────

export interface GridDetectionInfo {
  /** Which detection tier produced this result. */
  source: 'filename' | 'detection' | 'fallback';
  /** Autocorrelation confidence level (always 'high' for filename/fallback sources). */
  confidence: 'high' | 'medium' | 'low';
  cellPx: number;
  offsetX: number;
  offsetY: number;
  /** Number of grid columns. */
  cellCountX: number;
  /** Number of grid rows. */
  cellCountY: number;
}

export interface UploadMapImageResponse extends MapResponse {
  /** Always present after upload — encodes the three-tier detection result. */
  gridDetection?: GridDetectionInfo;
}

/**
 * Upload a map background image via multipart/form-data.
 * Returns the updated map with the new imageUrl (a relative /uploads/… path),
 * plus an optional gridDetection field when auto-detection succeeded.
 */
export async function uploadMapImage(mapId: string, file: File): Promise<UploadMapImageResponse> {
  const formData = new FormData();
  formData.append('file', file);

  const token = useAuthStore.getState().accessToken;

  const res = await fetch(`/api/v1/maps/${mapId}/image`, {
    method: 'POST',
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: formData,
    // Do NOT set Content-Type — the browser sets the multipart boundary automatically
  });

  if (res.status === 401 && useAuthStore.getState().refreshToken) {
    // Attempt token refresh — simplified; for full retry logic see apiFetch
    const refreshRes = await fetch('/api/v1/auth/refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: useAuthStore.getState().refreshToken }),
    });
    if (refreshRes.ok) {
      const data = (await refreshRes.json()) as { accessToken: string; refreshToken: string };
      useAuthStore.getState().setAccessToken(data.accessToken);
      useAuthStore.getState().setRefreshToken(data.refreshToken);

      const retryRes = await fetch(`/api/v1/maps/${mapId}/image`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${data.accessToken}` },
        body: formData,
      });
      if (!retryRes.ok) {
        const err = await retryRes.json();
        throw new Error((err as { message?: string }).message ?? 'Upload failed');
      }
      return retryRes.json() as Promise<UploadMapImageResponse>;
    }
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: 'Upload failed' }));
    throw new Error((err as { message?: string }).message ?? 'Upload failed');
  }

  return res.json() as Promise<UploadMapImageResponse>;
}
