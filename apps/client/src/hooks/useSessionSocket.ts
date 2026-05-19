/// <reference types="vite/client" />
// ---------------------------------------------------------------------------
// useSessionSocket — single authoritative socket hook for map/session pages
//
// Design:
//  • Writes to sessionStore directly — no callback props needed
//  • Only ONE instance should exist at a time (in the topmost session component)
//  • Handles map:change internally: leaves old map room, joins new map room,
//    clears rtTokens, and updates sessionStore.activeMapId
//  • Wires presence:update and error events
//  • Returns only emit helpers — consumers read state from sessionStore
//
// Usage:
//   const { emitTokenMove, emitChatMessage, emitDiceRoll, emitMapChange } =
//     useSessionSocket({ campaignId, mapId });
//
// Reading state:
//   const rtTokens = useSessionStore((s) => s.rtTokens);
//   const chatMessages = useSessionStore((s) => s.chatMessages);
// ---------------------------------------------------------------------------

import { useEffect, useRef, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../stores/authStore';
import { useSessionStore } from '../stores/sessionStore';
import { useDice3DStore } from '../stores/dice3dStore';
import type {
  ServerToClientEvents,
  ClientToServerEvents,
  MapStatePayload,
  TokenMovePayload,
  TokenCreatePayload,
  TokenUpdatePayload,
  TokenDeletePayload,
  // Fog payloads
  FogCreatePayload,
  FogUpdatePayload,
  FogDeletePayload,
  // Wall payloads
  WallCreatePayload,
  WallUpdatePayload,
  WallDeletePayload,
  // Light payloads
  LightCreatePayload,
  LightUpdatePayload,
  LightDeletePayload,
  // Terrain payloads
  TerrainCreatePayload,
  TerrainUpdatePayload,
  TerrainDeletePayload,
  // Input types for DM emit helpers
  FogRegion,
  Wall,
  LightSource,
  TerrainZone,
  ChatMessageBroadcast,
  DiceRollAckPayload,
  DiceRollChatBroadcast,
  MapChangePayload,
  CampaignPlayersUpdatePayload,
  PresenceUpdatePayload,
  WsErrorPayload,
  InitiativeUpdatePayload,
  InitiativeEntryPayload,
  CombatStartedPayload,
  CombatEndedPayload,
  MapPingBroadcast,
  TokenHpBroadcastPayload,
  TokenHpEntry,
  SessionStartedPayload,
  SessionEndedPayload,
  ShopOpenedPayload,
  ShopClosedPayload,
  ShopUpdatedPayload,
  ShopPurchaseSuccessPayload,
  ContentImportStartedPayload,
  ContentImportCompletedPayload,
  ContentSourceRemovedPayload,
  ContentOverrideUpdatedPayload,
} from '@nomenomen/shared';
import type { SessionChatMessage } from '../components/session/types';

function debugSessionSocket(stage: string, details: Record<string, unknown>): void {
  if (!import.meta.env.DEV) return;
  console.debug(`[useSessionSocket] ${stage}`, details);
}

// Re-export WS_EVENTS for consumers.
export { WS_EVENTS } from '@nomenomen/shared';

type AppSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export interface UseSessionSocketOptions {
  /** The campaign to join on connect. */
  campaignId: string;
  /**
   * The specific map room to join.
   * Pass null to stay in the campaign room only (e.g. lobby mode).
   * Changes to this value emit map:leave / map:join automatically.
   */
  mapId: string | null;
  /**
   * Optional callback invoked when the server sends dice:roll_ack to this client.
   * Receives the authoritative total from the server roll (d20 + modifier already applied).
   * Use this to update game state (e.g. initiative) based on the server-authoritative result.
   */
  onDiceRollAck?: (total: number, expression: string) => void;
  /**
   * Called when the server broadcasts a map ping from any user.
   * The canvas should display an animated ping at the given world-pixel position.
   */
  onMapPing?: (payload: MapPingBroadcast) => void;
}

// ── Singleton socket ─────────────────────────────────────────────────────────
// One socket per browser tab; shared across all hook instances that may exist.
// Only useSessionSocket (one instance) should use this; other hooks should read
// from sessionStore instead of creating competing socket listeners.

let _socket: AppSocket | null = null;
let _socketToken: string | null = null;

/**
 * Monotonically increasing counter bumped every time joinRooms() is called.
 * The deferred campaign:leave in the cleanup function captures the counter
 * value at cleanup time; when the microtask fires it compares against the
 * current value.  If they differ, a NEW mount has already called joinRooms()
 * and the stale leave must be suppressed — otherwise it would remove the
 * socket from the campaign room that the new mount just joined.
 *
 * This fixes the CampaignPage→MapPage navigation race where the lobby
 * useSessionSocket cleanup defers a campaign:leave that arrives at the
 * server AFTER the session page's campaign:join.
 */
let _joinEpoch = 0;

export function getOrCreateSocket(token: string): AppSocket {
  // If the socket exists AND was created with the same token, reuse it
  // regardless of connected state (it may be mid-handshake or reconnecting).
  // This prevents a StrictMode double-invoke cleanup from destroying a socket
  // that hasn't finished its initial handshake yet.
  if (_socket && _socketToken === token) return _socket;

  // Token changed (e.g. re-login) or no socket yet — discard any stale socket
  // and create a fresh one with the new auth credentials.
  if (_socket) {
    _socket.disconnect();
    _socket = null;
    _socketToken = null;
  }

  const WS_URL = import.meta.env.VITE_WS_URL ?? window.location.origin;

  _socket = io(WS_URL, {
    auth: { token },
    path: '/socket.io',
    // WebSocket-only: skip HTTP long-polling entirely.  Polling fallback
    // causes ping timeouts when multiple simultaneous broadcasts (e.g.
    // session:started → all lobby clients) overwhelm a polling client's
    // HTTP request queue and prevent it from responding to engine pings.
    transports: ['websocket'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 10_000,
  }) as AppSocket;

  _socketToken = token;
  return _socket;
}

// ── Hook ─────────────────────────────────────────────────────────────────────

export function useSessionSocket({
  campaignId,
  mapId,
  onDiceRollAck,
  onMapPing,
}: UseSessionSocketOptions) {
  const accessToken = useAuthStore((s) => s.accessToken);
  const queryClient = useQueryClient();
  const socketRef = useRef<AppSocket | null>(null);
  const queryClientRef = useRef(queryClient);
  useEffect(() => {
    queryClientRef.current = queryClient;
  }, [queryClient]);

  // Stable refs for room IDs — avoid re-running the main effect on every ID change;
  // the secondary mapId-change effect handles room transitions.
  const campaignIdRef = useRef(campaignId);
  const mapIdRef = useRef(mapId);

  // Stable ref for onDiceRollAck so we don't need it in the effect's dep array
  const onDiceRollAckRef = useRef(onDiceRollAck);
  useEffect(() => {
    onDiceRollAckRef.current = onDiceRollAck;
  }, [onDiceRollAck]);

  // Stable ref for onMapPing
  const onMapPingRef = useRef(onMapPing);
  useEffect(() => {
    onMapPingRef.current = onMapPing;
  }, [onMapPing]);

  useEffect(() => {
    campaignIdRef.current = campaignId;
  }, [campaignId]);
  useEffect(() => {
    mapIdRef.current = mapId;
  }, [mapId]);

  // ── Stable store accessor refs ────────────────────────────────────────────
  // We use store action refs so the event handlers can call them without
  // triggering re-effects when the store identity is stable.
  const storeRef = useRef(useSessionStore.getState());
  useEffect(() => {
    // Keep storeRef in sync — Zustand subscriptions are cheap
    const unsub = useSessionStore.subscribe((state) => {
      storeRef.current = state;
    });
    return unsub;
  }, []);

  // ── Socket lifecycle ───────────────────────────────────────────────────────

  // Track whether this effect is still the "live" mount (vs a StrictMode
  // cleanup that fires immediately before the re-mount).  When the cleanup
  // runs while `isLive` is still true inside the closure (which it always is),
  // we check a separate ref that is set to false only when we know the cleanup
  // is a true unmount (i.e., not immediately followed by a re-mount).
  //
  // Practical effect: we use a short-lived flag to avoid emitting campaign:leave
  // during the StrictMode double-invoke, which would remove the socket from the
  // campaign room on the server right before the re-mount tries to rejoin.
  const isMountedRef = useRef(false);
  // Tracks whether the socket has ever successfully connected during this mount.
  // Used to distinguish the initial connect from subsequent reconnects so we
  // can inject a "Reconnected" system message without showing it on first load.
  const hasConnectedRef = useRef(false);

  useEffect(() => {
    if (!accessToken) return;

    const socket = getOrCreateSocket(accessToken);
    socketRef.current = socket;

    // Mark this as the live mount.  The cleanup will clear this flag but we
    // use a timeout to distinguish StrictMode cleanup (immediate) from a real
    // unmount (no re-mount follows within one microtask).
    isMountedRef.current = true;

    // ── Room-join helper — fired on every connect / reconnect ──────────────
    function joinRooms() {
      // Bump the join epoch so any pending deferred campaign:leave from a
      // previous mount is suppressed (see cleanup function below).
      _joinEpoch++;

      const store = useSessionStore.getState();
      if (import.meta.env.DEV) {
        console.debug('[useSessionSocket] joinRooms', {
          campaignId: campaignIdRef.current,
          mapId: mapIdRef.current,
          socketId: socket.id,
          connected: socket.connected,
          joinEpoch: _joinEpoch,
        });
      }
      store.setConnected(true, socket.id ?? null);
      store.setCampaignJoined(false);
      socket.emit('campaign:join', { campaignId: campaignIdRef.current });
      if (import.meta.env.DEV) {
        console.debug('[useSessionSocket] emit campaign:join', {
          campaignId: campaignIdRef.current,
          socketId: socket.id,
        });
      }
      if (mapIdRef.current) {
        socket.emit('map:join', { mapId: mapIdRef.current });
        if (import.meta.env.DEV) {
          console.debug('[useSessionSocket] emit map:join', {
            campaignId: campaignIdRef.current,
            mapId: mapIdRef.current,
            socketId: socket.id,
          });
        }
      }
    }

    // ── Event handlers (write to sessionStore) ─────────────────────────────

    const handleConnect = () => {
      if (hasConnectedRef.current) {
        // This is a reconnect (not the initial connect). Inject a system message
        // so players know the connection was restored and are aware that messages
        // sent by others during the disconnect are not available.
        useSessionStore.getState().addChatMessage({
          id: `system-reconnect-${Date.now()}`,
          author: '',
          timestamp: new Date().toISOString(),
          content: 'Reconnected to session.',
          type: 'system',
        });
      }
      hasConnectedRef.current = true;
      joinRooms();
    };

    const handleDisconnect = () => {
      // Clear the join flag on disconnect: the next reconnect will need to
      // re-complete the campaign:join handshake before chat is allowed again.
      useSessionStore.getState().setCampaignJoined(false);
      useSessionStore.getState().setConnected(false);
      if (import.meta.env.DEV) {
        console.debug('[useSessionSocket] disconnected');
      }
    };

    const handleMapState = (payload: MapStatePayload) => {
      if (import.meta.env.DEV) {
        console.debug('[useSessionSocket] map:state', {
          mapId: payload.mapId,
          tokenCount: payload.tokens.length,
        });
      }
      useSessionStore.getState().hydrateMapState(payload);
    };

    const handleTokenMove = (payload: TokenMovePayload) => {
      debugSessionSocket('RECV token:move', {
        tokenId: payload.tokenId,
        x: payload.x,
        y: payload.y,
        mapId: payload.mapId,
        socketId: socket.id,
      });
      useSessionStore.getState().patchTokenPosition(payload.tokenId, payload.x, payload.y);
    };

    const handleTokenCreate = (payload: TokenCreatePayload) => {
      debugSessionSocket('RECV token:create', {
        tokenId: payload.token.id,
        label: payload.token.label,
        mapId: payload.mapId,
        socketId: socket.id,
      });
      useSessionStore.getState().addToken(payload.token);
    };

    const handleTokenUpdate = (payload: TokenUpdatePayload) => {
      debugSessionSocket('RECV token:update', {
        tokenId: payload.tokenId,
        changedKeys: Object.keys(payload.changes),
        mapId: payload.mapId,
        socketId: socket.id,
      });
      useSessionStore.getState().patchToken(payload.tokenId, payload.changes);
    };

    const handleTokenDelete = (payload: TokenDeletePayload) => {
      debugSessionSocket('RECV token:delete', {
        tokenId: payload.tokenId,
        mapId: payload.mapId,
        socketId: socket.id,
      });
      useSessionStore.getState().removeToken(payload.tokenId);
    };

    // ── Fog handlers ───────────────────────────────────────────────────────

    const handleFogCreate = (payload: FogCreatePayload) => {
      if (import.meta.env.DEV) {
        const s = useSessionStore.getState();
        console.debug('[useSessionSocket:fog] fog:create', {
          mapId: payload.mapId,
          mapHydrated: s.mapHydrated,
          beforeCount: s.fogRegions.length,
          fogRegionId: payload.fogRegion.id,
        });
      }
      useSessionStore.getState().addFogRegion(payload.fogRegion);
    };

    const handleFogUpdate = (payload: FogUpdatePayload) => {
      if (import.meta.env.DEV) {
        const s = useSessionStore.getState();
        console.debug('[useSessionSocket:fog] fog:update', {
          mapId: payload.mapId,
          mapHydrated: s.mapHydrated,
          currentCount: s.fogRegions.length,
          fogRegionId: payload.fogRegionId,
          changedKeys: Object.keys(payload.changes),
        });
      }
      useSessionStore.getState().patchFogRegion(payload.fogRegionId, payload.changes);
    };

    const handleFogDelete = (payload: FogDeletePayload) => {
      if (import.meta.env.DEV) {
        const s = useSessionStore.getState();
        console.debug('[useSessionSocket:fog] fog:delete', {
          mapId: payload.mapId,
          mapHydrated: s.mapHydrated,
          beforeCount: s.fogRegions.length,
          fogRegionId: payload.fogRegionId,
        });
      }
      useSessionStore.getState().removeFogRegion(payload.fogRegionId);
    };

    // ── Wall handlers ──────────────────────────────────────────────────────

    const handleWallCreate = (payload: WallCreatePayload) => {
      useSessionStore.getState().addWall(payload.wall);
    };

    const handleWallUpdate = (payload: WallUpdatePayload) => {
      useSessionStore.getState().patchWall(payload.wallId, payload.changes);
    };

    const handleWallDelete = (payload: WallDeletePayload) => {
      useSessionStore.getState().removeWall(payload.wallId);
    };

    // ── Light handlers ─────────────────────────────────────────────────────

    const handleLightCreate = (payload: LightCreatePayload) => {
      useSessionStore.getState().addLightSource(payload.lightSource);
    };

    const handleLightUpdate = (payload: LightUpdatePayload) => {
      useSessionStore.getState().patchLightSource(payload.lightSourceId, payload.changes);
    };

    const handleLightDelete = (payload: LightDeletePayload) => {
      useSessionStore.getState().removeLightSource(payload.lightSourceId);
    };

    // ── Terrain handlers ───────────────────────────────────────────────────

    const handleTerrainCreate = (payload: TerrainCreatePayload) => {
      useSessionStore.getState().addTerrainZone(payload.terrainZone);
    };

    const handleTerrainUpdate = (payload: TerrainUpdatePayload) => {
      useSessionStore.getState().patchTerrainZone(payload.terrainZoneId, payload.changes);
    };

    const handleTerrainDelete = (payload: TerrainDeletePayload) => {
      useSessionStore.getState().removeTerrainZone(payload.terrainZoneId);
    };

    const handleChatMessage = (payload: ChatMessageBroadcast) => {
      const { message } = payload;
      // Map server ChatMessageType → local SessionChatMessage type
      // 'text'  → 'ooc'  (out-of-character chat)
      // 'emote' → 'ic'   (in-character action/emote)
      // 'system'→ 'system'
      // 'whisper' → 'ooc' (treat whispers as OOC for now)
      // 'dice_roll' should arrive via the dice:roll event, not here — but handle defensively
      let localType: SessionChatMessage['type'] = 'ooc';
      if (message.type === 'system') localType = 'system';
      else if (message.type === 'emote') localType = 'ic';
      else if (message.type === 'dice_roll') localType = 'roll';

      const msg: SessionChatMessage = {
        id: message.id,
        // `username` from the server is the sender's account username (from JWT).
        // This is the authoritative sender identity — not a display alias.
        author: message.username,
        timestamp: message.createdAt,
        content: message.content,
        type: localType,
        // Pass the pendingId from the server broadcast so the ChatWidget can
        // identify and remove the matching optimistic local copy on receipt.
        pendingId: message.pendingId,
      };

      if (import.meta.env.DEV) {
        console.debug('[useSessionSocket] chat:message received → store', {
          id: msg.id,
          author: msg.author,
          content: msg.content,
          localType,
          pendingId: msg.pendingId,
          totalInStore: useSessionStore.getState().chatMessages.length + 1,
        });
      }

      useSessionStore.getState().addChatMessage(msg);
    };

    // ── dice:roll_ack — only the roller's socket receives this ───────────────
    // Sent privately by the server after it rolls dice; other clients do NOT
    // receive this event.  The roller plays its 3D animation, then reports back
    // via dice:result, which triggers the server to broadcast dice:roll_chat to
    // everyone in the campaign room.
    const handleDiceRollAck = (payload: DiceRollAckPayload) => {
      debugSessionSocket('RECV dice:roll_ack', {
        messageId: payload.messageId,
        expression: payload.roll.expression,
        total: payload.roll.total,
        socketId: socket.id,
      });
      const { roll, messageId, rollerUsername, campaignId: ackCampaignId } = payload;
      const dice3dState = useDice3DStore.getState();

      const resolvePayload = {
        expression: roll.expression,
        dice: roll.dice,
        modifier: roll.modifier,
        total: roll.total,
        rollerName: rollerUsername,
      };

      if (dice3dState.isEnabled) {
        // ── Roller path (3D enabled): show animation, then confirm to server ─
        // Guard handles edge case of a rapid second roll arriving mid-animation.
        if (dice3dState.phase === 'idle') {
          // Transition to pending so the overlay becomes visible.
          dice3dState.setPending(roll.expression);
        }
        // Transition to settled — Dice3DOverlay's settled effect will detect
        // this phase change and start the dice-box animation.
        // pendingMessageId is stored so useSessionSocket can emit dice:result
        // when animationComplete becomes true.
        dice3dState.resolve(resolvePayload, messageId);
      } else {
        // ── Roller path (3D disabled): confirm immediately, server broadcasts ─
        // Still populate the store with the result so that consumers watching
        // animationComplete (e.g. initiative update) can read the authoritative total.
        dice3dState.resolve(resolvePayload, messageId);
        dice3dState.setAnimationComplete();
        if (socket.connected) {
          socket.emit('dice:result', {
            messageId,
            campaignId: ackCampaignId,
          });
        }
      }

      // Notify caller with the server-authoritative total (includes modifier).
      onDiceRollAckRef.current?.(roll.total, roll.expression);
    };

    // ── dice:roll_chat — broadcast to ALL clients after roller confirms ────────
    // Sent by the server after the roller emits dice:result (or auto-timeout).
    // Both the roller and spectators receive this and add it to the chat log.
    const handleDiceRollChat = (payload: DiceRollChatBroadcast) => {
      debugSessionSocket('RECV dice:roll_chat', {
        messageId: payload.message.id,
        roller: payload.message.username,
        total: payload.roll.total,
        socketId: socket.id,
      });
      const { message, roll } = payload;

      const rolls = roll.dice.flatMap((g) => g.results);
      // Check if any die group has keptIndex (advantage/disadvantage roll)
      const hasKeptIndex = roll.dice.some((g) => g.keptIndex !== undefined);
      const msg: SessionChatMessage = {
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
          // Include dice groups for advantage/disadvantage display
          ...(hasKeptIndex && { diceGroups: roll.dice }),
        },
      };

      useSessionStore.getState().addChatMessage(msg);
    };

    const handleMapChange = (payload: MapChangePayload) => {
      if (import.meta.env.DEV) {
        console.debug('[useSessionSocket] map:change', payload, { socketId: socket.id });
      }
      if (payload.campaignId !== campaignIdRef.current) return;

      const store = useSessionStore.getState();
      const prevMapId = mapIdRef.current;
      const nextMapId = payload.mapId;

      // Leave the old map room
      if (prevMapId && prevMapId !== nextMapId && socket.connected) {
        socket.emit('map:leave', { mapId: prevMapId });
      }

      // Clear map-scoped state before joining the new room
      store.clearMapState();

      // Update the active map ID in the store — components react to this
      store.setActiveMapId(nextMapId);

      // Join the new map room
      if (nextMapId && socket.connected) {
        socket.emit('map:join', { mapId: nextMapId });
      }
    };

    const handlePlayersUpdate = (payload: CampaignPlayersUpdatePayload) => {
      if (import.meta.env.DEV) {
        console.debug('[useSessionSocket] campaign:players_update', {
          count: payload.players.length,
        });
      }
      if (payload.campaignId === campaignIdRef.current) {
        useSessionStore.getState().setPlayers(payload.players);
      }
    };

    const handlePresenceUpdate = (payload: PresenceUpdatePayload) => {
      if (import.meta.env.DEV) {
        console.debug('[useSessionSocket] presence:update received', {
          payloadCampaignId: payload.campaignId,
          expectedCampaignId: campaignIdRef.current,
          users: payload.users.map((user) => ({
            userId: user.userId,
            username: user.username,
            currentMapId: user.currentMapId,
          })),
        });
      }

      if (payload.campaignId === campaignIdRef.current) {
        useSessionStore.getState().setPresence(payload.users);
        // The server emits presence:update as part of the campaign:join flow,
        // so receiving it for our campaign confirms we are in the room and
        // that assertCampaignMember checks will now pass.
        useSessionStore.getState().setCampaignJoined(true);
      }
    };

    const handleError = (payload: WsErrorPayload) => {
      console.error('[useSessionSocket] server error', payload);
      useSessionStore.getState().setSocketError(payload.code);
    };

    const handleInitiativeUpdate = (payload: InitiativeUpdatePayload) => {
      debugSessionSocket('RECV initiative:update', {
        mapId: payload.mapId,
        count: payload.entries.length,
      });
      useSessionStore.getState().setRtInitiative(payload.entries);
    };

    const handleCombatStarted = (payload: CombatStartedPayload) => {
      debugSessionSocket('RECV combat:started', { mapId: payload.mapId });
      useSessionStore.getState().setCombatActive(true);
    };

    const handleCombatEnded = (payload: CombatEndedPayload) => {
      debugSessionSocket('RECV combat:ended', { mapId: payload.mapId });
      useSessionStore.getState().setCombatActive(false);
      useSessionStore.getState().setRtInitiative([]);
      // Clear HP map when combat ends
      useSessionStore.getState().setTokenHpMap({});
    };

    // ── session:started ────────────────────────────────────────────────────
    // Received when the DM starts the session, OR when this client joins a
    // campaign room that already has an active session.  In the latter case
    // `chatHistory` contains all messages from the start of the session so
    // the player can catch up on earlier conversation.
    const handleSessionStarted = (payload: SessionStartedPayload) => {
      if (payload.campaignId !== campaignIdRef.current) return;
      debugSessionSocket('RECV session:started', {
        campaignId: payload.campaignId,
        startedAt: payload.startedAt,
        historyCount: payload.chatHistory.length,
        activeMapId: payload.activeMapId,
      });

      const store = useSessionStore.getState();
      store.setSessionActive(true, payload.startedAt);

      // Set activeMapId from the payload so late-joining clients immediately
      // know which map is active without waiting for an HTTP round-trip.
      // Only set if the payload carries a value — avoids overwriting a
      // socket-fresh value that may have arrived via a prior map:change event.
      if (payload.activeMapId && !store.activeMapId) {
        store.setActiveMapId(payload.activeMapId);
      }

      // Replay chat history: convert server ChatMessage → SessionChatMessage
      // and add each one (addChatMessage is idempotent on duplicate IDs).
      for (const message of payload.chatHistory) {
        let localType: import('../components/session/types').SessionChatMessage['type'] = 'ooc';
        if (message.type === 'system') localType = 'system';
        else if (message.type === 'emote') localType = 'ic';
        else if (message.type === 'dice_roll') localType = 'roll';

        store.addChatMessage({
          id: message.id,
          author: message.username,
          timestamp: message.createdAt,
          content: message.content,
          type: localType,
          rollDetails: message.diceRoll
            ? {
                notation: message.diceRoll.expression,
                rolls: message.diceRoll.dice.flatMap((g) => g.results),
                total: message.diceRoll.total,
                modifier: message.diceRoll.modifier,
              }
            : undefined,
        });
      }
    };

    // ── session:ended ──────────────────────────────────────────────────────
    // Received when the DM explicitly ends the session or the inactivity
    // timer fires.  Clear the session flag and wipe the chat log so the next
    // session starts clean — map/presence state is intentionally preserved.
    const handleSessionEnded = (payload: SessionEndedPayload) => {
      if (payload.campaignId !== campaignIdRef.current) return;
      debugSessionSocket('RECV session:ended', { campaignId: payload.campaignId });

      const store = useSessionStore.getState();
      store.setSessionActive(false);
      store.clearChatHistory();
    };

    // ── rest:long_completed ────────────────────────────────────────────────
    // Server broadcasts this after a DM-initiated long rest applies to all
    // characters. Show a system message so players know HP/slots were restored.
    const handleLongRestCompleted = (payload: { campaignId: string; characterCount: number; restoredAt: string }) => {
      if (payload.campaignId !== campaignIdRef.current) return;
      debugSessionSocket('RECV rest:long_completed', payload);
      const store = useSessionStore.getState();
      store.addChatMessage({
        id: `rest-long-${Date.now()}`,
        type: 'system',
        author: 'System',
        content: `Long Rest — ${payload.characterCount} character${payload.characterCount !== 1 ? 's' : ''} fully restored (HP, spell slots, and class resources).`,
        timestamp: payload.restoredAt,
      });
      // Invalidate character caches so the HUD reflects restored HP/slots/resources
      queryClientRef.current.invalidateQueries({ queryKey: ['characters'] });
    };

    // ── rest:short_completed ───────────────────────────────────────────────
    const handleShortRestCompleted = (payload: { campaignId: string; characterCount: number; restoredAt: string }) => {
      if (payload.campaignId !== campaignIdRef.current) return;
      debugSessionSocket('RECV rest:short_completed', payload);
      const store = useSessionStore.getState();
      store.addChatMessage({
        id: `rest-short-${Date.now()}`,
        type: 'system',
        author: 'System',
        content: `Short Rest — short-rest resources restored for ${payload.characterCount} character${payload.characterCount !== 1 ? 's' : ''}.`,
        timestamp: payload.restoredAt,
      });
      // Invalidate character caches so the HUD reflects restored resources
      queryClientRef.current.invalidateQueries({ queryKey: ['characters'] });
    };

    // ── Shop handlers ──────────────────────────────────────────────────────
    const handleShopOpened = (payload: ShopOpenedPayload) => {
      if (payload.campaignId !== campaignIdRef.current) return;
      debugSessionSocket('RECV shop:opened', { campaignId: payload.campaignId, shopName: payload.shop.name });
      const store = useSessionStore.getState();
      store.bumpShopSync();
      store.addChatMessage({
        id: `shop-opened-${Date.now()}`,
        type: 'system',
        author: 'System',
        content: `The shop "${payload.shop.name}" is now open for business.`,
        timestamp: new Date().toISOString(),
      });
    };

    const handleShopClosed = (payload: ShopClosedPayload) => {
      if (payload.campaignId !== campaignIdRef.current) return;
      debugSessionSocket('RECV shop:closed', { campaignId: payload.campaignId, shopId: payload.shopId });
      const store = useSessionStore.getState();
      store.bumpShopSync();
      store.addChatMessage({
        id: `shop-closed-${Date.now()}`,
        type: 'system',
        author: 'System',
        content: 'The shop has closed.',
        timestamp: new Date().toISOString(),
      });
    };

    const handleShopUpdated = (payload: ShopUpdatedPayload) => {
      if (payload.campaignId !== campaignIdRef.current) return;
      debugSessionSocket('RECV shop:updated', { campaignId: payload.campaignId, shopName: payload.shop.name });
      useSessionStore.getState().bumpShopSync();
    };

    const handleShopPurchaseSuccess = (payload: ShopPurchaseSuccessPayload) => {
      if (payload.campaignId !== campaignIdRef.current) return;
      debugSessionSocket('RECV shop:purchase_success', {
        campaignId: payload.campaignId,
        itemName: payload.itemName,
        goldSpent: payload.goldSpent,
      });
      const store = useSessionStore.getState();
      store.bumpShopSync();
      store.addChatMessage({
        id: `shop-purchase-${Date.now()}`,
        type: 'system',
        author: 'System',
        content: `Purchased ${payload.itemName} for ${payload.goldSpent} gp.`,
        timestamp: new Date().toISOString(),
      });
    };

    // ── Content Library handlers ───────────────────────────────────────────
    const handleContentImportStarted = (payload: ContentImportStartedPayload) => {
      if (payload.campaignId !== campaignIdRef.current) return;
      debugSessionSocket('RECV content:import_started', {
        campaignId: payload.campaignId,
        sources: payload.sources,
      });
      const store = useSessionStore.getState();
      store.addChatMessage({
        id: `content-import-started-${Date.now()}`,
        type: 'system',
        author: 'System',
        content: `DM is importing content: ${payload.sources.join(', ')}…`,
        timestamp: new Date().toISOString(),
      });
    };

    const handleContentImportCompleted = (payload: ContentImportCompletedPayload) => {
      if (payload.campaignId !== campaignIdRef.current) return;
      debugSessionSocket('RECV content:import_completed', {
        campaignId: payload.campaignId,
        source: payload.source,
        counts: payload.counts,
      });
      const store = useSessionStore.getState();
      store.addChatMessage({
        id: `content-import-completed-${Date.now()}`,
        type: 'system',
        author: 'System',
        content: `New content available from "${payload.source}".`,
        timestamp: new Date().toISOString(),
      });
    };

    const handleContentSourceRemoved = (payload: ContentSourceRemovedPayload) => {
      if (payload.campaignId !== campaignIdRef.current) return;
      debugSessionSocket('RECV content:source_removed', {
        campaignId: payload.campaignId,
        source: payload.source,
      });
    };

    const handleContentOverrideUpdated = (payload: ContentOverrideUpdatedPayload) => {
      if (payload.campaignId !== campaignIdRef.current) return;
      debugSessionSocket('RECV content:override_updated', {
        campaignId: payload.campaignId,
        contentId: payload.contentId,
        contentType: payload.contentType,
        name: payload.name,
      });
    };

    const handleTokenHpBroadcast = (payload: TokenHpBroadcastPayload) => {
      debugSessionSocket('RECV token:hp_broadcast', {
        mapId: payload.mapId,
        tokenCount: Object.keys(payload.tokenHpMap).length,
      });
      useSessionStore.getState().setTokenHpMap(payload.tokenHpMap);
    };

    const handleMapPingBroadcast = (payload: MapPingBroadcast) => {
      debugSessionSocket('RECV map:ping_broadcast', {
        pingId: payload.pingId,
        userId: payload.userId,
      });
      onMapPingRef.current?.(payload);
    };

    // ── Register handlers ──────────────────────────────────────────────────
    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('map:state', handleMapState);
    socket.on('token:move', handleTokenMove);
    socket.on('token:create', handleTokenCreate);
    socket.on('token:update', handleTokenUpdate);
    socket.on('token:delete', handleTokenDelete);
    socket.on('fog:create', handleFogCreate);
    socket.on('fog:update', handleFogUpdate);
    socket.on('fog:delete', handleFogDelete);
    socket.on('wall:create', handleWallCreate);
    socket.on('wall:update', handleWallUpdate);
    socket.on('wall:delete', handleWallDelete);
    socket.on('light:create', handleLightCreate);
    socket.on('light:update', handleLightUpdate);
    socket.on('light:delete', handleLightDelete);
    socket.on('terrain:create', handleTerrainCreate);
    socket.on('terrain:update', handleTerrainUpdate);
    socket.on('terrain:delete', handleTerrainDelete);
    socket.on('chat:message', handleChatMessage);
    socket.on('dice:roll_ack', handleDiceRollAck);
    socket.on('dice:roll_chat', handleDiceRollChat);
    socket.on('map:change', handleMapChange);
    socket.on('campaign:players_update', handlePlayersUpdate);
    socket.on('presence:update', handlePresenceUpdate);
    socket.on('error', handleError);
    socket.on('initiative:update', handleInitiativeUpdate);
    socket.on('combat:started', handleCombatStarted);
    socket.on('combat:ended', handleCombatEnded);
    socket.on('token:hp_broadcast', handleTokenHpBroadcast);
    socket.on('map:ping_broadcast', handleMapPingBroadcast);
    socket.on('session:started', handleSessionStarted);
    socket.on('session:ended', handleSessionEnded);
    socket.on('rest:long_completed', handleLongRestCompleted);
    socket.on('rest:short_completed', handleShortRestCompleted);
    socket.on('shop:opened', handleShopOpened);
    socket.on('shop:closed', handleShopClosed);
    socket.on('shop:updated', handleShopUpdated);
    socket.on('shop:purchase_success', handleShopPurchaseSuccess);
    socket.on('content:import_started', handleContentImportStarted);
    socket.on('content:import_completed', handleContentImportCompleted);
    socket.on('content:source_removed', handleContentSourceRemoved);
    socket.on('content:override_updated', handleContentOverrideUpdated);

    // Initial join: if already connected, fire now; otherwise the 'connect'
    // handler above fires once the handshake completes.
    if (socket.connected) {
      // Mark as connected so subsequent reconnects via handleConnect can detect
      // the "already seen" state and inject a "Reconnected" system message.
      hasConnectedRef.current = true;
      joinRooms();
    }

    return () => {
      // Mark this mount as no longer live.  The deferred leave logic below
      // checks `isMountedRef.current` after a microtask to distinguish a
      // React StrictMode double-invoke cleanup (immediately followed by
      // re-mount which sets the ref back to true) from a true unmount where
      // no re-mount follows.
      isMountedRef.current = false;

      if (import.meta.env.DEV) {
        console.debug('[useSessionSocket] cleanup', {
          campaignId: campaignIdRef.current,
          mapId: mapIdRef.current,
          socketId: socket.id,
        });
      }

      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('map:state', handleMapState);
      socket.off('token:move', handleTokenMove);
      socket.off('token:create', handleTokenCreate);
      socket.off('token:update', handleTokenUpdate);
      socket.off('token:delete', handleTokenDelete);
      socket.off('fog:create', handleFogCreate);
      socket.off('fog:update', handleFogUpdate);
      socket.off('fog:delete', handleFogDelete);
      socket.off('wall:create', handleWallCreate);
      socket.off('wall:update', handleWallUpdate);
      socket.off('wall:delete', handleWallDelete);
      socket.off('light:create', handleLightCreate);
      socket.off('light:update', handleLightUpdate);
      socket.off('light:delete', handleLightDelete);
      socket.off('terrain:create', handleTerrainCreate);
      socket.off('terrain:update', handleTerrainUpdate);
      socket.off('terrain:delete', handleTerrainDelete);
      socket.off('chat:message', handleChatMessage);
      socket.off('dice:roll_ack', handleDiceRollAck);
      socket.off('dice:roll_chat', handleDiceRollChat);
      socket.off('map:change', handleMapChange);
      socket.off('campaign:players_update', handlePlayersUpdate);
      socket.off('presence:update', handlePresenceUpdate);
      socket.off('error', handleError);
      socket.off('initiative:update', handleInitiativeUpdate);
      socket.off('combat:started', handleCombatStarted);
      socket.off('combat:ended', handleCombatEnded);
      socket.off('token:hp_broadcast', handleTokenHpBroadcast);
      socket.off('map:ping_broadcast', handleMapPingBroadcast);
      socket.off('session:started', handleSessionStarted);
      socket.off('session:ended', handleSessionEnded);
      socket.off('rest:long_completed', handleLongRestCompleted);
      socket.off('rest:short_completed', handleShortRestCompleted);
      socket.off('shop:opened', handleShopOpened);
      socket.off('shop:closed', handleShopClosed);
      socket.off('shop:updated', handleShopUpdated);
      socket.off('shop:purchase_success', handleShopPurchaseSuccess);
      socket.off('content:import_started', handleContentImportStarted);
      socket.off('content:import_completed', handleContentImportCompleted);
      socket.off('content:source_removed', handleContentSourceRemoved);
      socket.off('content:override_updated', handleContentOverrideUpdated);

      // Defer the leave-room emits by one microtask.  In React StrictMode the
      // re-mount (which sets isMountedRef.current = true) happens synchronously
      // in the same task, so by the time the microtask executes the flag is true
      // and we can skip the spurious leave.  On a true unmount no re-mount
      // follows, so the flag stays false and we correctly leave the rooms.
      //
      // Additionally, the _joinEpoch counter handles cross-component navigation
      // (CampaignPage → MapPage): if a NEW hook instance called joinRooms()
      // between the cleanup and the microtask, the epoch will have advanced and
      // we must suppress the stale campaign:leave to avoid removing the socket
      // from the room the new instance just joined.
      const cleanupCampaignId = campaignIdRef.current;
      const cleanupMapId = mapIdRef.current;
      const cleanupEpoch = _joinEpoch;
      Promise.resolve().then(() => {
        if (isMountedRef.current) {
          // StrictMode re-mount happened — skip leave to avoid the race where
          // campaign:leave arrives at the server after the re-mount's campaign:join.
          if (import.meta.env.DEV) {
            console.debug(
              '[useSessionSocket] cleanup deferred — re-mounted, skipping campaign:leave',
            );
          }
          return;
        }

        if (cleanupEpoch !== _joinEpoch) {
          // A new mount has already called joinRooms() — suppress the stale
          // campaign:leave to avoid removing the socket from the room the new
          // mount just joined (CampaignPage → MapPage navigation race).
          if (import.meta.env.DEV) {
            console.debug(
              '[useSessionSocket] cleanup deferred — new joinRooms() detected, skipping campaign:leave',
              { cleanupEpoch, currentEpoch: _joinEpoch },
            );
          }
          return;
        }

        // True unmount — emit leave events and clear connected state.
        if (import.meta.env.DEV) {
          console.debug('[useSessionSocket] cleanup deferred — true unmount, emitting leaves');
        }
        if (socket.connected) {
          if (cleanupMapId) {
            socket.emit('map:leave', { mapId: cleanupMapId });
          }
          socket.emit('campaign:leave', { campaignId: cleanupCampaignId });
        }
        useSessionStore.getState().setConnected(false);
      });
    };
    // Intentionally omitting campaignId / mapId: changes handled via refs
    // and the secondary effect below. accessToken legitimately requires a new socket.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken]);

  // ── dice:result emit after animation completes ────────────────────────────
  // When 3D dice are enabled, the roller plays a local animation before the
  // chat result is broadcast.  This effect watches for animationComplete
  // becoming true (onRollComplete fired) and emits dice:result to the server
  // with the pendingMessageId from the dice:roll_ack payload.
  // The server then broadcasts dice:roll_chat to the entire campaign room, so
  // all clients (roller + spectators) receive the same chat message at the
  // same time — after the roller has seen their dice settle.
  useEffect(() => {
    const unsub = useDice3DStore.subscribe((state, prevState) => {
      // Only emit on the transition false → true (i.e., when animation just completed).
      if (state.animationComplete && !prevState.animationComplete && state.pendingMessageId) {
        const socket = socketRef.current;
        if (socket?.connected) {
          // Build the physics-derived roll payload if resolvedRoll was updated
          // by resolveFromPhysics().  Including it lets the server override the
          // pre-rolled result with the face-up values the roller actually saw,
          // so animation, banner, and chat all show identical numbers.
          const physicsRoll = state.resolvedRoll
            ? {
                expression: state.resolvedRoll.expression,
                dice: state.resolvedRoll.dice,
                modifier: state.resolvedRoll.modifier,
                total: state.resolvedRoll.total,
              }
            : undefined;

          if (import.meta.env.DEV) {
            console.debug('[useSessionSocket] animation complete — emitting dice:result', {
              messageId: state.pendingMessageId,
              campaignId: campaignIdRef.current,
              physicsTotal: physicsRoll?.total,
            });
          }
          socket.emit('dice:result', {
            messageId: state.pendingMessageId,
            campaignId: campaignIdRef.current,
            ...(physicsRoll ? { roll: physicsRoll } : {}),
          });
        } else if (import.meta.env.DEV) {
          console.warn(
            '[useSessionSocket] animation complete but socket not connected — dice:result not sent',
            {
              messageId: state.pendingMessageId,
            },
          );
        }
      }
    });
    return unsub;
  }, []);

  // ── mapId transitions (leave old room, join new room) ─────────────────────
  //
  // When the parent passes a new mapId (e.g. after a DM-local map switch),
  // emit the room transitions without tearing down the whole hook.
  // Note: map:change events from the server are handled inside handleMapChange
  // above; this effect covers the case where the local parent component updates
  // mapId first (optimistic DM switch) before the server echo arrives.

  const prevMapIdRef = useRef<string | null>(mapId);
  const mapIdMountedRef = useRef(false);

  useEffect(() => {
    const socket = socketRef.current;

    // Skip on initial mount — joinRooms() in the main effect already handled it
    if (!mapIdMountedRef.current) {
      mapIdMountedRef.current = true;
      prevMapIdRef.current = mapId;
      return;
    }

    const prevMapId = prevMapIdRef.current;
    prevMapIdRef.current = mapId;

    if (!socket?.connected) {
      debugSessionSocket('mapId transition BLOCKED — not connected', { prevMapId, mapId });
      return;
    }

    if (prevMapId && prevMapId !== mapId) {
      debugSessionSocket('mapId transition — leave old', {
        prevMapId,
        newMapId: mapId,
        socketId: socket.id,
      });
      socket.emit('map:leave', { mapId: prevMapId });
      useSessionStore.getState().clearMapState();
    }

    if (mapId) {
      debugSessionSocket('mapId transition — join new', { mapId, socketId: socket.id });
      socket.emit('map:join', { mapId });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapId]);

  // ── Emit helpers ──────────────────────────────────────────────────────────

  /** Move a token — optimistic update then socket emit. */
  const emitTokenMove = useCallback((tokenId: string, x: number, y: number) => {
    const socket = socketRef.current;
    if (!socket?.connected || !mapIdRef.current) {
      debugSessionSocket('EMIT token:move BLOCKED', {
        tokenId,
        x,
        y,
        connected: !!socket?.connected,
        mapId: mapIdRef.current,
      });
      return;
    }
    debugSessionSocket('EMIT token:move', {
      tokenId,
      x,
      y,
      mapId: mapIdRef.current,
      socketId: socket.id,
    });
    socket.emit('token:move', { mapId: mapIdRef.current, tokenId, x, y });
  }, []);

  /** Send a chat message — server echoes back via chat:message. */
  const emitChatMessage = useCallback(
    (content: string, type: 'text' | 'emote' = 'text', pendingId?: string) => {
      const socket = socketRef.current;
      const { campaignJoined } = useSessionStore.getState();

      if (!socket?.connected) {
        if (import.meta.env.DEV) {
          console.warn(
            '[useSessionSocket] emitChatMessage: socket not connected — message dropped',
            {
              connected: socket?.connected,
              hasSocket: !!socket,
            },
          );
        }
        return;
      }

      // Guard: if the campaign:join handshake hasn't completed yet, emitting
      // chat:message would cause assertCampaignMember to reject it silently.
      // campaignJoined is set to true by handlePresenceUpdate once the server
      // confirms we are in the room.
      if (!campaignJoined) {
        if (import.meta.env.DEV) {
          console.warn(
            '[useSessionSocket] emitChatMessage: campaign join not confirmed yet — message dropped',
            {
              campaignId: campaignIdRef.current,
            },
          );
        }
        return;
      }

      if (import.meta.env.DEV) {
        console.debug('[useSessionSocket] emitChatMessage →', {
          campaignId: campaignIdRef.current,
          mapId: mapIdRef.current,
          type,
          content,
          pendingId,
          campaignJoined,
          socketId: socket.id,
        });
      }
      socket.emit('chat:message', {
        campaignId: campaignIdRef.current,
        mapId: mapIdRef.current,
        type,
        content,
        // Include the client-generated pendingId so the server can echo it back
        // and allow the sender to drop its optimistic local copy on receipt.
        ...(pendingId ? { pendingId } : {}),
      });
    },
    [],
  );

  /** Roll dice — server sends private dice:roll_ack to roller; broadcasts dice:roll_chat to room after confirmation. */
  const emitDiceRoll = useCallback((expression: string) => {
    const socket = socketRef.current;
    if (!socket?.connected) {
      debugSessionSocket('EMIT dice:roll BLOCKED', { expression, connected: false });
      return;
    }
    debugSessionSocket('EMIT dice:roll', {
      expression,
      campaignId: campaignIdRef.current,
      socketId: socket.id,
    });
    socket.emit('dice:roll', {
      campaignId: campaignIdRef.current,
      mapId: mapIdRef.current,
      expression,
    });
  }, []);

  /**
   * DM changes the active map for the campaign session.
   * Server persists and broadcasts map:change to all campaign room members.
   */
  const emitMapChange = useCallback((newMapId: string | null) => {
    const socket = socketRef.current;
    if (!socket?.connected) {
      debugSessionSocket('EMIT map:change BLOCKED', { newMapId, connected: false });
      return;
    }
    debugSessionSocket('EMIT map:change', {
      newMapId,
      campaignId: campaignIdRef.current,
      socketId: socket.id,
    });
    socket.emit('map:change', {
      campaignId: campaignIdRef.current,
      mapId: newMapId,
    });
  }, []);

  // ── Initiative emit helper ──────────────────────────────────────────────

  /**
   * DM broadcasts the full initiative order to all clients in the map room.
   * Server validates DM role, then re-broadcasts as initiative:update.
   */
  const emitInitiativeSet = useCallback((entries: InitiativeEntryPayload[]) => {
    const socket = socketRef.current;
    if (!socket?.connected || !mapIdRef.current) {
      debugSessionSocket('EMIT initiative:set BLOCKED', {
        connected: !!socket?.connected,
        mapId: mapIdRef.current,
      });
      return;
    }
    debugSessionSocket('EMIT initiative:set', { mapId: mapIdRef.current, count: entries.length });
    socket.emit('initiative:set', { mapId: mapIdRef.current, entries });
  }, []);

  // ── Combat emit helpers ─────────────────────────────────────────────────

  /**
   * DM starts combat — notifies all clients in the map room so the initiative
   * tracker becomes visible to everyone.
   */
  const emitCombatStart = useCallback(() => {
    const socket = socketRef.current;
    if (!socket?.connected || !mapIdRef.current) {
      debugSessionSocket('EMIT combat:start BLOCKED', {
        connected: !!socket?.connected,
        mapId: mapIdRef.current,
      });
      return;
    }
    debugSessionSocket('EMIT combat:start', { mapId: mapIdRef.current });
    socket.emit('combat:start', { mapId: mapIdRef.current });
  }, []);

  /**
   * DM ends combat — notifies all clients in the map room so the initiative
   * tracker is hidden and the initiative list is cleared.
   */
  const emitCombatEnd = useCallback(() => {
    const socket = socketRef.current;
    if (!socket?.connected || !mapIdRef.current) {
      debugSessionSocket('EMIT combat:end BLOCKED', {
        connected: !!socket?.connected,
        mapId: mapIdRef.current,
      });
      return;
    }
    debugSessionSocket('EMIT combat:end', { mapId: mapIdRef.current });
    socket.emit('combat:end', { mapId: mapIdRef.current });
  }, []);

  // ── Fog emit helpers ────────────────────────────────────────────────────

  /** DM creates a fog region — server persists and broadcasts to map room. */
  const emitFogCreate = useCallback(
    (fogRegion: Omit<FogRegion, 'id' | 'mapId' | 'createdAt' | 'updatedAt'> & { id?: string }) => {
      const socket = socketRef.current;
      if (!socket?.connected || !mapIdRef.current) return;
      const now = new Date().toISOString();
      const full: FogRegion = {
        id: fogRegion.id ?? crypto.randomUUID(),
        mapId: mapIdRef.current,
        shape: fogRegion.shape,
        points: fogRegion.points,
        revealed: fogRegion.revealed,
        createdAt: now,
        updatedAt: now,
      };
      socket.emit('fog:create', { mapId: mapIdRef.current, fogRegion: full });
    },
    [],
  );

  /** DM updates a fog region property (e.g. revealed state). */
  const emitFogUpdate = useCallback((fogRegionId: string, changes: Partial<FogRegion>) => {
    const socket = socketRef.current;
    if (!socket?.connected || !mapIdRef.current) return;
    socket.emit('fog:update', { mapId: mapIdRef.current, fogRegionId, changes });
  }, []);

  /** DM removes a fog region. */
  const emitFogDelete = useCallback((fogRegionId: string) => {
    const socket = socketRef.current;
    if (!socket?.connected || !mapIdRef.current) return;
    socket.emit('fog:delete', { mapId: mapIdRef.current, fogRegionId });
  }, []);

  // ── Wall emit helpers ───────────────────────────────────────────────────

  /** DM places a wall segment. */
  const emitWallCreate = useCallback(
    (wall: Omit<Wall, 'id' | 'mapId' | 'createdAt' | 'updatedAt'> & { id?: string }) => {
      const socket = socketRef.current;
      if (!socket?.connected || !mapIdRef.current) return;
      const now = new Date().toISOString();
      const full: Wall = {
        id: wall.id ?? crypto.randomUUID(),
        mapId: mapIdRef.current,
        wallType: wall.wallType,
        doorState: wall.doorState,
        start: wall.start,
        end: wall.end,
        blocksVision: wall.blocksVision,
        blocksMovement: wall.blocksMovement,
        createdAt: now,
        updatedAt: now,
      };
      socket.emit('wall:create', { mapId: mapIdRef.current, wall: full });
    },
    [],
  );

  /** DM edits a wall (e.g. changes door state). */
  const emitWallUpdate = useCallback((wallId: string, changes: Partial<Wall>) => {
    const socket = socketRef.current;
    if (!socket?.connected || !mapIdRef.current) return;
    socket.emit('wall:update', { mapId: mapIdRef.current, wallId, changes });
  }, []);

  /** DM removes a wall segment. */
  const emitWallDelete = useCallback((wallId: string) => {
    const socket = socketRef.current;
    if (!socket?.connected || !mapIdRef.current) return;
    socket.emit('wall:delete', { mapId: mapIdRef.current, wallId });
  }, []);

  // ── Light emit helpers ──────────────────────────────────────────────────

  /** DM places a light source. */
  const emitLightCreate = useCallback(
    (
      lightSource: Omit<LightSource, 'id' | 'mapId' | 'createdAt' | 'updatedAt'> & { id?: string },
    ) => {
      const socket = socketRef.current;
      if (!socket?.connected || !mapIdRef.current) return;
      const now = new Date().toISOString();
      const full: LightSource = {
        id: lightSource.id ?? crypto.randomUUID(),
        mapId: mapIdRef.current,
        tokenId: lightSource.tokenId,
        lightType: lightSource.lightType,
        position: lightSource.position,
        brightRadius: lightSource.brightRadius,
        dimRadius: lightSource.dimRadius,
        color: lightSource.color,
        intensity: lightSource.intensity,
        createdAt: now,
        updatedAt: now,
      };
      socket.emit('light:create', {
        mapId: mapIdRef.current,
        lightSource: full,
      });
    },
    [],
  );

  /** DM edits a light source. */
  const emitLightUpdate = useCallback((lightSourceId: string, changes: Partial<LightSource>) => {
    const socket = socketRef.current;
    if (!socket?.connected || !mapIdRef.current) return;
    socket.emit('light:update', { mapId: mapIdRef.current, lightSourceId, changes });
  }, []);

  /** DM removes a light source. */
  const emitLightDelete = useCallback((lightSourceId: string) => {
    const socket = socketRef.current;
    if (!socket?.connected || !mapIdRef.current) return;
    socket.emit('light:delete', { mapId: mapIdRef.current, lightSourceId });
  }, []);

  // ── Terrain emit helpers ────────────────────────────────────────────────

  /** DM places a terrain zone. */
  const emitTerrainCreate = useCallback(
    (
      terrainZone: Omit<TerrainZone, 'id' | 'mapId' | 'createdAt' | 'updatedAt'> & { id?: string },
    ) => {
      const socket = socketRef.current;
      if (!socket?.connected || !mapIdRef.current) return;
      socket.emit('terrain:create', {
        mapId: mapIdRef.current,
        terrainZone: terrainZone as TerrainZone,
      });
    },
    [],
  );

  /** DM edits a terrain zone. */
  const emitTerrainUpdate = useCallback((terrainZoneId: string, changes: Partial<TerrainZone>) => {
    const socket = socketRef.current;
    if (!socket?.connected || !mapIdRef.current) return;
    socket.emit('terrain:update', { mapId: mapIdRef.current, terrainZoneId, changes });
  }, []);

  /** DM removes a terrain zone. */
  const emitTerrainDelete = useCallback((terrainZoneId: string) => {
    const socket = socketRef.current;
    if (!socket?.connected || !mapIdRef.current) return;
    socket.emit('terrain:delete', { mapId: mapIdRef.current, terrainZoneId });
  }, []);

  /** Any user places a visible map ping at a world-pixel position. */
  const emitMapPing = useCallback((position: { x: number; y: number }, color?: string | null) => {
    const socket = socketRef.current;
    if (!socket?.connected || !mapIdRef.current) return;
    socket.emit('map:ping', { mapId: mapIdRef.current, position, color: color ?? null });
  }, []);

  /** DM starts the game session — server broadcasts session:started to campaign room. */
  const emitSessionStart = useCallback(() => {
    const socket = socketRef.current;
    if (!socket?.connected) {
      debugSessionSocket('EMIT session:start BLOCKED', { connected: false });
      return;
    }
    debugSessionSocket('EMIT session:start', { campaignId: campaignIdRef.current });
    socket.emit('session:start', { campaignId: campaignIdRef.current });
  }, []);

  /** DM ends the game session — server broadcasts session:ended to campaign room. */
  const emitSessionEnd = useCallback(() => {
    const socket = socketRef.current;
    if (!socket?.connected) {
      debugSessionSocket('EMIT session:end BLOCKED', { connected: false });
      return;
    }
    debugSessionSocket('EMIT session:end', { campaignId: campaignIdRef.current });
    socket.emit('session:end', { campaignId: campaignIdRef.current });
  }, []);

  /** DM updates HP for one or more tokens on the current map. */
  const emitTokenHpUpdate = useCallback((updates: Record<string, TokenHpEntry>) => {
    const socket = socketRef.current;
    if (!socket?.connected || !mapIdRef.current) return;
    debugSessionSocket('EMIT token:hp_update', {
      mapId: mapIdRef.current,
      tokenCount: Object.keys(updates).length,
    });
    socket.emit('token:hp_update', { mapId: mapIdRef.current, updates });
  }, []);

  /** DM triggers a long rest for all characters in the campaign. */
  const emitLongRest = useCallback(() => {
    const socket = socketRef.current;
    if (!socket?.connected) return;
    debugSessionSocket('EMIT rest:long', { campaignId: campaignIdRef.current });
    socket.emit('rest:long', { campaignId: campaignIdRef.current });
  }, []);

  /** DM triggers a short rest for all characters in the campaign. */
  const emitShortRest = useCallback(() => {
    const socket = socketRef.current;
    if (!socket?.connected) return;
    debugSessionSocket('EMIT rest:short', { campaignId: campaignIdRef.current });
    socket.emit('rest:short', { campaignId: campaignIdRef.current });
  }, []);

  return {
    emitTokenMove,
    emitChatMessage,
    emitDiceRoll,
    emitMapChange,
    emitInitiativeSet,
    // Combat
    emitCombatStart,
    emitCombatEnd,
    // Fog
    emitFogCreate,
    emitFogUpdate,
    emitFogDelete,
    // Wall
    emitWallCreate,
    emitWallUpdate,
    emitWallDelete,
    // Light
    emitLightCreate,
    emitLightUpdate,
    emitLightDelete,
    // Terrain
    emitTerrainCreate,
    emitTerrainUpdate,
    emitTerrainDelete,
    // Ping
    emitMapPing,
    // Token HP
    emitTokenHpUpdate,
    // Session lifecycle (DM only)
    emitSessionStart,
    emitSessionEnd,
    // Rest events (DM only)
    emitLongRest,
    emitShortRest,
    /** Direct socket ref — use sparingly; prefer store reads for state. */
    socket: socketRef,
  };
}
