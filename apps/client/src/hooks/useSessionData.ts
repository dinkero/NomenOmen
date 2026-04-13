// ---------------------------------------------------------------------------
// useSessionData — derives session UI state from map + character data
// Milestones 3-4
// ---------------------------------------------------------------------------

import { useMemo } from 'react';
import { useCampaign } from './useCampaigns';
import { useCharacter } from './useCharacters';
import { useAuthStore } from '../stores/authStore';
import { useSessionStore } from '../stores/sessionStore';
import type { PresenceEntry } from '@nomenomen/shared';
import type { CanvasToken } from '../components/map/types';
import type { PartyMember, InitiativeEntry, SessionInfo } from '../components/session/types';
import { getNpcStatus } from '../components/session/types';
import type { Campaign, GameMap } from '../types';

interface UseSessionDataOptions {
  campaignId: string;
  /** Active map ID — null when no map is set for the session. */
  mapId: string | null;
  map: GameMap | null;
  tokens: CanvasToken[];
  /**
   * Character HP values keyed by characterId, sourced from the React Query
   * cache. Used to seed player token HP in the initiative list so exact HP
   * is shown even before the player has broadcast a live update.
   */
  characterHpMap?: Record<string, { current: number; max: number; temp: number }>;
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
 * Party is sourced from the live presence list so it reflects who is actually
 * in the session right now — including the DM.  When a user leaves/closes the
 * session their presence entry disappears and they are removed from the list
 * automatically.  Each entry is enriched with character assignment and HP from
 * the campaign player roster and token data.
 * The initiative tracker is still seeded from tokens (combat-relevant entries).
 */
export function useSessionData({
  campaignId,
  mapId,
  map,
  tokens,
  characterHpMap,
}: UseSessionDataOptions): SessionData {
  const userId = useAuthStore((s) => s.user?.id) ?? '';

  const campaignQuery = useCampaign(campaignId);
  const campaign: Campaign | null = campaignQuery.data?.campaign ?? null;

  // Prefer the live socket-maintained player list (sessionStore.players) over the
  // HTTP snapshot (campaignQuery.data?.players) so that character assignments
  // and player joins/leaves are reflected in real-time in the party panel.
  const storePlayers = useSessionStore((s) => s.players);
  const presence = useSessionStore((s) => s.presence);
  const campaignPlayers =
    storePlayers.length > 0 ? storePlayers : (campaignQuery.data?.players ?? []);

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

  // Build party members from live map-scoped presence (users who have joined
  // the active map room, plus the current viewer themselves as a safety net for
  // the brief window between campaign:join and map:join completing).
  // Users who have only opened the campaign lobby (currentMapId === null) are
  // excluded so opening the campaign page alone does NOT add someone to the
  // party panel.  Each entry is enriched with character assignment and HP from
  // the campaign player roster and token data.  DM is always sorted first.
  const party = useMemo<PartyMember[]>(() => {
    const dmUserId = campaign?.dmUserId;
    const playerByUserId = new Map(campaignPlayers.map((player) => [player.userId, player]));

    const buildPartyMember = (
      presenceEntry: Pick<PresenceEntry, 'userId' | 'username'>,
      fallbackPlayer?: (typeof campaignPlayers)[number],
    ): PartyMember => {
      const entryIsDm = presenceEntry.userId === dmUserId;
      const token = fallbackPlayer?.characterId
        ? tokens.find((t) => t.characterId === fallbackPlayer.characterId)
        : undefined;
      // Character cache HP is authoritative for players; fall back to live token hp.
      const charHp =
        !entryIsDm && fallbackPlayer?.characterId
          ? characterHpMap?.[fallbackPlayer.characterId]
          : undefined;

      const resolvedCharacterName = fallbackPlayer?.characterName ?? null;
      const resolvedPlayerName = fallbackPlayer?.username ?? presenceEntry.username ?? 'Player';

      return {
        id: presenceEntry.userId,
        characterId: fallbackPlayer?.characterId ?? null,
        playerName: resolvedPlayerName,
        characterName: resolvedCharacterName,
        // legacy field kept for any consumers that read `member.name`
        name: resolvedCharacterName ?? resolvedPlayerName,
        className: '—',
        level: 1,
        hpCurrent: charHp?.current ?? token?.hp?.current ?? 0,
        hpMax: charHp?.max ?? token?.hp?.max ?? 0,
        hpTemp: entryIsDm ? undefined : (charHp?.temp ?? token?.hp?.temp ?? 0),
        ac: 10,
        initiativeBonus: 0,
        portraitUrl: token?.imageUrl ?? null,
        isOwn: presenceEntry.userId === userId,
        isDm: entryIsDm,
      };
    };

    if (presence.length > 0) {
      // When there is an active map, only include users who have joined that
      // specific map room (currentMapId === mapId).  Users who have only
      // opened the campaign lobby (currentMapId === null) must NOT appear in
      // the party panel — they haven't joined the session/map yet.
      // Exception: always include the current user themselves since they're
      // actively on the MapPage — their own map:join may still be in-flight
      // (campaign:join fires first, map:join follows in the next tick).
      // When mapId is null (lobby-only view), fall through to the fallback
      // so the lobby itself is not broken.
      const sessionPresence = mapId
        ? presence.filter((entry) => entry.currentMapId === mapId || entry.userId === userId)
        : presence;

      if (sessionPresence.length > 0) {
        const joinedParty = sessionPresence
          .map((entry) => buildPartyMember(entry, playerByUserId.get(entry.userId)))
          // DM always appears first in the list
          .sort((a, b) => {
            if (a.isDm && !b.isDm) return -1;
            if (!a.isDm && b.isDm) return 1;
            return 0;
          });

        if (import.meta.env.DEV) {
          console.debug('[useSessionData] party derived from map presence', {
            campaignId,
            mapId,
            allPresenceUserIds: presence.map((entry) => entry.userId),
            sessionPresenceUserIds: sessionPresence.map((entry) => entry.userId),
            partyUserIds: joinedParty.map((member) => member.id),
            selfUserId: userId,
          });
        }

        return joinedParty;
      }

      // All present users are in the campaign lobby but none have joined the
      // active map yet — show an empty party rather than the unfiltered lobby list.
      if (mapId) {
        return [];
      }
    }

    // Fall back to token-based list when campaign/presence data isn't loaded yet.
    const characterTokens = tokens.filter((t) => t.tokenType === 'character');
    if (characterTokens.length > 0) {
      return characterTokens.map(
        (t): PartyMember => ({
          id: t.characterId ?? t.id,
          characterId: t.characterId ?? null,
          playerName: t.label ?? 'Unknown',
          characterName: t.label ?? null,
          name: t.label ?? 'Unknown',
          className: '—',
          level: 1,
          hpCurrent: t.hp?.current ?? 10,
          hpMax: t.hp?.max ?? 10,
          ac: 10,
          initiativeBonus: 0,
          portraitUrl: t.imageUrl ?? null,
          isOwn: false,
          isDm: false,
        }),
      );
    }

    // Final fallback: campaign player list (excludes DM since DM has no player row)
    const fallbackParty = campaignPlayers.map(
      (player): PartyMember =>
        buildPartyMember(
          {
            userId: player.userId,
            username: player.username ?? 'Player',
          },
          player,
        ),
    );

    if (import.meta.env.DEV) {
      console.debug('[useSessionData] party falling back to assigned players', {
        campaignId,
        assignedUserIds: campaignPlayers.map((player) => player.userId),
        selfUserId: userId,
      });
    }

    return fallbackParty;
  }, [
    campaign?.dmUserId,
    campaignId,
    campaignPlayers,
    characterHpMap,
    mapId,
    presence,
    tokens,
    userId,
  ]);

  // Build a mock initiative list from all tokens (sorted by a stable pseudo-roll)
  const initiative = useMemo<InitiativeEntry[]>(() => {
    if (tokens.length === 0) return [];

    // Fallback palette matching TokenSprite on the canvas
    const TOKEN_TYPE_COLORS: Record<string, string> = {
      character: '#5b8dd9',
      npc: '#e07b3a',
      object: '#888888',
    };

    return [...tokens]
      .filter((t) => t.tokenType !== 'object')
      .map((t): InitiativeEntry => {
        // Deterministic pseudo-initiative: use token id hash for stable order
        const pseudoInit = ((t.id.charCodeAt(0) * 7) % 20) + 1;
        const conditions = (t.conditions as string[]) ?? [];
        const isPlayer = t.tokenType === 'character';
        // Player HP: character cache is authoritative, then live token hp broadcast.
        const charHp = isPlayer && t.characterId ? characterHpMap?.[t.characterId] : undefined;
        return {
          id: t.id,
          name: t.label ?? 'Unknown',
          initiative: pseudoInit,
          hpCurrent: charHp?.current ?? t.hp?.current ?? 0,
          hpMax: charHp?.max ?? t.hp?.max ?? 0,
          hpTemp: isPlayer ? (charHp?.temp ?? t.hp?.temp ?? 0) : undefined,
          ac: 10,
          isActive: false,
          isPlayer,
          portraitUrl: t.imageUrl ?? null,
          conditions,
          // Prefer the persisted per-token color; fall back to type palette
          color: t.color ?? TOKEN_TYPE_COLORS[t.tokenType] ?? '#888888',
          npcStatus: !isPlayer ? getNpcStatus(conditions) : undefined,
        };
      })
      .sort((a, b) => b.initiative - a.initiative)
      .map((entry, idx) => ({
        ...entry,
        // First entry is active
        isActive: idx === 0,
      }));
  }, [tokens, characterHpMap]);

  return { session, party, initiative };
}

// ── Companion hook: fetch the selected character details for the right panel ──

export function useSelectedCharacter(characterId: string | null) {
  // useCharacter won't fire if empty string is passed
  return useCharacter(characterId ?? '');
}
