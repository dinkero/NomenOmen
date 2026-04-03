// ---------------------------------------------------------------------------
// useSessionData — derives session UI state from map + character data
// Milestones 3-4
// ---------------------------------------------------------------------------

import { useMemo } from 'react';
import { useCampaign } from './useCampaigns';
import { useCharacter } from './useCharacters';
import { useAuthStore } from '../stores/authStore';
import { useSessionStore } from '../stores/sessionStore';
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
 * Party is sourced from the campaign player list (all non-DM members), merged
 * with token data for HP/position when a token exists.  This ensures players
 * appear in the Party panel even before a token is placed on the map.
 * The initiative tracker is still seeded from tokens (combat-relevant entries).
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

  // Prefer the live socket-maintained player list (sessionStore.players) over the
  // HTTP snapshot (campaignQuery.data?.players) so that character assignments
  // and player joins/leaves are reflected in real-time in the party panel.
  const storePlayers = useSessionStore((s) => s.players);
  const campaignPlayers = storePlayers.length > 0
    ? storePlayers
    : (campaignQuery.data?.players ?? []);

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

  // Build party members from the campaign player list (non-DM members).
  // When a character token exists on the map for that player, augment with
  // HP and portrait data.  This ensures all lobby members are visible even
  // before their token is placed.
  const party = useMemo<PartyMember[]>(() => {
    const dmUserId = campaign?.dmUserId;
    const nonDmPlayers = campaignPlayers.filter((p) => p.userId !== dmUserId);

    if (nonDmPlayers.length === 0) {
      // Fall back to token-based list when campaign data isn't loaded yet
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
    }

    return nonDmPlayers.map((player): PartyMember => {
      // Find this player's character token on the map (if any)
      const token = player.characterId
        ? tokens.find((t) => t.characterId === player.characterId)
        : undefined;

      return {
        id: player.userId,
        characterId: player.characterId ?? null,
        name: player.characterName ?? player.username ?? 'Player',
        className: '—',
        level: 1,
        hpCurrent: token?.hp?.current ?? 0,
        hpMax: token?.hp?.max ?? 0,
        ac: 10,
        initiativeBonus: 0,
        portraitUrl: token?.imageUrl ?? null,
        isOwn: player.userId === userId,
      };
    });
  }, [campaignPlayers, campaign?.dmUserId, tokens, userId]);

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
