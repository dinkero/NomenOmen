// ---------------------------------------------------------------------------
// Campaign service — API calls for campaigns — Milestone 1
// ---------------------------------------------------------------------------

import { apiFetch } from './api';
import type {
  CampaignListResponse,
  CampaignDetailResponse,
  CampaignResponse,
  CampaignPlayersResponse,
  CampaignPlayerResponse,
  CreateCampaignInput,
  UpdateCampaignInput,
  JoinCampaignInput,
  AssignCharacterInput,
} from '../types';

export function listCampaigns(): Promise<CampaignListResponse> {
  return apiFetch<CampaignListResponse>('/campaigns');
}

export function getCampaign(id: string): Promise<CampaignDetailResponse> {
  return apiFetch<CampaignDetailResponse>(`/campaigns/${id}`);
}

export function createCampaign(
  input: CreateCampaignInput,
): Promise<CampaignResponse> {
  return apiFetch<CampaignResponse>('/campaigns', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateCampaign(
  id: string,
  input: UpdateCampaignInput,
): Promise<CampaignResponse> {
  return apiFetch<CampaignResponse>(`/campaigns/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function deleteCampaign(id: string): Promise<void> {
  return apiFetch<void>(`/campaigns/${id}`, { method: 'DELETE' });
}

/** Join campaign using invite code only — no campaign ID required. */
export function joinCampaignByCode(
  inviteCode: string,
): Promise<CampaignPlayerResponse> {
  return apiFetch<CampaignPlayerResponse>('/campaigns/join', {
    method: 'POST',
    body: JSON.stringify({ inviteCode }),
  });
}

/** Join campaign using invite code + campaign ID (legacy). */
export function joinCampaign(
  id: string,
  input: JoinCampaignInput,
): Promise<CampaignPlayerResponse> {
  return apiFetch<CampaignPlayerResponse>(`/campaigns/${id}/join`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function getCampaignPlayers(
  id: string,
): Promise<CampaignPlayersResponse> {
  return apiFetch<CampaignPlayersResponse>(`/campaigns/${id}/players`);
}

export function removePlayer(
  campaignId: string,
  userId: string,
): Promise<void> {
  return apiFetch<void>(`/campaigns/${campaignId}/players/${userId}`, {
    method: 'DELETE',
  });
}

/** Transfer DM role to another campaign member. DM only. */
export function transferDm(
  campaignId: string,
  newDmUserId: string,
): Promise<CampaignResponse> {
  return apiFetch<CampaignResponse>(`/campaigns/${campaignId}/transfer-dm`, {
    method: 'POST',
    body: JSON.stringify({ newDmUserId }),
  });
}

/** Set or clear the active map for the campaign session. DM only. */
export function setActiveMap(
  campaignId: string,
  mapId: string | null,
): Promise<CampaignResponse> {
  return apiFetch<CampaignResponse>(`/campaigns/${campaignId}/active-map`, {
    method: 'POST',
    body: JSON.stringify({ mapId }),
  });
}

/** Assign (or clear) the current user's character for this campaign. */
export function assignCharacter(
  campaignId: string,
  input: AssignCharacterInput,
): Promise<CampaignPlayerResponse> {
  return apiFetch<CampaignPlayerResponse>(
    `/campaigns/${campaignId}/players/me/character`,
    {
      method: 'PATCH',
      body: JSON.stringify(input),
    },
  );
}
