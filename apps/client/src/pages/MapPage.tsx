// ---------------------------------------------------------------------------
// MapPage — Full-screen VTT game session view — Milestones 3-4
//
// Supports two URL patterns:
//   1. /campaigns/:campaignId/session  — primary session route; resolves the
//      active map from campaign.activeMapId. DM can switch the active map via
//      the top bar map selector and the change propagates to all connected
//      clients via the map:change socket event.
//   2. /campaigns/:campaignId/maps/:mapId  — legacy route; behaves exactly
//      as before so existing deep-links are not broken.
//
// Layout:
//   ┌─────────────────────────── SessionTopBar ───────────────────────────┐
//   │ PartyPanel │       Map viewport (PixiJS)         │   RightPanel      │
//   │  (left)    │  [DmToolbar overlaid on left edge]  │  (sheet/inv/spl)  │
//   │            │                                     │   [ChatWidget ↘]  │
//   └────────────┴──────────── SessionDock (bottom) ───┴───────────────────┘
//
// Token sync model:
//  1. On mount, React Query fetches the map detail (HTTP).  Its `tokens` array
//     seeds the display until the socket sends `map:state`.
//  2. On socket connect / reconnect the hook emits `map:join`.  The server
//     responds with `map:state` which contains the authoritative token list.
//     `handleMapState` replaces `rtTokens` entirely — this is the hydration path.
//  3. When any client moves a token, the server broadcasts `token:move`.
//     `handleRtTokenMove` patches only the moved token's (x, y) in `rtTokens`.
//  4. When the *local* player drags their token:
//     a. `handleCanvasTokenMove` applies an optimistic patch to `rtTokens`
//        immediately so the canvas snaps to the new position without waiting.
//     b. It emits `token:move` via the socket (which the server persists and
//        re-broadcasts to all clients including the mover).
//     c. It also fires the HTTP `useMoveToken` mutation as a persistence
//        fallback in case the socket path fails.
//     d. When the server broadcast arrives back at this client it patches the
//        same token again — because it's idempotent (same x, y) this is
//        visually a no-op.
//  5. token:create / token:update / token:delete events are handled so the
//     token list stays coherent without a full page refresh.
//  6. `useMoveToken` no longer invalidates the React Query cache on success,
//     preventing the HTTP response from racing against the RT state.
//     The detail query has a 60-second staleTime so refetches are rare.
//  7. map:change — when the DM changes the active map via socket, all clients
//     update their activeMapId state causing the map detail to be re-fetched.
// ---------------------------------------------------------------------------

import { useState, useCallback, useEffect, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useMapDetail, useMoveToken, useUpdateToken, useMaps, useCreateToken, useDeleteToken, useUpdateMap } from '../hooks/useMaps';
import { useMapSocket } from '../hooks/useMapSocket';
import { useAuthStore } from '../stores/authStore';
import { useSessionData, useSelectedCharacter } from '../hooks/useSessionData';
import { useCampaign, useSetActiveMap } from '../hooks/useCampaigns';
import { MapCanvas } from '../components/map/MapCanvas';
import type { CanvasToken } from '../components/map/types';
import type {
  MapToken,
  MapStatePayload,
  TokenMovePayload,
  TokenCreatePayload,
  TokenUpdatePayload,
  TokenDeletePayload,
  ChatMessageBroadcast,
  DiceRollBroadcast,
  MapChangePayload,
  CampaignPlayersUpdatePayload,
  UpdateTokenInput,
} from '@baldur/shared';
import type { SessionChatMessage } from '../components/session/types';
import {
  SessionTopBar,
  PartyPanel,
  RightPanel,
  ChatWidget,
  DmToolbar,
  DmTokenPanel,
  DmTokenEditPanel,
  DmGridPanel,
  SessionDock,
  FloatingPanel,
} from '../components/session';
import type { DmTool, InitiativeEntry, GridPreviewState, OverlayPanelId } from '../components/session';

// ── Helpers ────────────────────────────────────────────────────────────────

/** MapToken → CanvasToken. HP is not stored on MapToken; it lives in
 *  character data fetched separately. The canvas HP bar is populated from
 *  the token's characterId in a follow-up; for now we leave hp undefined. */
function toCanvasToken(t: MapToken): CanvasToken {
  return { ...t };
}

// ── Loading / Error states ─────────────────────────────────────────────────

function LoadingScreen() {
  return (
    <div className="flex h-screen items-center justify-center bg-[var(--color-bg)]">
      <div className="flex flex-col items-center gap-3">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--color-border)] border-t-[var(--color-primary)]" />
        <p className="text-sm text-[var(--color-text-muted)]">Loading session…</p>
      </div>
    </div>
  );
}

function ErrorScreen({ campaignId }: { campaignId: string }) {
  const navigate = useNavigate();
  return (
    <div className="flex h-screen flex-col items-center justify-center gap-3 bg-[var(--color-bg)]">
      <span className="text-3xl">⚠</span>
      <p className="text-sm text-red-400">Failed to load map session.</p>
      <button
        onClick={() => navigate(`/campaigns/${campaignId}`)}
        className="rounded-md border border-[var(--color-border)] px-3 py-1.5 text-xs transition hover:bg-[var(--color-surface-alt)]"
      >
        ← Back to campaign
      </button>
    </div>
  );
}

