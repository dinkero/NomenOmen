// ---------------------------------------------------------------------------
// useMaps — React Query hooks for map / VTT HTTP endpoints — Milestones 3-4
// ---------------------------------------------------------------------------

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import * as mapService from '../services/map.service';
import type { CreateMapInput, UpdateMapInput, CreateTokenInput, UpdateTokenInput } from '@baldur/shared';

// ── Query key factory ─────────────────────────────────────────────────────

export const mapKeys = {
  all: (campaignId: string) => ['campaigns', campaignId, 'maps'] as const,
  detail: (campaignId: string, mapId: string) =>
    ['campaigns', campaignId, 'maps', mapId] as const,
  tokens: (campaignId: string, mapId: string) =>
    ['campaigns', campaignId, 'maps', mapId, 'tokens'] as const,
};

// ── Queries ───────────────────────────────────────────────────────────────

export function useMaps(campaignId: string) {
  return useQuery({
    queryKey: mapKeys.all(campaignId),
    queryFn: () => mapService.listMaps(campaignId),
    enabled: Boolean(campaignId),
  });
}

export function useMapDetail(campaignId: string, mapId: string) {
  return useQuery({
    queryKey: mapKeys.detail(campaignId, mapId),
    queryFn: () => mapService.getMap(campaignId, mapId),
    enabled: Boolean(campaignId) && Boolean(mapId),
    // Stale time: once loaded, don't refetch on every focus — the socket
    // keeps token positions in sync, so aggressive HTTP refetch would
    // fight against the optimistic/RT state in MapPage.
    staleTime: 60_000,
  });
}

// ── Map mutations ─────────────────────────────────────────────────────────

export function useCreateMap(campaignId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateMapInput) =>
      mapService.createMap(campaignId, input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: mapKeys.all(campaignId) });
    },
  });
}

export function useUpdateMap(campaignId: string, mapId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateMapInput) =>
      mapService.updateMap(campaignId, mapId, input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: mapKeys.detail(campaignId, mapId) });
    },
  });
}

export function useDeleteMap(campaignId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (mapId: string) => mapService.deleteMap(campaignId, mapId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: mapKeys.all(campaignId) });
    },
  });
}

// ── Token mutations ───────────────────────────────────────────────────────

export function useCreateToken(campaignId: string, mapId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateTokenInput) =>
      mapService.createToken(campaignId, mapId, input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: mapKeys.detail(campaignId, mapId) });
    },
  });
}

export function useUpdateToken(campaignId: string, mapId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      tokenId,
      input,
    }: {
      tokenId: string;
      input: UpdateTokenInput;
    }) => mapService.updateToken(campaignId, mapId, tokenId, input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: mapKeys.detail(campaignId, mapId) });
    },
  });
}

export function useDeleteToken(campaignId: string, mapId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (tokenId: string) =>
      mapService.deleteToken(campaignId, mapId, tokenId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: mapKeys.detail(campaignId, mapId) });
    },
  });
}

/**
 * useMoveToken — persists a token move to the HTTP API.
 *
 * Intentionally does NOT invalidate the detail query on success: the socket
 * broadcast from the server (token:move) already updates the in-memory token
 * state on all connected clients (including the one that initiated the move).
 * Invalidating would trigger a redundant HTTP refetch and could briefly
 * overwrite the optimistic position shown on the canvas.
 *
 * If the socket layer is unavailable the page will fall back to the stale
 * HTTP data on next full load; this is acceptable for the milestone.
 */
export function useMoveToken(campaignId: string, mapId: string) {
  return useMutation({
    mutationFn: ({ tokenId, x, y }: { tokenId: string; x: number; y: number }) =>
      mapService.moveToken(campaignId, mapId, tokenId, x, y),
    // No onSuccess invalidation — socket broadcast handles UI sync.
  });
}

// ── Map image upload ──────────────────────────────────────────────────────

export function useUploadMapImage(campaignId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ mapId, file }: { mapId: string; file: File }) =>
      mapService.uploadMapImage(mapId, file),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: mapKeys.all(campaignId) });
    },
  });
}
