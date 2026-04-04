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
  DiceRollBroadcast,
  MapChangePayload,
  CampaignPlayersUpdatePayload,
  PresenceUpdatePayload,
  WsErrorPayload,
} from '@baldur/shared';
import type { SessionChatMessage } from '../components/session/types';

function debugSessionSocket(stage: string, details: Record<string, unknown>): void {
  if (!import.meta.env.DEV) return;
  console.debug(`[useSessionSocket] ${stage}`, details);
}

// Re-export WS_EVENTS for consumers.
export { WS_EVENTS } from '@baldur/shared';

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
}

// ── Singleton socket ─────────────────────────────────────────────────────────
// One socket per browser tab; shared across all hook instances that may exist.
// Only useSessionSocket (one instance) should use this; other hooks should read
// from sessionStore instead of creating competing socket listeners.

let _socket: AppSocket | null = null;
let _socketToken: string | null = null;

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
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 10_000,
  }) as AppSocket;

  _socketToken = token;
  return _socket;
}

// ── Hook ─────────────────────────────────────────────────────────────────────

export function useSessionSocket({ campaignId, mapId }: UseSessionSocketOptions) {
  const accessToken = useAuthStore((s) => s.accessToken);
  const socketRef = useRef<AppSocket | null>(null);

  // Stable refs for room IDs — avoid re-running the main effect on every ID change;
  // the secondary mapId-change effect handles room transitions.
  const campaignIdRef = useRef(campaignId);
  const mapIdRef = useRef(mapId);

  useEffect(() => { campaignIdRef.current = campaignId; }, [campaignId]);
  useEffect(() => { mapIdRef.current = mapId; }, [mapId]);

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
      const store = useSessionStore.getState();
      if (import.meta.env.DEV) {
        console.debug('[useSessionSocket] joinRooms', {
          campaignId: campaignIdRef.current,
          mapId: mapIdRef.current,
          socketId: socket.id,
          connected: socket.connected,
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
      debugSessionSocket('RECV token:move', { tokenId: payload.tokenId, x: payload.x, y: payload.y, mapId: payload.mapId, socketId: socket.id });
      useSessionStore.getState().patchTokenPosition(payload.tokenId, payload.x, payload.y);
    };

    const handleTokenCreate = (payload: TokenCreatePayload) => {
      debugSessionSocket('RECV token:create', { tokenId: payload.token.id, label: payload.token.label, mapId: payload.mapId, socketId: socket.id });
      useSessionStore.getState().addToken(payload.token);
    };

    const handleTokenUpdate = (payload: TokenUpdatePayload) => {
      debugSessionSocket('RECV token:update', { tokenId: payload.tokenId, changedKeys: Object.keys(payload.changes), mapId: payload.mapId, socketId: socket.id });
      useSessionStore.getState().patchToken(payload.tokenId, payload.changes);
    };

    const handleTokenDelete = (payload: TokenDeletePayload) => {
      debugSessionSocket('RECV token:delete', { tokenId: payload.tokenId, mapId: payload.mapId, socketId: socket.id });
      useSessionStore.getState().removeToken(payload.tokenId);
    };

    // ── Fog handlers ───────────────────────────────────────────────────────

    const handleFogCreate = (payload: FogCreatePayload) => {
      useSessionStore.getState().addFogRegion(payload.fogRegion);
    };

    const handleFogUpdate = (payload: FogUpdatePayload) => {
      useSessionStore.getState().patchFogRegion(payload.fogRegionId, payload.changes);
    };

    const handleFogDelete = (payload: FogDeletePayload) => {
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

    const handleDiceRoll = (payload: DiceRollBroadcast) => {
      debugSessionSocket('RECV dice:roll', { messageId: payload.message.id, roller: payload.message.username, expression: payload.roll.expression, total: payload.roll.total, socketId: socket.id });
      const { message, roll } = payload;

      // Build the chat message that will eventually appear in the log.
      const rolls = roll.dice.flatMap((g) => g.results);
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
        },
      };

      // ── Synchronized 3D dice playback ────────────────────────────────────────
      // Every client (roller AND spectators) goes through the SAME flow here:
      //   idle → pending (setPending) → settled (resolve) → animation → complete
      //
      // The roller no longer calls setPending early (on button click). Instead,
      // both the roller and spectators start the 3D animation here, triggered by
      // the server's dice:roll broadcast — guaranteeing identical timing.
      //
      // • The chat message is deferred inside the store and only flushed to
      //   the session log once onRollComplete fires (animationComplete=true),
      //   so the result never appears in the log while dice are still mid-air.
      // • If 3D dice are disabled or WebGL is unavailable, the message is
      //   added immediately.
      const dice3dState = useDice3DStore.getState();

      if (dice3dState.isEnabled) {
        const resolvePayload = {
          expression: roll.expression,
          dice: roll.dice,
          modifier: roll.modifier,
          total: roll.total,
          rollerName: message.username,
        };

        // Both roller and spectators arrive here with phase === 'idle' because
        // the roller no longer calls setPending on button click.
        // Guard handles edge case of a rapid re-broadcast mid-animation.
        if (dice3dState.phase === 'idle') {
          // Transition to pending so the overlay becomes visible, then
          // immediately resolve with the authoritative @value notation.
          // The overlay's 'settled' effect starts the dice-box animation.
          dice3dState.setPending(roll.expression);
        }
        // Transition to settled — overlay picks up resolvedRoll and rolls dice
        // with the predetermined face values from the server.
        dice3dState.resolve(resolvePayload, msg);
      } else {
        // 3D dice disabled — add message immediately.
        useSessionStore.getState().addChatMessage(msg);
      }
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
    socket.on('dice:roll', handleDiceRoll);
    socket.on('map:change', handleMapChange);
    socket.on('campaign:players_update', handlePlayersUpdate);
    socket.on('presence:update', handlePresenceUpdate);
    socket.on('error', handleError);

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
      socket.off('dice:roll', handleDiceRoll);
      socket.off('map:change', handleMapChange);
      socket.off('campaign:players_update', handlePlayersUpdate);
      socket.off('presence:update', handlePresenceUpdate);
      socket.off('error', handleError);

      // Defer the leave-room emits by one microtask.  In React StrictMode the
      // re-mount (which sets isMountedRef.current = true) happens synchronously
      // in the same task, so by the time the microtask executes the flag is true
      // and we can skip the spurious leave.  On a true unmount no re-mount
      // follows, so the flag stays false and we correctly leave the rooms.
      const cleanupCampaignId = campaignIdRef.current;
      const cleanupMapId = mapIdRef.current;
      Promise.resolve().then(() => {
        if (isMountedRef.current) {
          // StrictMode re-mount happened — skip leave to avoid the race where
          // campaign:leave arrives at the server after the re-mount's campaign:join.
          if (import.meta.env.DEV) {
            console.debug('[useSessionSocket] cleanup deferred — re-mounted, skipping campaign:leave');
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

  // ── Deferred chat message flush ───────────────────────────────────────────
  // When 3D dice are enabled, the dice:roll handler stores the chat message in
  // deferredChatMessage instead of adding it to the session store immediately.
  // This effect subscribes to the dice store and flushes the message the moment
  // animationComplete becomes true (i.e., onRollComplete has fired), so the
  // result appears in the chat log only after the dice visually settle.
  useEffect(() => {
    const unsub = useDice3DStore.subscribe((state, prevState) => {
      // Only flush on the transition false → true; ignore subsequent renders
      // where animationComplete remains true.
      if (state.animationComplete && !prevState.animationComplete && state.deferredChatMessage) {
        useSessionStore.getState().addChatMessage(state.deferredChatMessage);
        if (import.meta.env.DEV) {
          console.debug('[useSessionSocket] deferred chat message flushed after animationComplete', {
            messageId: state.deferredChatMessage.id,
          });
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
      debugSessionSocket('mapId transition — leave old', { prevMapId, newMapId: mapId, socketId: socket.id });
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
  const emitTokenMove = useCallback(
    (tokenId: string, x: number, y: number) => {
      const socket = socketRef.current;
      if (!socket?.connected || !mapIdRef.current) {
        debugSessionSocket('EMIT token:move BLOCKED', { tokenId, x, y, connected: !!socket?.connected, mapId: mapIdRef.current });
        return;
      }
      debugSessionSocket('EMIT token:move', { tokenId, x, y, mapId: mapIdRef.current, socketId: socket.id });
      socket.emit('token:move', { mapId: mapIdRef.current, tokenId, x, y });
    },
    [],
  );

  /** Send a chat message — server echoes back via chat:message. */
  const emitChatMessage = useCallback(
    (content: string, type: 'text' | 'emote' = 'text', pendingId?: string) => {
      const socket = socketRef.current;
      const { campaignJoined } = useSessionStore.getState();

      if (!socket?.connected) {
        if (import.meta.env.DEV) {
          console.warn('[useSessionSocket] emitChatMessage: socket not connected — message dropped', {
            connected: socket?.connected,
            hasSocket: !!socket,
          });
        }
        return;
      }

      // Guard: if the campaign:join handshake hasn't completed yet, emitting
      // chat:message would cause assertCampaignMember to reject it silently.
      // campaignJoined is set to true by handlePresenceUpdate once the server
      // confirms we are in the room.
      if (!campaignJoined) {
        if (import.meta.env.DEV) {
          console.warn('[useSessionSocket] emitChatMessage: campaign join not confirmed yet — message dropped', {
            campaignId: campaignIdRef.current,
          });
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

  /** Roll dice — server evaluates and echoes back via dice:roll. */
  const emitDiceRoll = useCallback(
    (expression: string) => {
      const socket = socketRef.current;
      if (!socket?.connected) {
        debugSessionSocket('EMIT dice:roll BLOCKED', { expression, connected: false });
        return;
      }
      debugSessionSocket('EMIT dice:roll', { expression, campaignId: campaignIdRef.current, socketId: socket.id });
      socket.emit('dice:roll', {
        campaignId: campaignIdRef.current,
        mapId: mapIdRef.current,
        expression,
      });
    },
    [],
  );

  /**
   * DM changes the active map for the campaign session.
   * Server persists and broadcasts map:change to all campaign room members.
   */
  const emitMapChange = useCallback(
    (newMapId: string | null) => {
      const socket = socketRef.current;
      if (!socket?.connected) {
        debugSessionSocket('EMIT map:change BLOCKED', { newMapId, connected: false });
        return;
      }
      debugSessionSocket('EMIT map:change', { newMapId, campaignId: campaignIdRef.current, socketId: socket.id });
      socket.emit('map:change', {
        campaignId: campaignIdRef.current,
        mapId: newMapId,
      });
    },
    [],
  );

  // ── Fog emit helpers ────────────────────────────────────────────────────

  /** DM creates a fog region — server persists and broadcasts to map room. */
  const emitFogCreate = useCallback(
    (fogRegion: Omit<FogRegion, 'id' | 'mapId' | 'createdAt' | 'updatedAt'> & { id?: string }) => {
      const socket = socketRef.current;
      if (!socket?.connected || !mapIdRef.current) return;
      socket.emit('fog:create', { mapId: mapIdRef.current, fogRegion: fogRegion as FogRegion });
    },
    [],
  );

  /** DM updates a fog region property (e.g. revealed state). */
  const emitFogUpdate = useCallback(
    (fogRegionId: string, changes: Partial<FogRegion>) => {
      const socket = socketRef.current;
      if (!socket?.connected || !mapIdRef.current) return;
      socket.emit('fog:update', { mapId: mapIdRef.current, fogRegionId, changes });
    },
    [],
  );

  /** DM removes a fog region. */
  const emitFogDelete = useCallback(
    (fogRegionId: string) => {
      const socket = socketRef.current;
      if (!socket?.connected || !mapIdRef.current) return;
      socket.emit('fog:delete', { mapId: mapIdRef.current, fogRegionId });
    },
    [],
  );

  // ── Wall emit helpers ───────────────────────────────────────────────────

  /** DM places a wall segment. */
  const emitWallCreate = useCallback(
    (wall: Omit<Wall, 'id' | 'mapId' | 'createdAt' | 'updatedAt'> & { id?: string }) => {
      const socket = socketRef.current;
      if (!socket?.connected || !mapIdRef.current) return;
      socket.emit('wall:create', { mapId: mapIdRef.current, wall: wall as Wall });
    },
    [],
  );

  /** DM edits a wall (e.g. changes door state). */
  const emitWallUpdate = useCallback(
    (wallId: string, changes: Partial<Wall>) => {
      const socket = socketRef.current;
      if (!socket?.connected || !mapIdRef.current) return;
      socket.emit('wall:update', { mapId: mapIdRef.current, wallId, changes });
    },
    [],
  );

  /** DM removes a wall segment. */
  const emitWallDelete = useCallback(
    (wallId: string) => {
      const socket = socketRef.current;
      if (!socket?.connected || !mapIdRef.current) return;
      socket.emit('wall:delete', { mapId: mapIdRef.current, wallId });
    },
    [],
  );

  // ── Light emit helpers ──────────────────────────────────────────────────

  /** DM places a light source. */
  const emitLightCreate = useCallback(
    (lightSource: Omit<LightSource, 'id' | 'mapId' | 'createdAt' | 'updatedAt'> & { id?: string }) => {
      const socket = socketRef.current;
      if (!socket?.connected || !mapIdRef.current) return;
      socket.emit('light:create', { mapId: mapIdRef.current, lightSource: lightSource as LightSource });
    },
    [],
  );

  /** DM edits a light source. */
  const emitLightUpdate = useCallback(
    (lightSourceId: string, changes: Partial<LightSource>) => {
      const socket = socketRef.current;
      if (!socket?.connected || !mapIdRef.current) return;
      socket.emit('light:update', { mapId: mapIdRef.current, lightSourceId, changes });
    },
    [],
  );

  /** DM removes a light source. */
  const emitLightDelete = useCallback(
    (lightSourceId: string) => {
      const socket = socketRef.current;
      if (!socket?.connected || !mapIdRef.current) return;
      socket.emit('light:delete', { mapId: mapIdRef.current, lightSourceId });
    },
    [],
  );

  // ── Terrain emit helpers ────────────────────────────────────────────────

  /** DM places a terrain zone. */
  const emitTerrainCreate = useCallback(
    (terrainZone: Omit<TerrainZone, 'id' | 'mapId' | 'createdAt' | 'updatedAt'> & { id?: string }) => {
      const socket = socketRef.current;
      if (!socket?.connected || !mapIdRef.current) return;
      socket.emit('terrain:create', { mapId: mapIdRef.current, terrainZone: terrainZone as TerrainZone });
    },
    [],
  );

  /** DM edits a terrain zone. */
  const emitTerrainUpdate = useCallback(
    (terrainZoneId: string, changes: Partial<TerrainZone>) => {
      const socket = socketRef.current;
      if (!socket?.connected || !mapIdRef.current) return;
      socket.emit('terrain:update', { mapId: mapIdRef.current, terrainZoneId, changes });
    },
    [],
  );

  /** DM removes a terrain zone. */
  const emitTerrainDelete = useCallback(
    (terrainZoneId: string) => {
      const socket = socketRef.current;
      if (!socket?.connected || !mapIdRef.current) return;
      socket.emit('terrain:delete', { mapId: mapIdRef.current, terrainZoneId });
    },
    [],
  );

  return {
    emitTokenMove,
    emitChatMessage,
    emitDiceRoll,
    emitMapChange,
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
    /** Direct socket ref — use sparingly; prefer store reads for state. */
    socket: socketRef,
  };
}
