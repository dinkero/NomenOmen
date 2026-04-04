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

export function getOrCreateSocket(token: string): AppSocket {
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
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 10_000,
  }) as AppSocket;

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

  useEffect(() => {
    if (!accessToken) return;

    const socket = getOrCreateSocket(accessToken);
    socketRef.current = socket;

    // ── Room-join helper — fired on every connect / reconnect ──────────────
    function joinRooms() {
      const store = useSessionStore.getState();
      if (import.meta.env.DEV) {
        console.debug('[useSessionSocket] joinRooms', {
          campaignId: campaignIdRef.current,
          mapId: mapIdRef.current,
          socketId: socket.id,
        });
      }
      store.setConnected(true, socket.id ?? null);
      socket.emit('campaign:join', { campaignId: campaignIdRef.current });
      if (mapIdRef.current) {
        socket.emit('map:join', { mapId: mapIdRef.current });
      }
    }

    // ── Event handlers (write to sessionStore) ─────────────────────────────

    const handleConnect = () => joinRooms();

    const handleDisconnect = () => {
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
      useSessionStore.getState().patchTokenPosition(payload.tokenId, payload.x, payload.y);
    };

    const handleTokenCreate = (payload: TokenCreatePayload) => {
      useSessionStore.getState().addToken(payload.token);
    };

    const handleTokenUpdate = (payload: TokenUpdatePayload) => {
      useSessionStore.getState().patchToken(payload.tokenId, payload.changes);
    };

    const handleTokenDelete = (payload: TokenDeletePayload) => {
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
      if (import.meta.env.DEV) {
        console.debug('[useSessionSocket] chat:message', {
          author: payload.message.username,
          content: payload.message.content,
          type: payload.message.type,
        });
      }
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
      };
      useSessionStore.getState().addChatMessage(msg);
    };

    const handleDiceRoll = (payload: DiceRollBroadcast) => {
      const { message, roll } = payload;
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
      useSessionStore.getState().addChatMessage(msg);

      // Resolve the 3D dice animation with server-authoritative face values.
      // ALL connected clients see the roll result overlay.
      // - Local roller: was already in 'pending' or 'rolling' state; resolve() lands dice.
      // - Spectators:   were in 'idle' state; we call setPending() to bring the overlay
      //   visible, then immediately resolve() in the next microtask so the settled phase
      //   fires after the overlay mounts (avoids the pending-effect vs settled-effect race).
      const dice3dState = useDice3DStore.getState();
      if (dice3dState.isEnabled) {
        const resolvePayload = {
          expression: roll.expression,
          dice: roll.dice,
          modifier: roll.modifier,
          total: roll.total,
          rollerName: message.username,
        };
        if (dice3dState.phase === 'idle') {
          // Spectator path: jump straight to settled (show banner only)
          dice3dState.resolve(resolvePayload);
        } else {
          // Roller path: already animating — land on authoritative values
          dice3dState.resolve(resolvePayload);
        }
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
      if (payload.campaignId === campaignIdRef.current) {
        useSessionStore.getState().setPresence(payload.users);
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
      joinRooms();
    }

    return () => {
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

      // Only emit leave events if still connected — avoids errors on page unload
      if (socket.connected) {
        if (mapIdRef.current) {
          socket.emit('map:leave', { mapId: mapIdRef.current });
        }
        socket.emit('campaign:leave', { campaignId: campaignIdRef.current });
      }

      useSessionStore.getState().setConnected(false);
    };
    // Intentionally omitting campaignId / mapId: changes handled via refs
    // and the secondary effect below. accessToken legitimately requires a new socket.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken]);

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

    if (!socket?.connected) return;

    if (prevMapId && prevMapId !== mapId) {
      socket.emit('map:leave', { mapId: prevMapId });
      useSessionStore.getState().clearMapState();
    }

    if (mapId) {
      socket.emit('map:join', { mapId });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapId]);

  // ── Emit helpers ──────────────────────────────────────────────────────────

  /** Move a token — optimistic update then socket emit. */
  const emitTokenMove = useCallback(
    (tokenId: string, x: number, y: number) => {
      const socket = socketRef.current;
      if (!socket?.connected || !mapIdRef.current) return;
      socket.emit('token:move', { mapId: mapIdRef.current, tokenId, x, y });
    },
    [],
  );

  /** Send a chat message — server echoes back via chat:message. */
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

  /** Roll dice — server evaluates and echoes back via dice:roll. */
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
   * DM changes the active map for the campaign session.
   * Server persists and broadcasts map:change to all campaign room members.
   */
  const emitMapChange = useCallback(
    (newMapId: string | null) => {
      const socket = socketRef.current;
      if (!socket?.connected) return;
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
