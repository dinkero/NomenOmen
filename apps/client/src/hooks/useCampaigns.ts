// ---------------------------------------------------------------------------
// useCampaigns — TanStack Query hooks for campaigns — Milestone 1
// ---------------------------------------------------------------------------

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as campaignService from '../services/campaign.service';
import type { CreateCampaignInput, JoinCampaignInput, AssignCharacterInput } from '../types';

/** Fetch all campaigns the current user belongs to. */
export function useCampaigns() {
  return useQuery({
    queryKey: ['campaigns'],
    queryFn: campaignService.listCampaigns,
  });
}

/** Fetch a single campaign by ID (includes players). */
export function useCampaign(id: string) {
  return useQuery({
    queryKey: ['campaigns', id],
    queryFn: () => campaignService.getCampaign(id),
    enabled: !!id,
  });
}

/** Fetch the player list for a campaign. */
export function useCampaignPlayers(id: string) {
  return useQuery({
    queryKey: ['campaigns', id, 'players'],
    queryFn: () => campaignService.getCampaignPlayers(id),
    enabled: !!id,
  });
}

/** Create a new campaign. */
export function useCreateCampaign() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateCampaignInput) =>
      campaignService.createCampaign(input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['campaigns'] });
    },
  });
}

/** Join a campaign via invite code only (no campaign ID required). */
export function useJoinCampaign() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (inviteCode: string) =>
      campaignService.joinCampaignByCode(inviteCode),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['campaigns'] });
    },
  });
}

/** Join a campaign via invite code + campaign ID (legacy). */
export function useJoinCampaignById() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      campaignId,
      input,
    }: {
      campaignId: string;
      input: JoinCampaignInput;
    }) => campaignService.joinCampaign(campaignId, input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['campaigns'] });
    },
  });
}

/** Delete a campaign. */
export function useDeleteCampaign() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => campaignService.deleteCampaign(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['campaigns'] });
    },
  });
}

/** Transfer DM role to another campaign member. */
export function useTransferDm(campaignId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (newDmUserId: string) =>
      campaignService.transferDm(campaignId, newDmUserId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['campaigns', campaignId] });
      qc.invalidateQueries({ queryKey: ['campaigns'] });
    },
  });
}

/** Set or clear the active map for a campaign session. DM only. */
export function useSetActiveMap(campaignId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (mapId: string | null) =>
      campaignService.setActiveMap(campaignId, mapId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['campaigns', campaignId] });
    },
  });
}

/** Assign (or clear) the current user's character for a campaign. */
export function useAssignCharacter(campaignId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: AssignCharacterInput) =>
      campaignService.assignCharacter(campaignId, input),
    onSuccess: () => {
      // Invalidate the campaign detail so the player list refreshes with new characterId
      qc.invalidateQueries({ queryKey: ['campaigns', campaignId] });
    },
  });
}