/** Shown when navigating to the session route but no active map is set yet. */
function NoActiveMapScreen({
  campaignId,
  isDm,
  onSelectMap,
}: {
  campaignId: string;
  isDm: boolean;
  onSelectMap?: (mapId: string) => void;
}) {
  // Fetch maps list so DM can pick one inline — no need to navigate away.
  const mapsQuery = useMaps(campaignId);
  const setActiveMapMutation = useSetActiveMap(campaignId);
  const [selectedMapId, setSelectedMapId] = useState('');
  const maps = mapsQuery.data ?? [];

  const handleStart = () => {
    if (!selectedMapId) return;
    setActiveMapMutation.mutate(selectedMapId, {
      onSuccess: () => {
        onSelectMap?.(selectedMapId);
      },
    });
  };

  return (
    <div className="flex h-screen flex-col items-center justify-center gap-4 bg-[var(--color-bg)]">
      <span className="text-4xl">🗺</span>
      <p className="text-base font-semibold">No active map</p>

      {isDm ? (
        <>
          <p className="text-sm text-[var(--color-text-muted)]">
            Select a map to begin the session.
          </p>
          {mapsQuery.isLoading ? (
            <p className="text-xs text-[var(--color-text-muted)]">Loading maps…</p>
          ) : maps.length === 0 ? (
            <p className="text-xs text-[var(--color-text-muted)]">
              No maps yet.{' '}
              <a
                href={`/campaigns/${campaignId}`}
                className="text-[var(--color-primary)] underline"
              >
                Create one on the campaign page.
              </a>
            </p>
          ) : (
            <div className="flex items-center gap-2">
              <select
                value={selectedMapId}
                onChange={(e) => setSelectedMapId(e.target.value)}
                className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-sm outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
              >
                <option value="">— Select a map —</option>
                {maps.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
              <button
                onClick={handleStart}
                disabled={!selectedMapId || setActiveMapMutation.isPending}
                className="rounded-md bg-[var(--color-primary)] px-4 py-1.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
              >
                {setActiveMapMutation.isPending ? 'Starting…' : 'Start Session'}
              </button>
            </div>
          )}
        </>
      ) : (
        <p className="text-sm text-[var(--color-text-muted)]">
          Waiting for the DM to start the session…
        </p>
      )}

      <Link
        to={`/campaigns/${campaignId}`}
        className="mt-2 rounded-md border border-[var(--color-border)] px-3 py-1.5 text-xs transition hover:bg-[var(--color-surface-alt)]"
      >
        ← Back to campaign
      </Link>
    </div>
  );
}

/** Shown when the route is missing the campaignId param. */
function MissingParamsScreen() {
  return (
    <div className="flex h-screen flex-col items-center justify-center gap-3 bg-[var(--color-bg)]">
      <span className="text-3xl">🗺</span>
      <p className="text-sm text-[var(--color-text-muted)]">
        No campaign specified. Please open a session via the campaign page.
      </p>
      <Link
        to="/"
        className="rounded-md border border-[var(--color-border)] px-3 py-1.5 text-xs transition hover:bg-[var(--color-surface-alt)]"
      >
        ← Back to Dashboard
      </Link>
    </div>
  );
}

// ── Main page ──────────────────────────────────────────────────────────────

export function MapPage() {
  const { campaignId, mapId: urlMapId } = useParams<{
    campaignId: string;
    mapId?: string;
  }>();
  const userId = useAuthStore((s) => s.user?.id);
  const username = useAuthStore((s) => s.user?.username) ?? 'You';

  // Guard against missing campaignId
  if (!campaignId) {
    return <MissingParamsScreen />;
  }

  return (
    <MapPageResolver
      campaignId={campaignId}
      urlMapId={urlMapId ?? null}
      userId={userId}
      username={username}
    />
  );
}

// ── Resolver: determines the active mapId from URL or campaign.activeMapId ──

interface MapPageResolverProps {
  campaignId: string;
  /** Map ID from the URL (legacy route), or null for the session route. */
  urlMapId: string | null;
  userId: string | undefined;
  username: string;
}

function MapPageResolver({
  campaignId,
  urlMapId,
  userId,
  username,
}: MapPageResolverProps) {
  const queryClient = useQueryClient();
  const campaignQuery = useCampaign(campaignId);

  // Determine active map ID:
  //  - If urlMapId is provided (legacy /maps/:mapId route), use it directly.
  //  - Otherwise derive from campaign.activeMapId (session route).
  const campaignActiveMapId = campaignQuery.data?.campaign?.activeMapId ?? null;
  const isDm = campaignQuery.data?.campaign?.dmUserId === userId;

  // Local override: set when the DM changes the map via socket event.
  // This is the canonical in-session "current map" state.
  const [activeMapId, setActiveMapId] = useState<string | null>(
    urlMapId ?? campaignActiveMapId,
  );

  // Sync with campaign data:
  //  - On first load: adopt the campaign's active map.
  //  - On every change: keep in sync so that HTTP-based campaign refreshes
  //    (e.g. after map:change triggers queryClient.invalidateQueries) also
  //    update the view when the socket event was missed or arrived before
  //    this component mounted.
  //
  // We deliberately do NOT guard on `activeMapId === null` here so that
  // players (and the DM on page refresh) always follow the server's
  // authoritative activeMapId value — fixing the bug where map switches
  // propagated via HTTP invalidation were ignored after the first load.
  useEffect(() => {
    if (urlMapId) {
      // Legacy /maps/:mapId route: always honour the URL-specified map.
      setActiveMapId(urlMapId);
    } else if (campaignActiveMapId !== null && campaignActiveMapId !== activeMapId) {
      // Session route: sync whenever the server's activeMapId differs from
      // local state (covers initial load AND subsequent changes).
      setActiveMapId(campaignActiveMapId);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlMapId, campaignActiveMapId]);

  // Handle map:change socket event — update active map for all clients.
  const handleMapChange = useCallback((payload: MapChangePayload) => {
    if (import.meta.env.DEV) {
      console.debug('[MapPageResolver] map:change', payload, { campaignId });
    }
    if (payload.campaignId === campaignId) {
      setActiveMapId(payload.mapId);
      // Invalidate campaign query so dmUserId / activeMapId reflect the new state
      queryClient.invalidateQueries({ queryKey: ['campaigns', campaignId] });
    }
  }, [campaignId, queryClient]);

  // Handle campaign:players_update — invalidate player list
  const handlePlayersUpdate = useCallback((_payload: CampaignPlayersUpdatePayload) => {
    if (import.meta.env.DEV) {
      console.debug('[MapPageResolver] campaign:players_update', _payload);
    }
    queryClient.invalidateQueries({ queryKey: ['campaigns', campaignId] });
  }, [campaignId, queryClient]);

  // ── Campaign-room socket connection (always active, even before a map is set) ──
  //
  // This ensures that `map:change` broadcasts from the DM reach the client even
  // when no active map is set yet (e.g. player is on NoActiveMapScreen).
  // The singleton socket means this does NOT create a duplicate WS connection —
  // it only joins the campaign room and registers the campaign-level handlers.
  // When MapPageInner is also mounted it registers the same handlers on the
  // same socket; both are idempotent and safe (they call the same callbacks).
  useMapSocket({
    campaignId,
    mapId: null,
    onMapChange: handleMapChange,
    onPlayersUpdate: handlePlayersUpdate,
  });

  // While campaign is loading show spinner
  if (campaignQuery.isLoading) return <LoadingScreen />;

  // No active map on session route — show friendly message / DM map selector
  if (!activeMapId) {
    return (
      <NoActiveMapScreen
        campaignId={campaignId}
        isDm={isDm}
        onSelectMap={(mapId) => setActiveMapId(mapId)}
      />
    );
  }

  // Key on mapId forces a full unmount+remount of MapPageInner whenever the
  // active map changes.  This resets ALL local state (rtTokens, chatMessages,
  // selectedTokenId, initiativeList) cleanly without explicit imperative resets,
  // and ensures the socket properly leaves the old map room and joins the new one.
  return (
    <MapPageInner
      key={activeMapId}
      campaignId={campaignId}
      mapId={activeMapId}
      userId={userId}
      username={username}
      isDmOverride={isDm}
      onMapChange={handleMapChange}
      onPlayersUpdate={handlePlayersUpdate}
      onActiveMapChange={setActiveMapId}
    />
  );
}

// ── Inner component (params guaranteed non-null) ───────────────────────────
//
// Split into a separate component so that all hooks receive stable,
// non-nullable campaignId / mapId without relying on non-null assertions.

interface MapPageInnerProps {
  campaignId: string;
  mapId: string;
  userId: string | undefined;
  username: string;
  /** Whether the current user is the DM (pre-resolved in the resolver). */
  isDmOverride: boolean;
  /** Called when the server broadcasts a map:change event. */
  onMapChange: (payload: MapChangePayload) => void;
  /** Called when the server broadcasts a campaign:players_update event. */
  onPlayersUpdate: (payload: CampaignPlayersUpdatePayload) => void;
  /** Called when the DM changes the active map via the top bar selector. */
  onActiveMapChange: (mapId: string | null) => void;
}

function MapPageInner({
  campaignId,
  mapId,
  userId,
  username,
  isDmOverride,
  onMapChange,
  onPlayersUpdate,
  onActiveMapChange,
}: MapPageInnerProps) {
  // ── HTTP data ─────────────────────────────────────────────────────────────

  const { data, isLoading, error } = useMapDetail(campaignId, mapId);
  const moveTokenMutation = useMoveToken(campaignId, mapId);
  const createTokenMutation = useCreateToken(campaignId, mapId);
  const deleteTokenMutation = useDeleteToken(campaignId, mapId);
  const updateTokenMutation = useUpdateToken(campaignId, mapId);
  const updateMapMutation = useUpdateMap(campaignId, mapId);

  // Maps list — needed for the DM map selector in the top bar
  const mapsQuery = useMaps(campaignId);
  const maps = mapsQuery.data ?? [];

  // ── Realtime token state ───────────────────────────────────────────────────
  //
  // `rtTokens`:
  //   - null  → socket hasn't sent map:state yet; fall back to HTTP tokens
  //   - array → socket has hydrated; this is the single source of truth
  //
  // We use a ref alongside state for the reconciliation callbacks so they can
  // read the latest value without stale closures in the socket event handlers.

  const [rtTokens, setRtTokens] = useState<MapToken[] | null>(null);
  const rtTokensRef = useRef<MapToken[] | null>(null);

  // Keep ref in sync with state
  useEffect(() => {
    rtTokensRef.current = rtTokens;
  }, [rtTokens]);

  // Seed rtTokens from HTTP data the first time it arrives (before socket joins)
  // This ensures the canvas renders tokens immediately without waiting for WS.
  useEffect(() => {
    if (data?.tokens && rtTokensRef.current === null) {
      setRtTokens(data.tokens);
    }
  }, [data?.tokens]);

  // When the active map changes (DM switches maps), reset rt tokens so the
  // new map's socket state takes over.
  const prevMapIdRef = useRef(mapId);
  useEffect(() => {
    if (prevMapIdRef.current !== mapId) {
      setRtTokens(null);
      prevMapIdRef.current = mapId;
    }
  }, [mapId]);

  // ── Socket event handlers ─────────────────────────────────────────────────

  /**
   * map:state — authoritative full-state sent by server on join/reconnect.
   * Replaces the entire token list.
   */
  const handleMapState = useCallback((payload: MapStatePayload) => {
    setRtTokens(payload.tokens);
  }, []);

  /**
   * token:move — incremental position update broadcast to all clients.
   * Patches only the moved token's (x, y); leaves everything else intact.
   */
  const handleRtTokenMove = useCallback((payload: TokenMovePayload) => {
    setRtTokens((prev) => {
      if (!prev) return prev;
      return prev.map((t) =>
        t.id === payload.tokenId ? { ...t, x: payload.x, y: payload.y } : t,
      );
    });
  }, []);

  /**
   * token:create — a new token was placed on the map (DM action).
   */
  const handleRtTokenCreate = useCallback((payload: TokenCreatePayload) => {
    setRtTokens((prev) => {
      if (!prev) return [payload.token];
      // Avoid duplicates in case of network retry / double-emit
      const exists = prev.some((t) => t.id === payload.token.id);
      if (exists) return prev;
      return [...prev, payload.token];
    });
  }, []);

  /**
   * token:update — token properties changed (visibility, label, conditions, etc.)
   */
  const handleRtTokenUpdate = useCallback((payload: TokenUpdatePayload) => {
    setRtTokens((prev) => {
      if (!prev) return prev;
      return prev.map((t) =>
        t.id === payload.tokenId ? { ...t, ...payload.changes } : t,
      );
    });
  }, []);

  /**
   * token:delete — token was removed from the map.
   */
  const handleRtTokenDelete = useCallback((payload: TokenDeletePayload) => {
    setRtTokens((prev) => {
      if (!prev) return prev;
      return prev.filter((t) => t.id !== payload.tokenId);
    });
  }, []);

  // ── Chat / dice realtime state ────────────────────────────────────────────
  //
  // All messages are sourced from the server (authoritative); the array is
  // append-only within a session and is reset on mount.  Local optimistic
  // messages in ChatWidget are disabled when these handlers are wired.

  const [chatMessages, setChatMessages] = useState<SessionChatMessage[]>([]);

  /**
   * chat:message — a text/emote/system message broadcast to the campaign room.
   * Maps the server `ChatMessage` → local `SessionChatMessage`.
   */
  const handleChatMessage = useCallback((payload: ChatMessageBroadcast) => {
    if (import.meta.env.DEV) {
      console.debug('[MapPageInner] chat:message', payload.message.content, { mapId });
    }
    const { message } = payload;
    // Map server ChatMessageType to local SessionChatMessage type
    let localType: SessionChatMessage['type'] = 'ooc';
    if (message.type === 'system') localType = 'system';
    else if (message.type === 'emote') localType = 'ic';
    // 'text' | 'whisper' → 'ooc' (out-of-character) as default

    const sessionMsg: SessionChatMessage = {
      id: message.id,
      author: message.username,
      timestamp: message.createdAt,
      content: message.content,
      type: localType,
    };
    setChatMessages((prev) => {
      // Idempotency guard — server may echo to both campaign room and whisper targets
      if (prev.some((m) => m.id === sessionMsg.id)) return prev;
      return [...prev, sessionMsg];
    });
  }, []);

  /**
   * dice:roll — the server evaluated an expression and broadcasts the result.
   * Maps `DiceRollBroadcast` → local `SessionChatMessage` with `rollDetails`.
   */
  const handleDiceRoll = useCallback((payload: DiceRollBroadcast) => {
    const { message, roll } = payload;
    // Flatten dice groups: combine all individual die results across groups
    const rolls = roll.dice.flatMap((g) => g.results);
    const sessionMsg: SessionChatMessage = {
      id: message.id,
      author: message.username,
      timestamp: message.createdAt,
      content: message.content,
      type: 'roll',
      rollDetails: {
        notation: roll.expression,
        rolls,
        total: roll.total,
        modifier: roll.modifier,
      },
    };
    setChatMessages((prev) => {
      if (prev.some((m) => m.id === sessionMsg.id)) return prev;
      return [...prev, sessionMsg];
    });
  }, []);

  // ── Wire up the socket ────────────────────────────────────────────────────

  const { emitTokenMove, emitChatMessage, emitDiceRoll, emitMapChange } = useMapSocket({
    campaignId,
    mapId,
    onMapState: handleMapState,
    onTokenMove: handleRtTokenMove,
    onTokenCreate: handleRtTokenCreate,
    onTokenUpdate: handleRtTokenUpdate,
    onTokenDelete: handleRtTokenDelete,
    onChatMessage: handleChatMessage,
    onDiceRoll: handleDiceRoll,
    onMapChange,
    onPlayersUpdate,
  });

  // ── Chat / dice action handlers ───────────────────────────────────────────

  /**
   * Called by ChatWidget when the user sends a text message.
   * Emits the message to the server; authoritative echo lands via handleChatMessage.
   */
  const handleSendChatMessage = useCallback(
    (content: string) => {
      emitChatMessage(content, 'text');
    },
    [emitChatMessage],
  );

  /**
   * Called by ChatWidget when the user rolls dice.
   * Sends the notation expression to the server for authoritative evaluation;
   * result arrives via handleDiceRoll.
   */
  const handleChatRoll = useCallback(
    (msg: SessionChatMessage) => {
      if (!msg.rollDetails) return;
      emitDiceRoll(msg.rollDetails.notation);
    },
    [emitDiceRoll],
  );

  // ── DM map change handler ─────────────────────────────────────────────────

  /**
   * Called by SessionTopBar when the DM selects a different map.
   * Emits map:change which the server persists and broadcasts back to all
   * campaign room members, causing their activeMapId state to update.
   */
  const handleDmMapChange = useCallback(
    (newMapId: string | null) => {
      emitMapChange(newMapId);
      // Optimistic local update so the DM sees the map switch immediately
      // without waiting for the server round-trip.
      onActiveMapChange(newMapId);
    },
    [emitMapChange, onActiveMapChange],
  );

  // ── Derived token list for the canvas ─────────────────────────────────────
  //
  // Priority: rtTokens (from socket) > data.tokens (from HTTP initial load)
  // rtTokens is seeded from HTTP data above, so after first render this is
  // always the socket-maintained list.

  const tokens: CanvasToken[] = (rtTokens ?? data?.tokens ?? []).map(toCanvasToken);

  // ── Session state (campaign info, party list, initiative) ─────────────────

  const { session, party, initiative } = useSessionData({
    campaignId,
    mapId,
    map: data?.map ?? null,
    tokens,
  });

  // ── Player token identification via campaign_players.characterId ──────────
  //
  // The campaign query is already cached from MapPageResolver, so this re-use
  // does NOT trigger an additional network request.
  // We find the current user's player record and match their assigned character
  // to the correct token — much more precise than "first character token".

  const campaignQuery = useCampaign(campaignId);
  const myPlayer = !isDmOverride && userId
    ? (campaignQuery.data?.players ?? []).find((p) => p.userId === userId)
    : undefined;
  const myCharacterId = myPlayer?.characterId ?? null;

  const playerToken = !session.isDm && myCharacterId
    ? tokens.find((t) => t.characterId === myCharacterId)
    : !session.isDm && userId
      // Fallback: first character token (handles case where character wasn't assigned)
      ? tokens.find((t) => t.tokenType === 'character' && t.characterId !== null)
      : undefined;
  const playerTokenId = playerToken?.id;

  // ── Canvas interaction handlers ───────────────────────────────────────────

  const [selectedTokenId, setSelectedTokenId] = useState<string | null>(null);

  /**
   * Called by TokenLayer when the player finishes dragging their token.
   *
   * Flow:
   *  1. Optimistic update — patch rtTokens immediately so the canvas doesn't
   *     snap back while waiting for the WS round-trip.
   *  2. Socket emit  — server persists + broadcasts to all clients.
   *  3. HTTP mutation — persistence fallback; does NOT invalidate the query
   *     cache (see useMoveToken in useMaps.ts).
   */
  const handleCanvasTokenMove = useCallback(
    (tokenId: string, x: number, y: number) => {
      // 1. Optimistic update
      setRtTokens((prev) => {
        if (!prev) return prev;
        return prev.map((t) => (t.id === tokenId ? { ...t, x, y } : t));
      });

      // 2. Socket emit (server will re-broadcast to all clients, including us)
      emitTokenMove(tokenId, x, y);

      // 3. HTTP persistence fallback
      moveTokenMutation.mutate({ tokenId, x, y });
    },
    [emitTokenMove, moveTokenMutation],
  );

  const handleTokenSelect = useCallback((id: string | null) => {
    setSelectedTokenId(id);
  }, []);

  /**
   * Called by DmTokenEditPanel when the DM edits token properties.
   *
   * Flow:
   *  1. Optimistic update — patch rtTokens immediately so the canvas reflects
   *     the change without waiting for the HTTP round-trip.
   *  2. HTTP mutation — persists the change to the server.  The server will
   *     broadcast a token:update event that patches rtTokens again (idempotent).
   */
  const handleUpdateToken = useCallback(
    (tokenId: string, input: UpdateTokenInput) => {
      // 1. Optimistic update
      setRtTokens((prev) => {
        if (!prev) return prev;
        return prev.map((t) =>
          t.id === tokenId ? { ...t, ...input } : t,
        );
      });

      // 2. HTTP persistence
      updateTokenMutation.mutate({ tokenId, input });
    },
    [updateTokenMutation],
  );

  // Derive the selected token object for the edit panel
  const selectedToken = selectedTokenId
    ? tokens.find((t) => t.id === selectedTokenId) ?? null
    : null;

  // ── DM toolbar ────────────────────────────────────────────────────────────
  //
  // The 'grid' tool acts as a toggle for the DmGridPanel — selecting it opens
  // the panel, re-selecting it (or cancelling) closes it.

  const [activeTool, setActiveTool] = useState<DmTool>('select');

  // ── DM grid settings panel ────────────────────────────────────────────────
  //
  // `gridPreview` — local override values while the panel is open;
  //                 drives MapCanvas in real-time without persisting.
  //                 null means "use values from map object directly".
  //
  // The panel is open whenever activeTool === 'grid'.

  const gridPanelOpen = activeTool === 'grid';
  const [gridPreview, setGridPreview] = useState<GridPreviewState | null>(null);

  // When the DM switches away from the 'grid' tool, clear the preview so the
  // canvas reverts to persisted values without requiring an explicit Cancel.
  useEffect(() => {
    if (activeTool !== 'grid') {
      setGridPreview(null);
    }
  }, [activeTool]);

  const handleToolChange = useCallback((tool: DmTool) => {
    // Selecting 'grid' again while open closes the panel (toggle behaviour)
    if (tool === 'grid' && activeTool === 'grid') {
      setActiveTool('select');
    } else {
      setActiveTool(tool);
    }
  }, [activeTool]);


  const handleGridPreview = useCallback((values: GridPreviewState) => {
    setGridPreview(values);
  }, []);

  const handleGridApply = useCallback(
    (values: GridPreviewState) => {
      updateMapMutation.mutate(
        {
          gridCellPx: values.gridCellPx,
          gridOffsetX: values.gridOffsetX,
          gridOffsetY: values.gridOffsetY,
        },
        {
          onSuccess: () => {
            // Clear preview and close grid panel
            setGridPreview(null);
            setActiveTool('select');
          },
        },
      );
    },
    [updateMapMutation],
  );

  const handleGridCancel = useCallback(() => {
    setGridPreview(null);
    setActiveTool('select');
  }, []);

  // ── Initiative turn management ────────────────────────────────────────────
  //
  // `initiative` from useSessionData is recomputed whenever `tokens` changes.
  // We maintain `initiativeList` as a local copy for client-side turn advancement
  // (Next Turn button). When `initiative` changes (new tokens added/removed),
  // we sync the local list — but preserve active-turn state by matching IDs.

  const [initiativeList, setInitiativeList] = useState<InitiativeEntry[]>(initiative);

  // Sync initiative list when server tokens change (new join / token added)
  useEffect(() => {
    if (initiative.length === 0) {
      setInitiativeList([]);
      return;
    }
    setInitiativeList((prev) => {
      // If the set of IDs changed, rebuild from new initiative data
      const prevIds = new Set(prev.map((e) => e.id));
      const newIds = new Set(initiative.map((e) => e.id));
      const sameIds =
        prevIds.size === newIds.size && [...prevIds].every((id) => newIds.has(id));
      if (sameIds) return prev; // IDs unchanged — keep local active state

      // IDs changed: rebuild, carrying forward active mark if the active entry still exists
      const activeId = prev.find((e) => e.isActive)?.id;
      return initiative.map((e) => ({
        ...e,
        isActive: activeId ? e.id === activeId : e.isActive,
      }));
    });
  }, [initiative]);

  const handleNextTurn = useCallback(() => {
    setInitiativeList((prev) => {
      if (prev.length === 0) return prev;
      const activeIdx = prev.findIndex((e) => e.isActive);
      const nextIdx = (activeIdx + 1) % prev.length;
      return prev.map((e, i) => ({ ...e, isActive: i === nextIdx }));
    });
  }, []);

  // ── Overlay panel visibility ──────────────────────────────────────────────
  //
  // Open panel set — any combination may be open simultaneously.
  // Default: party is open at session start.
  // Chat is now managed by the always-rendered ChatWidget (bottom-right widget).

  const [openPanels, setOpenPanels] = useState<Set<OverlayPanelId>>(
    () => new Set<OverlayPanelId>(['party']),
  );

  const handleTogglePanel = useCallback((id: OverlayPanelId) => {
    // 'grid' dock button maps to the DmToolbar grid tool — toggle it separately
    if (id === 'grid') {
      handleToolChange('grid');
      return;
    }
    setOpenPanels((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, [handleToolChange]);

  const handleClosePanel = useCallback((id: OverlayPanelId) => {
    setOpenPanels((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  }, []);

  // Keep the dock's 'grid' button state in sync with the DmToolbar's activeTool.
  // This ensures the ⊞ Grid dock button is highlighted when grid editing is active,
  // and the grid panel in openPanels accurately reflects the toolbar state.
  useEffect(() => {
    setOpenPanels((prev) => {
      const shouldHaveGrid = activeTool === 'grid';
      const hasGrid = prev.has('grid');
      if (shouldHaveGrid === hasGrid) return prev;
      const next = new Set(prev);
      if (shouldHaveGrid) next.add('grid');
      else next.delete('grid');
      return next;
    });
  }, [activeTool]);

  // ── Active character selection — drives the RightPanel sheet ─────────────
  //
  // `activeCharacterId`:
  //   - Players: initialised to their own character ID; persists across token
  //     deselection; clicking own token resets to own character.
  //   - DM: null by default; set when DM clicks a canvas token (with characterId)
  //     or a party member row.
  //
  // This replaces the old `selectedPartyMemberId` / `selectedPartyToken` pattern
  // which incorrectly tried to look up tokens by userId.

  const [activeCharacterId, setActiveCharacterId] = useState<string | null>(
    // Players start with their own character pre-selected
    !isDmOverride ? (myCharacterId ?? null) : null,
  );

  // When myCharacterId becomes available (e.g. after campaign data loads) and
  // no explicit selection has been made yet, auto-select own character for players.
  useEffect(() => {
    if (!isDmOverride && myCharacterId && activeCharacterId === null) {
      setActiveCharacterId(myCharacterId);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDmOverride, myCharacterId]);

  // React to canvas token selection changes.
  //
  // `selectedTokenId` is set by `handleTokenSelect` (PixiJS TokenLayer click).
  // We drive `activeCharacterId` and optionally open the sheet panel here so
  // the effect has access to the already-initialised `setActiveCharacterId`.
  //
  // DM: any token with a characterId → load that character, open sheet panel
  // Player: own token → revert to own character; other character token → load it
  useEffect(() => {
    if (selectedTokenId === null) {
      // Deselect: players revert to their own character, DM clears selection
      if (!isDmOverride && myCharacterId) {
        setActiveCharacterId(myCharacterId);
      } else if (isDmOverride) {
        // DM: keep current selection on deselect (don't clear sheet)
      }
      return;
    }

    const clickedToken = tokens.find((t) => t.id === selectedTokenId);
    if (!clickedToken) return;

    const charId = clickedToken.characterId ?? null;

    if (isDmOverride) {
      // DM: load character sheet if token has one, open sheet panel
      if (charId) {
        setActiveCharacterId(charId);
        setOpenPanels((prev) => {
          const next = new Set(prev);
          next.add('sheet');
          return next;
        });
      }
    } else {
      // Player: own token → reset to own character; other character token → view their sheet
      if (selectedTokenId === playerTokenId) {
        setActiveCharacterId(myCharacterId);
      } else if (charId) {
        setActiveCharacterId(charId);
        setOpenPanels((prev) => {
          const next = new Set(prev);
          next.add('sheet');
          return next;
        });
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTokenId]);

  const characterQuery = useSelectedCharacter(activeCharacterId);
  const characterData = characterQuery.data;

  // When a party member row is clicked (party panel), load their character sheet.
  // Must be defined before early returns to maintain hook call order.
  const handleSelectPartyMember = useCallback(
    (userId: string) => {
      // Find the party member to get their characterId
      const member = party.find((m) => m.id === userId);
      const charId = member?.characterId ?? null;
      if (charId) {
        setActiveCharacterId(charId);
        // Automatically open the character sheet panel
        setOpenPanels((prev) => {
          const next = new Set(prev);
          next.add('sheet');
          return next;
        });
      }
    },
    [party],
  );

  // The party panel highlights the member whose character matches activeCharacterId.
  // We derive the userId back from activeCharacterId so the highlight stays in sync
  // regardless of whether the selection came from a canvas click or party row click.
  const selectedPartyMemberId = activeCharacterId
    ? (party.find((m) => m.characterId === activeCharacterId)?.id ?? null)
    : null;

  // ── Render states ─────────────────────────────────────────────────────────

  if (isLoading) return <LoadingScreen />;
  if (error || !data) return <ErrorScreen campaignId={campaignId} />;

  const { map } = data;
  const isDev = import.meta.env.DEV;

  // If the DM has an unsaved grid preview, overlay those values for real-time canvas feedback.
  const effectiveMap = gridPreview
    ? { ...map, ...gridPreview }
    : map;

  // Players only see visible tokens; DM sees all tokens (invisible ones rendered
  // at reduced opacity inside TokenSprite).
  const canvasTokens = session.isDm
    ? tokens
    : tokens.filter((t) => t.visible !== false);

  return (
    <div
      className="relative h-screen w-screen overflow-hidden bg-[var(--color-bg)]"
      style={{ fontFamily: 'Inter, system-ui, -apple-system, sans-serif' }}
    >
      {/* ── PixiJS canvas — full viewport surface ─────────────────────────
          The canvas is the primary surface. All other UI elements are
          absolutely-positioned overlays layered on top of it.
      ──────────────────────────────────────────────────────────────────── */}
      <MapCanvas
        map={effectiveMap}
        tokens={canvasTokens}
        playerTokenId={playerTokenId}
        isDm={session.isDm}
        onTokenMove={handleCanvasTokenMove}
        onTokenSelect={handleTokenSelect}
        debug={isDev}
      />

      {/* ── Top bar overlay (z-20) ────────────────────────────────────── */}
      <SessionTopBar
        session={session}
        maps={isDmOverride ? maps : undefined}
        onMapChange={isDmOverride ? handleDmMapChange : undefined}
      />

      {/* ── DM tool overlays (z-10) ──────────────────────────────────────
          All DM-only controls float over the canvas without affecting layout.
          • DmToolbar   — right-edge vertical tool palette
          • DmTokenPanel — top-left token spawning panel
          • DmTokenEditPanel — token property editor (on selection)
          • DmGridPanel  — grid calibration (when grid tool is active)
      ──────────────────────────────────────────────────────────────────── */}
      {session.isDm && (
        <>
          {/* Right-side vertical tool palette */}
          <DmToolbar activeTool={activeTool} onToolChange={handleToolChange} />

          {/* Token placement panel — visible when 'tokens' dock button is active */}
          {openPanels.has('tokens') && (
            <DmTokenPanel
              players={campaignQuery.data?.players ?? []}
              tokens={tokens}
              onCreateToken={(input) => createTokenMutation.mutate(input)}
              onRemoveToken={(tokenId) => deleteTokenMutation.mutate(tokenId)}
              isCreating={createTokenMutation.isPending}
            />
          )}

          {/* Token edit panel — appears when a token is selected */}
          <DmTokenEditPanel
            token={selectedToken}
            onUpdateToken={handleUpdateToken}
            isSaving={updateTokenMutation.isPending}
            onClose={() => setSelectedTokenId(null)}
          />

          {/* Grid settings panel — opens when the ⊞ Grid tool is active */}
          {gridPanelOpen && (
            <DmGridPanel
              map={map}
              onPreview={handleGridPreview}
              onApply={handleGridApply}
              onCancel={handleGridCancel}
              isSaving={updateMapMutation.isPending}
            />
          )}
        </>
      )}

      {/* ── Floating overlay panels (z-30) ────────────────────────────────
          Each panel is independently open/closable, draggable, and mounted
          only when its ID is present in the openPanels set.
      ──────────────────────────────────────────────────────────────────── */}

      {/* Party list + initiative */}
      {openPanels.has('party') && (
        <PartyPanel
          party={party}
          initiative={initiativeList}
          selectedMemberId={selectedPartyMemberId}
          onSelectMember={handleSelectPartyMember}
          onNextTurn={handleNextTurn}
          isDm={session.isDm}
          onClose={() => handleClosePanel('party')}
        />
      )}

      {/* Character sheet / inventory / spells */}
      {openPanels.has('sheet') && (
        <RightPanel
          character={characterData?.character}
          abilityScores={characterData?.abilityScores}
          classes={characterData?.classes}
          isDm={session.isDm}
          onClose={() => handleClosePanel('sheet')}
        />
      )}

      {/* DM map switcher panel */}
      {session.isDm && openPanels.has('maps') && (
        <FloatingPanel
          title="Maps"
          icon="🗺"
          width={240}
          defaultPosition={{ x: Math.max(20, (typeof window !== 'undefined' ? window.innerWidth : 800) / 2 - 120), y: 60 }}
          onClose={() => handleClosePanel('maps')}
        >
          <div className="flex flex-col gap-2 p-3">
            <p className="text-[10px] text-[var(--color-text-muted)]">Select active map:</p>
            {maps.length === 0 ? (
              <p className="text-xs text-[var(--color-text-muted)]">No maps available.</p>
            ) : (
              maps.map((m) => (
                <button
                  key={m.id}
                  onClick={() => {
                    handleDmMapChange(m.id);
                    handleClosePanel('maps');
                  }}
                  className={`w-full rounded-md border px-3 py-1.5 text-left text-xs transition ${
                    m.id === session.mapId
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary)] bg-opacity-10 font-semibold text-[var(--color-primary)]'
                      : 'border-[var(--color-border)] hover:bg-[var(--color-surface-alt)]'
                  }`}
                >
                  {m.id === session.mapId && '▶ '}{m.name}
                </button>
              ))
            )}
          </div>
        </FloatingPanel>
      )}

      {/* Chat widget — always rendered; manages its own open/close state */}
      <ChatWidget
        messages={chatMessages}
        currentUser={username}
        onSendMessage={handleSendChatMessage}
        onRoll={handleChatRoll}
      />

      {/* ── Token info overlay — shown for the selected token (z-20) ──── */}
      {selectedTokenId && (() => {
        const tok = tokens.find((t) => t.id === selectedTokenId);
        return tok ? (
          <div className="absolute bottom-14 left-1/2 z-20 -translate-x-1/2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] bg-opacity-95 px-4 py-2 text-xs shadow-xl">
            <span className="font-semibold text-[var(--color-primary)]">{tok.label}</span>
            {session.isDm && (
              <span className="ml-2 text-[var(--color-text-muted)]">
                ({tok.x}, {tok.y})
              </span>
            )}
            {tok.hp && (
              <span className="ml-2 text-green-400">
                HP {tok.hp.current}/{tok.hp.max}
              </span>
            )}
          </div>
        ) : null;
      })()}

      {/* ── Map info bar — bottom-right corner (z-10) ─────────────────── */}
      <div className="absolute bottom-14 right-3 z-10 flex items-center gap-3 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] bg-opacity-90 px-3 py-1.5 text-[10px] text-[var(--color-text-muted)]">
        {session.isDm ? (
          /* DM: full grid diagnostics */
          <>
            <span className="font-medium text-amber-400 opacity-70">DM</span>
            <span>{effectiveMap.gridWidth}×{effectiveMap.gridHeight}</span>
            <span>cell {effectiveMap.gridCellPx}px</span>
            {(effectiveMap.gridOffsetX || effectiveMap.gridOffsetY) ? (
              <span>offset ({effectiveMap.gridOffsetX},{effectiveMap.gridOffsetY})</span>
            ) : null}
            <span>{tokens.length} token{tokens.length !== 1 ? 's' : ''}</span>
            {gridPanelOpen && (
              <span className="text-amber-400">● Grid editing</span>
            )}
          </>
        ) : (
          /* Player: simple hints only */
          <>
            <span className="hidden sm:inline">Scroll=zoom · RMB=pan</span>
            {playerTokenId && (
              <span className="text-green-400">● Your token</span>
            )}
          </>
        )}
      </div>

      {/* ── Bottom dock — panel toggle toolbar (z-30) ─────────────────── */}
      <SessionDock
        openPanels={openPanels}
        onTogglePanel={handleTogglePanel}
        isDm={session.isDm}
        mapName={session.mapName}
      />
    </div>
  );
}
