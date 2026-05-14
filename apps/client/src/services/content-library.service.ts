// ---------------------------------------------------------------------------
// Content Library Service — API client for 5etools campaign content
// ---------------------------------------------------------------------------

import { apiFetch } from './api';
import type {
  AvailableSourcesResponse,
  ImportedSourcesResponse,
  ContentListResponse,
  ContentDetailResponse,
  ContentImportResponse,
  ContentBrowseQuery,
  ContentType,
} from '@nomenomen/shared';

const BASE = '/api/v1/campaigns';

export async function getAvailableSources(campaignId: string): Promise<AvailableSourcesResponse> {
  return apiFetch<AvailableSourcesResponse>(`/campaigns/${campaignId}/content/available-sources`);
}

export async function getImportedSources(campaignId: string): Promise<ImportedSourcesResponse> {
  return apiFetch<ImportedSourcesResponse>(`/campaigns/${campaignId}/content/imported-sources`);
}

export async function importSources(
  campaignId: string,
  sources: string[],
): Promise<ContentImportResponse[]> {
  return apiFetch<ContentImportResponse[]>(`/campaigns/${campaignId}/content/import`, {
    method: 'POST',
    body: JSON.stringify({ sources }),
  });
}

export async function removeSource(campaignId: string, source: string): Promise<void> {
  return apiFetch<void>(`/campaigns/${campaignId}/content/sources/${encodeURIComponent(source)}`, {
    method: 'DELETE',
  });
}

export async function browseContent(
  campaignId: string,
  contentType: ContentType,
  query?: ContentBrowseQuery,
): Promise<ContentListResponse> {
  const params = new URLSearchParams();
  if (query) {
    if (query.search) params.set('search', query.search);
    if (query.source) params.set('source', query.source);
    if (query.page !== undefined) params.set('page', String(query.page));
    if (query.limit !== undefined) params.set('limit', String(query.limit));
    // Spell filters
    if (query.level !== undefined) params.set('level', String(query.level));
    if (query.school) params.set('school', query.school);
    if (query.concentration !== undefined) params.set('concentration', String(query.concentration));
    if (query.ritual !== undefined) params.set('ritual', String(query.ritual));
    if (query.className) params.set('className', query.className);
    // Monster filters
    if (query.crMin) params.set('crMin', query.crMin);
    if (query.crMax) params.set('crMax', query.crMax);
    if (query.monsterType) params.set('monsterType', query.monsterType);
    // Item filters
    if (query.rarity) params.set('rarity', query.rarity);
    if (query.itemType) params.set('itemType', query.itemType);
    if (query.requiresAttunement !== undefined)
      params.set('requiresAttunement', String(query.requiresAttunement));
  }
  const qs = params.toString();
  return apiFetch<ContentListResponse>(
    `/campaigns/${campaignId}/content/${contentType}${qs ? `?${qs}` : ''}`,
  );
}

export async function getContentDetail(
  campaignId: string,
  contentType: ContentType,
  contentId: string,
): Promise<ContentDetailResponse> {
  return apiFetch<ContentDetailResponse>(
    `/campaigns/${campaignId}/content/${contentType}/${contentId}`,
  );
}

export async function upsertOverride(
  campaignId: string,
  contentType: ContentType,
  contentId: string,
  overrideData: Record<string, unknown>,
): Promise<ContentDetailResponse> {
  return apiFetch<ContentDetailResponse>(
    `/campaigns/${campaignId}/content/${contentType}/${contentId}/override`,
    {
      method: 'PATCH',
      body: JSON.stringify({ overrideData }),
    },
  );
}

export async function deleteOverride(
  campaignId: string,
  contentType: ContentType,
  contentId: string,
): Promise<ContentDetailResponse> {
  return apiFetch<ContentDetailResponse>(
    `/campaigns/${campaignId}/content/${contentType}/${contentId}/override`,
    { method: 'DELETE' },
  );
}

// Re-export BASE so tests can reference it if needed
export { BASE };
