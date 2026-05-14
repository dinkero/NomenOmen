// ---------------------------------------------------------------------------
// useContentLibrary — TanStack Query hooks for campaign content library
// ---------------------------------------------------------------------------

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import * as contentLibraryService from '../services/content-library.service';
import type { ContentBrowseQuery, ContentType } from '@nomenomen/shared';

// ── Query keys ─────────────────────────────────────────────────────────────

export const contentKeys = {
  all: (campaignId: string) => ['content', campaignId] as const,
  sources: (campaignId: string) => ['content', campaignId, 'sources'] as const,
  availableSources: (campaignId: string) =>
    ['content', campaignId, 'available-sources'] as const,
  list: (campaignId: string, type: ContentType, query?: ContentBrowseQuery) =>
    ['content', campaignId, type, query] as const,
  detail: (campaignId: string, type: ContentType, id: string) =>
    ['content', campaignId, type, id] as const,
};

// ── Queries ────────────────────────────────────────────────────────────────

export function useAvailableSources(campaignId: string) {
  return useQuery({
    queryKey: contentKeys.availableSources(campaignId),
    queryFn: () => contentLibraryService.getAvailableSources(campaignId),
    enabled: !!campaignId,
    staleTime: 5 * 60 * 1000,
  });
}

export function useImportedSources(campaignId: string) {
  return useQuery({
    queryKey: contentKeys.sources(campaignId),
    queryFn: () => contentLibraryService.getImportedSources(campaignId),
    enabled: !!campaignId,
  });
}

export function useContentBrowse(
  campaignId: string,
  contentType: ContentType,
  query?: ContentBrowseQuery,
) {
  return useQuery({
    queryKey: contentKeys.list(campaignId, contentType, query),
    queryFn: () => contentLibraryService.browseContent(campaignId, contentType, query),
    enabled: !!campaignId && !!contentType,
  });
}

export function useContentDetail(
  campaignId: string,
  contentType: ContentType,
  contentId: string,
) {
  return useQuery({
    queryKey: contentKeys.detail(campaignId, contentType, contentId),
    queryFn: () => contentLibraryService.getContentDetail(campaignId, contentType, contentId),
    enabled: !!campaignId && !!contentType && !!contentId,
  });
}

// ── Mutations ──────────────────────────────────────────────────────────────

export function useImportSources(campaignId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (sources: string[]) => contentLibraryService.importSources(campaignId, sources),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: contentKeys.all(campaignId) });
      queryClient.invalidateQueries({ queryKey: contentKeys.sources(campaignId) });
    },
  });
}

export function useRemoveSource(campaignId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (source: string) => contentLibraryService.removeSource(campaignId, source),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: contentKeys.all(campaignId) });
      queryClient.invalidateQueries({ queryKey: contentKeys.sources(campaignId) });
    },
  });
}

export function useContentOverride(campaignId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      contentType,
      contentId,
      overrideData,
    }: {
      contentType: ContentType;
      contentId: string;
      overrideData: Record<string, unknown>;
    }) => contentLibraryService.upsertOverride(campaignId, contentType, contentId, overrideData),
    onSuccess: (_data, { contentType, contentId }) => {
      queryClient.invalidateQueries({
        queryKey: contentKeys.detail(campaignId, contentType, contentId),
      });
    },
  });
}

export function useRevertOverride(campaignId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      contentType,
      contentId,
    }: {
      contentType: ContentType;
      contentId: string;
    }) => contentLibraryService.deleteOverride(campaignId, contentType, contentId),
    onSuccess: (_data, { contentType, contentId }) => {
      queryClient.invalidateQueries({
        queryKey: contentKeys.detail(campaignId, contentType, contentId),
      });
    },
  });
}
