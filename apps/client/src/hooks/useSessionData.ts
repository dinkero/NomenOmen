// ---------------------------------------------------------------------------
// useSessionData — derives session UI state from map + character data
// Milestones 3-4
// ---------------------------------------------------------------------------

import { useMemo } from 'react';
import { useCampaign } from './useCampaigns';
import { useCharacter } from './useCharacters';
import { useAuthStore } from '../stores/authStore';
import { useSessionStore } from '../stores/sessionStore';
import type { PresenceEntry } from '@baldur/shared';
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
  const presence = useSessionStore((s) => s.presence);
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

  // Build party members from live joined presence first, then enrich from the
  // campaign player roster for character assignment/name data. This keeps the
  // party panel aligned with who has actually joined the session, including self.
  const party = useMemo<PartyMember[]>(() => {
    const dmUserId = campaign?.dmUserId;
    const nonDmPresence = presence.filter((entry) => entry.userId !== dmUserId);
    const playerByUserId = new Map(campaignPlayers.map((player) => [player.userId, player]));

    const buildPartyMember = (
      presenceEntry: Pick<PresenceEntry, 'userId' | 'username'>,
      fallbackPlayer?: (typeof campaignPlayers)[number],
    ): PartyMember => {
      const token = fallbackPlayer?.characterId
        ? tokens.find((t) => t.characterId === fallbackPlayer.characterId)
        : undefined;

      return {
        id: presenceEntry.userId,
        characterId: fallbackPlayer?.characterId ?? null,
        name: fallbackPlayer?.characterName ?? fallbackPlayer?.username ?? presenceEntry.username ?? 'Player',
        className: '—',
        level: 1,
        hpCurrent: token?.hp?.current ?? 0,
        hpMax: token?.hp?.max ?? 0,
        ac: 10,
        initiativeBonus: 0,
        portraitUrl: token?.imageUrl ?? null,
        isOwn: presenceEntry.userId === userId,
      };
    };

    if (nonDmPresence.length > 0) {
      const joinedParty = nonDmPresence.map((entry) => buildPartyMember(entry, playerByUserId.get(entry.userId)));

      if (import.meta.env.DEV) {
        console.debug('[useSessionData] party derived from presence', {
          campaignId,
          joinedUserIds: nonDmPresence.map((entry) => entry.userId),
          partyUserIds: joinedParty.map((member) => member.id),
          selfUserId: userId,
        });
      }

      return joinedParty;
    }

    const nonDmPlayers = campaignPlayers.filter((p) => p.userId !== dmUserId);

    if (nonDmPlayers.length === 0) {
      // Fall back to token-based list when campaign/presence data isn't loaded yet.
      const characterTokens = tokens.filter((t) => t.tokenType === 'character');
      return characterTokens.map((t): PartyMember => ({
        id: t.characterId ?? t.id,
        characterId: t.characterId ?? null,
        name: t.label ?? 'Unknown',
        className: '—',
        level: 1,
        hpCurrent: t.hp?.current ?? 10,
        hpMax: t.hp?.max ?? 10,
        ac: 10,
        initiativeBonus: 0,
        portraitUrl: t.imageUrl ?? null,
        isOwn: false,
      }));
    }

    const fallbackParty = nonDmPlayers.map((player): PartyMember =>
      buildPartyMember(
        {
          userId: player.userId,
          username: player.username ?? 'Player',
        },
        player,
      ));

    if (import.meta.env.DEV) {
      console.debug('[useSessionData] party falling back to assigned players', {
        campaignId,
        assignedUserIds: nonDmPlayers.map((player) => player.userId),
        selfUserId: userId,
      });
    }

    return fallbackParty;
  }, [campaign?.dmUserId, campaignId, campaignPlayers, presence, tokens, userId]);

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
