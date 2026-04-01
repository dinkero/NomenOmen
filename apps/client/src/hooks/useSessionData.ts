// ---------------------------------------------------------------------------
// useSessionData — derives session UI state from map + character data
// Milestones 3-4
// ---------------------------------------------------------------------------

import { useMemo } from 'react';
import { useCampaign } from './useCampaigns';
import { useCharacter } from './useCharacters';
import { useAuthStore } from '../stores/authStore';
import type { CanvasToken } from '../components/map/types';
import type { PartyMember, InitiativeEntry, SessionInfo } from '../components/session/types';
import type { Campaign, GameMap } from '../types';

interface UseSessionDataOptions {
  campaignId: string;
  /** Active map ID — null when no map is set for the session. */
  mapId: string | null;
  map: GameMap | null;
  tokens: CanvasToken[];
}

interface SessionData {
  session: SessionInfo;
  party: PartyMember[];
  initiative: InitiativeEntry[];
}

/**
 * Builds the session info, party list, and a mock initiative tracker from
 * campaign/map/token data that is already available client-side.
 *
 * We derive party members directly from character tokens on the map since
 * full party list with HP requires character details fetched separately.
 * The initiative tracker is seeded from tokens ordered by a mock initiative.
 */
export function useSessionData({
  campaignId,
  mapId,
  map,
  tokens,
}: UseSessionDataOptions): SessionData {
  const userId = useAuthStore((s) => s.user?.id) ?? '';

  const campaignQuery = useCampaign(campaignId);
  const campaign: Campaign | null = campaignQuery.data?.campaign ?? null;

  // Determine if the current user is the DM
  const isDm = Boolean(campaign && campaign.dmUserId === userId);

  // Build the SessionInfo
  const session = useMemo<SessionInfo>(
    () => ({
      campaignId,
      mapId,
      campaignName: campaign?.name ?? 'Campaign',
      mapName: map?.name ?? (mapId ? 'Map' : 'No Map'),
      isDm,
      userId,
    }),
    [campaignId, mapId, campaign, map, isDm, userId],
  );

  // Build party members from character tokens on the map
  // (for a full implementation these would come from campaign players +
  //  character details; here we derive from tokens as a best-effort)
  const party = useMemo<PartyMember[]>(() => {
    const characterTokens = tokens.filter((t) => t.tokenType === 'character');
    return characterTokens.map((t): PartyMember => ({
      id: t.id,
      name: t.label ?? 'Unknown',
      className: '—',
      level: 1,
      hpCurrent: t.hp?.current ?? 10,
      hpMax: t.hp?.max ?? 10,
      ac: 10,
      initiativeBonus: 0,
      portraitUrl: t.imageUrl ?? null,
      isOwn: Boolean(t.characterId && userId),
    }));
  }, [tokens, userId]);

  // Build a mock initiative list from all tokens (sorted by a stable pseudo-roll)
  const initiative = useMemo<InitiativeEntry[]>(() => {
    if (tokens.length === 0) return [];

    return [...tokens]
      .map((t): InitiativeEntry => {
        // Deterministic pseudo-initiative: use token id hash for stable order
        const pseudoInit = ((t.id.charCodeAt(0) * 7) % 20) + 1;
        return {
          id: t.id,
          name: t.label ?? 'Unknown',
          initiative: pseudoInit,
          hpCurrent: t.hp?.current ?? 10,
          hpMax: t.hp?.max ?? 10,
          ac: 10,
          isActive: false,
          isPlayer: t.tokenType === 'character',
          portraitUrl: t.imageUrl ?? null,
          conditions: [],
        };
      })
      .sort((a, b) => b.initiative - a.initiative)
      .map((entry, idx) => ({
        ...entry,
        // First entry is active
        isActive: idx === 0,
      }));
  }, [tokens]);

  return { session, party, initiative };
}

// ── Companion hook: fetch the selected character details for the right panel ──

export function useSelectedCharacter(characterId: string | null) {
  // useCharacter won't fire if empty string is passed
  return useCharacter(characterId ?? '');
}
