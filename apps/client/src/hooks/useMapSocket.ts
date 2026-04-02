/// <reference types="vite/client" />
// ---------------------------------------------------------------------------
// useMapSocket — socket.io realtime hook for map VTT events — Milestones 3-4
//
// Key behaviours:
//  • Singleton socket per origin (reused across hook instances).
//  • Joins campaign room and, if mapId is provided, the map room.
//  • On every connect / reconnect the rooms are re-joined so the server sends
//    a fresh `map:state` payload — this is the reconnect-hydration path.
//  • All event callbacks are held in stable refs so the effect dependency
//    array stays minimal and React StrictMode double-invocation is safe.
// ---------------------------------------------------------------------------

import { useEffect, useRef, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { useAuthStore } from '../stores/authStore';
import type {
  ServerToClientEvents,
  ClientToServerEvents,
  MapStatePayload,
  TokenMovePayload,
  TokenCreatePayload,
  TokenUpdatePayload,
  TokenDeletePayload,
  ChatMessageBroadcast,
  DiceRollBroadcast,
  MapChangePayload,
  CampaignPlayersUpdatePayload,
} from '@baldur/shared';
// Re-export WS_EVENTS for consumers.
export { WS_EVENTS } from '@baldur/shared';

type AppSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export interface UseMapSocketOptions {
  /** The campaign to join on connect. */
  campaignId: string;
  /** The specific map room to join (pass null to stay in campaign lobby). */
  mapId: string | null;
  /** Called on initial join and on every reconnect (full-state hydration). */
  onMapState?: (payload: MapStatePayload) => void;
  onTokenMove?: (payload: TokenMovePayload) => void;
  onTokenCreate?: (payload: TokenCreatePayload) => void;
  onTokenUpdate?: (payload: TokenUpdatePayload) => void;
  onTokenDelete?: (payload: TokenDeletePayload) => void;
  /** Called when the server broadcasts a chat message to the campaign room. */
  onChatMessage?: (payload: ChatMessageBroadcast) => void;
  /** Called when the server broadcasts an authoritative dice roll result. */
  onDiceRoll?: (payload: DiceRollBroadcast) => void;
  /** Called when the DM changes the active map for the campaign. */
  onMapChange?: (payload: MapChangePayload) => void;
  /** Called when campaign player list membership changes (join/leave/DM transfer). */
  onPlayersUpdate?: (payload: CampaignPlayersUpdatePayload) => void;
}

// ── Singleton socket ────────────────────────────────────────────────────────
// One socket per browser tab; multiple hook instances share it.

let _socket: AppSocket | null = null;

function getOrCreateSocket(token: string): AppSocket {
  if (_socket?.connected) return _socket;
  if (_socket) {
    _socket.disconnect();
    _socket = null;
  }

  const WS_URL = import.meta.env.VITE_WS_URL ?? window.location.origin;

  _socket = io(WS_URL, {
    auth: { token },
    path: '/socket.io',
    transports: ['websocket', 'polling'],
    // Reconnection is enabled by default in socket.io-client.
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 10_000,
  }) as AppSocket;

  return _socket;
}

// ── Hook ────────────────────────────────────────────────────────────────────

export function useMapSocket({
  campaignId,
  mapId,
  onMapState,
  onTokenMove,
  onTokenCreate,
  onTokenUpdate,
  onTokenDelete,
  onChatMessage,
  onDiceRoll,
  onMapChange,
  onPlayersUpdate,
}: UseMapSocketOptions) {
  const accessToken = useAuthStore((s) => s.accessToken);
  const socketRef = useRef<AppSocket | null>(null);

  // ── Stable callback refs (updated each render, never trigger re-effects) ──

  const onMapStateRef = useRef(onMapState);
  const onTokenMoveRef = useRef(onTokenMove);
  const onTokenCreateRef = useRef(onTokenCreate);
  const onTokenUpdateRef = useRef(onTokenUpdate);
  const onTokenDeleteRef = useRef(onTokenDelete);
  const onChatMessageRef = useRef(onChatMessage);
  const onDiceRollRef = useRef(onDiceRoll);
  const onMapChangeRef = useRef(onMapChange);
  const onPlayersUpdateRef = useRef(onPlayersUpdate);

  useEffect(() => { onMapStateRef.current = onMapState; }, [onMapState]);
  useEffect(() => { onTokenMoveRef.current = onTokenMove; }, [onTokenMove]);
  useEffect(() => { onTokenCreateRef.current = onTokenCreate; }, [onTokenCreate]);
  useEffect(() => { onTokenUpdateRef.current = onTokenUpdate; }, [onTokenUpdate]);
  useEffect(() => { onTokenDeleteRef.current = onTokenDelete; }, [onTokenDelete]);
  useEffect(() => { onChatMessageRef.current = onChatMessage; }, [onChatMessage]);
  useEffect(() => { onDiceRollRef.current = onDiceRoll; }, [onDiceRoll]);
  useEffect(() => { onMapChangeRef.current = onMapChange; }, [onMapChange]);
  useEffect(() => { onPlayersUpdateRef.current = onPlayersUpdate; }, [onPlayersUpdate]);

  // ── Stable copies of room identifiers for use inside closures ─────────────

  const campaignIdRef = useRef(campaignId);
  const mapIdRef = useRef(mapId);
  useEffect(() => { campaignIdRef.current = campaignId; }, [campaignId]);
  useEffect(() => { mapIdRef.current = mapId; }, [mapId]);

  // ── Socket lifecycle & event bindings ─────────────────────────────────────

  useEffect(() => {
    if (!accessToken) return;

    const socket = getOrCreateSocket(accessToken);
    socketRef.current = socket;

    // ── Room-join helper — called on every connect/reconnect ─────────────
    function joinRooms() {
      if (import.meta.env.DEV) {
        console.debug('[useMapSocket] joinRooms', {
          campaignId: campaignIdRef.current,
          mapId: mapIdRef.current,
          socketId: socket.id,
        });
      }
      socket.emit('campaign:join', { campaignId: campaignIdRef.current });
      if (mapIdRef.current) {
        socket.emit('map:join', { mapId: mapIdRef.current });
      }
    }

    // Register the persistent reconnect handler first, then do the initial
    // join. Using a single persistent `on('connect', …)` handler avoids the
    // duplicate-join race that occurred when the socket was already connected
    // at mount time and both socket.once() and socket.on() fired.
    socket.on('connect', joinRooms);

    // Initial join: if already connected call now, otherwise the 'connect'
    // handler above will fire once the handshake completes.
    if (socket.connected) {
      joinRooms();
    }

    // ── Domain event bindings ────────────────────────────────────────────
    // IMPORTANT: keep a stable reference to each handler lambda so that the
    // cleanup below can call socket.off(event, handler) to remove ONLY this
    // hook instance's listener.  Without a reference, socket.off(event) would
    // remove ALL listeners for the event, which silently kills the sibling
    // MapPageResolver hook that shares the same singleton socket.
    const onMapState    = (p: MapStatePayload) => onMapStateRef.current?.(p);
    const onTokenMove   = (p: TokenMovePayload) => onTokenMoveRef.current?.(p);
    const onTokenCreate = (p: TokenCreatePayload) => onTokenCreateRef.current?.(p);
    const onTokenUpdate = (p: TokenUpdatePayload) => onTokenUpdateRef.current?.(p);
    const onTokenDelete = (p: TokenDeletePayload) => onTokenDeleteRef.current?.(p);
    const onChatMessage = (p: ChatMessageBroadcast) => onChatMessageRef.current?.(p);
    const onDiceRoll    = (p: DiceRollBroadcast) => onDiceRollRef.current?.(p);
    const onMapChange   = (p: MapChangePayload) => {
      if (import.meta.env.DEV) {
        console.debug('[useMapSocket] map:change received', p, { socketId: socket.id });
      }
      onMapChangeRef.current?.(p);
    };
    const onPlayersUpdate = (p: CampaignPlayersUpdatePayload) => {
      if (import.meta.env.DEV) {
        console.debug('[useMapSocket] campaign:players_update received', p, { socketId: socket.id });
      }
      onPlayersUpdateRef.current?.(p);
    };

    socket.on('map:state',    onMapState);
    socket.on('token:move',   onTokenMove);
    socket.on('token:create', onTokenCreate);
    socket.on('token:update', onTokenUpdate);
    socket.on('token:delete', onTokenDelete);
    socket.on('chat:message', onChatMessage);
    socket.on('dice:roll',    onDiceRoll);
    socket.on('map:change',   onMapChange);
    socket.on('campaign:players_update', onPlayersUpdate);

    return () => {
      if (import.meta.env.DEV) {
        console.debug('[useMapSocket] cleanup — removing this instance\'s listeners', {
          campaignId: campaignIdRef.current,
          mapId: mapIdRef.current,
          socketId: socket.id,
        });
      }
      // Remove only THIS hook instance's specific listener functions.
      // Using socket.off(event) without a handler reference would strip ALL
      // listeners (including sibling hook instances sharing the same socket).
      socket.off('connect',  joinRooms);
      socket.off('map:state',    onMapState);
      socket.off('token:move',   onTokenMove);
      socket.off('token:create', onTokenCreate);
      socket.off('token:update', onTokenUpdate);
      socket.off('token:delete', onTokenDelete);
      socket.off('chat:message', onChatMessage);
      socket.off('dice:roll',    onDiceRoll);
      socket.off('map:change',   onMapChange);
      socket.off('campaign:players_update', onPlayersUpdate);

      if (mapIdRef.current) {
        socket.emit('map:leave', { mapId: mapIdRef.current });
      }
      socket.emit('campaign:leave', { campaignId: campaignIdRef.current });
    };
  // campaignId / mapId changes handled via refs to avoid reconnecting;
  // accessToken change legitimately requires a new socket.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken]);

  // ── When mapId prop changes, leave the old room and join the new one ─────
  const prevMapIdRef = useRef(mapId);
  const mapIdMountedRef = useRef(false);
  useEffect(() => {
    const socket = socketRef.current;
    const prevMapId = prevMapIdRef.current;

    // Skip the initial mount — the main lifecycle effect already emits
    // map:join (via joinRooms) for the initial mapId, so we must not
    // double-emit here.
    if (!mapIdMountedRef.current) {
      mapIdMountedRef.current = true;
      return;
    }

    // Leave the previous map room before joining the next one to avoid stale
    // subscriptions accumulating as the DM switches between maps.
    if (socket?.connected && prevMapId && prevMapId !== mapId) {
      socket.emit('map:leave', { mapId: prevMapId });
    }

    prevMapIdRef.current = mapId;

    if (socket?.connected && mapId) {
      socket.emit('map:join', { mapId });
    }
  }, [mapId]);

  // ── Emit helpers ──────────────────────────────────────────────────────────

  /** Emit a token move event to the server. */
  const emitTokenMove = useCallback(
    (tokenId: string, x: number, y: number) => {
      const socket = socketRef.current;
      if (!socket?.connected || !mapIdRef.current) return;
      socket.emit('token:move', { mapId: mapIdRef.current, tokenId, x, y });
    },
    // mapId handled via ref; no deps needed
    [],
  );

  /**
   * Emit a chat message to the server.
   * The server validates, stamps an id/timestamp and broadcasts back to the
   * campaign room (including the sender), so the authoritative message will
   * arrive via the `chat:message` event callback.
   */
  const emitChatMessage = useCallback(
    (content: string, type: 'text' | 'emote' = 'text') => {
      const socket = socketRef.current;
      if (!socket?.connected) return;
      socket.emit('chat:message', {
        campaignId: campaignIdRef.current,
        mapId: mapIdRef.current,
        type,
        content,
      });
    },
    [],
  );

  /**
   * Send a dice expression to the server for authoritative rolling.
   * The server evaluates the expression and broadcasts a `dice:roll` event
   * back to the campaign room with the official result.
   */
  const emitDiceRoll = useCallback(
    (expression: string) => {
      const socket = socketRef.current;
      if (!socket?.connected) return;
      socket.emit('dice:roll', {
        campaignId: campaignIdRef.current,
        mapId: mapIdRef.current,
        expression,
      });
    },
    [],
  );

  /**
   * DM emits this to change the active map for the campaign session.
   * Server persists and broadcasts map:change to all campaign room members.
   */
  const emitMapChange = useCallback(
    (mapId: string | null) => {
      const socket = socketRef.current;
      if (!socket?.connected) return;
      socket.emit('map:change', {
        campaignId: campaignIdRef.current,
        mapId,
      });
    },
    [],
  );

  return { emitTokenMove, emitChatMessage, emitDiceRoll, emitMapChange, socket: socketRef };
}
