// ---------------------------------------------------------------------------
// sessionStore — Zustand store for realtime session state — Phase 1
//
// This is the single source of truth for all realtime data that flows through
// the socket layer: tokens, chat messages, presence, active map ID, and player
// list.  HTTP fetches are used only for initial hydration of map metadata (grid
// settings, image URL) — not for the entities kept live by the socket.
//
// Design goals:
//  • ONE place to read rtTokens, chatMessages, presence — no local state copies
//  • Socket event handlers write here; components read from here via selectors
//  • No stale-closure risk: Zustand actions always read current state via `get`
//  • Scoped to a single campaign session; `reset()` on page leave
// ---------------------------------------------------------------------------

import { create } from 'zustand';
import type {
  MapToken,
  FogRegion,
  Wall,
  LightSource,
  TerrainZone,
  MapStatePayload,
  PresenceEntry,
  CampaignPlayer,
  InitiativeEntryPayload,
  TokenHpEntry,
} from '@nomenomen/shared';
import type { SessionChatMessage } from '../components/session/types';

// ── State shape ─────────────────────────────────────────────────────────────

export interface SessionStoreState {
  // ── Connection ──────────────────────────────────────────────────────────
  /** Whether the singleton socket is currently connected. */
  connected: boolean;
  /** Socket.io socket ID (changes on reconnect). */
  socketId: string | null;

  // ── Campaign scope ───────────────────────────────────────────────────────
  /** The campaign this session belongs to (set when the socket joins the room). */
  campaignId: string | null;
  /** The map currently displayed in the session (null = no active map). */
  activeMapId: string | null;
  /**
   * True once the server has confirmed campaign room membership (i.e. the first
   * `presence:update` for this campaign has arrived after `campaign:join`).
   * Gating `emitChatMessage` on this flag prevents messages from being silently
   * dropped by `assertCampaignMember` when the socket is connected but the
   * room-join handshake hasn't completed yet.
   * Reset to `false` on `reset()` so each new session starts clean.
   */
  campaignJoined: boolean;
  /** Campaign player list (from HTTP hydration then kept live by socket events). */
  players: CampaignPlayer[];
  /** Live presence data for all connected users in the campaign. */
  presence: PresenceEntry[];

  // ── Map scope ────────────────────────────────────────────────────────────
  /**
   * Authoritative token list maintained by the socket after `map:state`.
   * null = socket hasn't hydrated yet; consumers should fall back to HTTP data.
   */
  rtTokens: MapToken[] | null;
  /**
   * True once `hydrateMapState` has been called for the current map room.
   * Consumers use this to decide whether the socket-maintained fog/wall/light
   * arrays are authoritative or if they should fall back to HTTP-snapshot data.
   * Reset to `false` on `clearMapState()` and `reset()`.
   */
  mapHydrated: boolean;
  /** Fog regions — hydrated from map:state, updated by fog:* events. */
  fogRegions: FogRegion[];
  /** Walls — hydrated from map:state, updated by wall:* events. */
  walls: Wall[];
  /** Light sources — hydrated from map:state, updated by light:* events. */
  lightSources: LightSource[];
  /** Terrain zones — hydrated from map:state, updated by terrain:* events. */
  terrainZones: TerrainZone[];
  /**
   * Grid line opacity (0–1) broadcast by the server on map:state.
   * null = not yet received; consumers fall back to the map HTTP value.
   */
  rtGridOpacity: number | null;

  // ── Initiative / Combat ──────────────────────────────────────────────────
  /**
   * Authoritative initiative order broadcast by the DM via initiative:update.
   * Empty array = no active initiative tracker.
   * Scoped to the current map; cleared on clearMapState().
   */
  rtInitiative: InitiativeEntryPayload[];
  /**
   * Whether combat is currently active for the current map.
   * When false the initiative tracker entries are hidden from all clients.
   * Set to true by the DM via combat:start; false via combat:end.
   * Scoped to the current map; cleared on clearMapState().
   */
  combatActive: boolean;
  /**
   * DM-set HP overrides for tokens on the current map.
   * Key = tokenId, value = { current, max }.
   * Populated by token:hp_broadcast events; cleared on clearMapState().
   */
  tokenHpMap: Record<string, TokenHpEntry>;

  // ── Chat ─────────────────────────────────────────────────────────────────
  /** Append-only chat/dice log for the current campaign session. */
  chatMessages: SessionChatMessage[];

  // ── Game session lifecycle ───────────────────────────────────────────────
  /**
   * Whether a game session is currently active for this campaign.
   * Set to true by SESSION_STARTED; false by SESSION_ENDED.
   * When false, players see a "waiting for DM" screen instead of the map.
   */
  sessionActive: boolean;
  /** ISO-8601 timestamp when the current session started, or null. */
  sessionStartedAt: string | null;

  // ── Shop sync ─────────────────────────────────────────────────────────────
  /**
   * Monotonically increasing counter bumped on every shop:* socket event.
   * Included in the useShop query key so TanStack Query auto-refetches when
   * any shop mutation is broadcast via the socket layer.
   */
  shopSyncVersion: number;

  // ── Socket error ─────────────────────────────────────────────────────────
  /** Last socket error code, or null if none. */
  lastSocketError: string | null;

  // ── Actions ──────────────────────────────────────────────────────────────

  /** Called when the socket connects or reconnects. */
  setConnected: (connected: boolean, socketId?: string | null) => void;

  /** Set the active campaign ID for this session. */
  setCampaignId: (id: string) => void;

  /** Update the active map ID (from map:change event or local DM action). */
  setActiveMapId: (id: string | null) => void;

  /**
   * Mark that the server has confirmed campaign room membership.
   * Call once after the first `presence:update` for this campaign arrives.
   * This gates `emitChatMessage` to prevent silent drops before the join handshake completes.
   */
  setCampaignJoined: (joined: boolean) => void;

  /** Overwrite the player list (from HTTP campaign query or players_update event). */
  setPlayers: (players: CampaignPlayer[]) => void;

  /** Overwrite the presence list (from presence:update event). */
  setPresence: (entries: PresenceEntry[]) => void;

  /**
   * Fully replace map-scoped realtime state with the server's authoritative
   * snapshot (received from `map:state` on join / reconnect).
   */
  hydrateMapState: (payload: MapStatePayload) => void;

  /** Apply an incremental position update from `token:move`. */
  patchTokenPosition: (tokenId: string, x: number, y: number) => void;

  /** Apply a partial property update from `token:update`. */
  patchToken: (tokenId: string, changes: Partial<MapToken>) => void;

  /** Insert a token from `token:create` (idempotent — ignores duplicates). */
  addToken: (token: MapToken) => void;

  /** Remove a token from `token:delete`. */
  removeToken: (tokenId: string) => void;

  /**
   * Optimistically update a token's (x, y) before the socket round-trip.
   * Identical to patchToken but named explicitly for the optimistic-update path.
   */
  optimisticMoveToken: (tokenId: string, x: number, y: number) => void;

  // ── Fog region actions ───────────────────────────────────────────────────

  /** Insert a fog region from `fog:create` (idempotent — ignores duplicates). */
  addFogRegion: (region: FogRegion) => void;

  /** Apply a partial update from `fog:update`. */
  patchFogRegion: (fogRegionId: string, changes: Partial<FogRegion>) => void;

  /** Remove a fog region from `fog:delete`. */
  removeFogRegion: (fogRegionId: string) => void;

  // ── Wall actions ─────────────────────────────────────────────────────────

  /** Insert a wall from `wall:create` (idempotent — ignores duplicates). */
  addWall: (wall: Wall) => void;

  /** Apply a partial update from `wall:update`. */
  patchWall: (wallId: string, changes: Partial<Wall>) => void;

  /** Remove a wall from `wall:delete`. */
  removeWall: (wallId: string) => void;

  // ── Light source actions ─────────────────────────────────────────────────

  /** Insert a light source from `light:create` (idempotent — ignores duplicates). */
  addLightSource: (light: LightSource) => void;

  /** Apply a partial update from `light:update`. */
  patchLightSource: (lightSourceId: string, changes: Partial<LightSource>) => void;

  /** Remove a light source from `light:delete`. */
  removeLightSource: (lightSourceId: string) => void;

  // ── Terrain zone actions ─────────────────────────────────────────────────

  /** Insert a terrain zone from `terrain:create` (idempotent — ignores duplicates). */
  addTerrainZone: (zone: TerrainZone) => void;

  /** Apply a partial update from `terrain:update`. */
  patchTerrainZone: (terrainZoneId: string, changes: Partial<TerrainZone>) => void;

  /** Remove a terrain zone from `terrain:delete`. */
  removeTerrainZone: (terrainZoneId: string) => void;

  /**
   * Seed map-scoped state from HTTP data before the socket has hydrated.
   * This is a single atomic update to avoid N individual store updates
   * (which would trigger N re-renders during initial page load).
   *
   * Only seeds fields that are currently empty; does NOT overwrite if the
   * socket has already hydrated (check `mapHydrated` first).
   */
  seedFromHttpData: (data: {
    tokens?: MapToken[];
    fogRegions?: FogRegion[];
    walls?: Wall[];
    lightSources?: LightSource[];
    terrainZones?: TerrainZone[];
  }) => void;

  /** Replace the initiative tracker with the authoritative server broadcast. */
  setRtInitiative: (entries: InitiativeEntryPayload[]) => void;

  /** Set whether combat is currently active. */
  setCombatActive: (active: boolean) => void;

  /** Replace the token HP map with the authoritative server broadcast. */
  setTokenHpMap: (hpMap: Record<string, TokenHpEntry>) => void;

  /** Append a chat or dice-roll message (idempotent — ignores duplicate IDs). */
  addChatMessage: (msg: SessionChatMessage) => void;

  /** Bump the shop sync version counter (triggers useShop query refetch). */
  bumpShopSync: () => void;

  /** Record a socket error (clears automatically on next successful event). */
  setSocketError: (code: string | null) => void;

  /** Mark the game session as started (called on SESSION_STARTED event). */
  setSessionActive: (active: boolean, startedAt?: string | null) => void;

  /**
   * Clear chat history only (used when a session ends so the next session
   * starts with a clean chat log, without disturbing map/presence state).
   */
  clearChatHistory: () => void;

  /**
   * Clear all map-scoped state (rtTokens, fogRegions, walls, lightSources,
   * terrainZones) without touching campaign-scoped state (players, presence,
   * chatMessages, campaignId).  Call this before joining a new map room.
   */
  clearMapState: () => void;

  /**
   * Full reset — call on session page unmount to prevent stale data leaking
   * into subsequent sessions.
   */
  reset: () => void;
}

// ── Initial / empty state ────────────────────────────────────────────────────

const initialState: Omit<
  SessionStoreState,
  | 'setConnected'
  | 'setCampaignId'
  | 'setActiveMapId'
  | 'setCampaignJoined'
  | 'setPlayers'
  | 'setPresence'
  | 'hydrateMapState'
  | 'seedFromHttpData'
  | 'patchTokenPosition'
  | 'patchToken'
  | 'addToken'
  | 'removeToken'
  | 'optimisticMoveToken'
  | 'addFogRegion'
  | 'patchFogRegion'
  | 'removeFogRegion'
  | 'addWall'
  | 'patchWall'
  | 'removeWall'
  | 'addLightSource'
  | 'patchLightSource'
  | 'removeLightSource'
  | 'addTerrainZone'
  | 'patchTerrainZone'
  | 'removeTerrainZone'
  | 'setRtInitiative'
  | 'setCombatActive'
  | 'setTokenHpMap'
  | 'addChatMessage'
  | 'bumpShopSync'
  | 'setSocketError'
  | 'setSessionActive'
  | 'clearChatHistory'
  | 'clearMapState'
  | 'reset'
> = {
  connected: false,
  socketId: null,
  campaignId: null,
  activeMapId: null,
  campaignJoined: false,
  players: [],
  presence: [],
  rtTokens: null,
  mapHydrated: false,
  fogRegions: [],
  walls: [],
  lightSources: [],
  terrainZones: [],
  rtGridOpacity: null,
  rtInitiative: [],
  combatActive: false,
  tokenHpMap: {},
  chatMessages: [],
  shopSyncVersion: 0,
  sessionActive: false,
  sessionStartedAt: null,
  lastSocketError: null,
};

// ── Store ────────────────────────────────────────────────────────────────────

export const useSessionStore = create<SessionStoreState>()((set) => ({
  ...initialState,

  setConnected: (connected, socketId = null) =>
    set({ connected, socketId: connected ? socketId : null }),

  setCampaignId: (id) => set({ campaignId: id }),

  setActiveMapId: (id) => set({ activeMapId: id }),

  setCampaignJoined: (joined) => set({ campaignJoined: joined }),

  setPlayers: (players) => set({ players }),

  setPresence: (entries) => set({ presence: entries }),

  hydrateMapState: (payload) =>
    set({
      rtTokens: payload.tokens,
      mapHydrated: true,
      fogRegions: payload.fogRegions,
      walls: payload.walls,
      lightSources: payload.lightSources,
      terrainZones: payload.terrainZones,
      // Restore initiative order so a page refresh preserves combat state.
      rtInitiative: payload.initiative ?? [],
      // Restore combat state — combatActive is true when the initiative list is non-empty.
      combatActive: payload.combatActive ?? false,
      // Store grid opacity from server so all clients use the same value.
      rtGridOpacity: payload.gridOpacity ?? null,
      // Restore token HP overrides.
      tokenHpMap: payload.tokenHpMap ?? {},
      // Clear any previous socket error on successful hydration
      lastSocketError: null,
    }),

  // Atomic batch seed from HTTP data — avoids N individual set() calls which
  // would trigger N re-renders during initial page load.
  seedFromHttpData: (data) =>
    set((state) => {
      // Only seed if the socket hasn't already hydrated (check mapHydrated)
      // and the arrays are currently empty.
      const updates: Partial<SessionStoreState> = {};

      // Tokens: only seed if rtTokens is null (not yet hydrated by socket)
      if (data.tokens && data.tokens.length > 0 && state.rtTokens === null) {
        updates.rtTokens = data.tokens;
      }

      // Fog regions: only seed if the array is empty
      if (data.fogRegions && state.fogRegions.length === 0) {
        updates.fogRegions = data.fogRegions;
      }

      // Walls: only seed if the array is empty
      if (data.walls && state.walls.length === 0) {
        updates.walls = data.walls;
      }

      // Light sources: only seed if the array is empty
      if (data.lightSources && state.lightSources.length === 0) {
        updates.lightSources = data.lightSources;
      }

      // Terrain zones: only seed if the array is empty
      if (data.terrainZones && state.terrainZones.length === 0) {
        updates.terrainZones = data.terrainZones;
      }

      // Only update if there's something to update
      if (Object.keys(updates).length === 0) return state;
      return updates;
    }),

  patchTokenPosition: (tokenId, x, y) =>
    set((state) => {
      if (!state.rtTokens) return state;
      return {
        rtTokens: state.rtTokens.map((t) => (t.id === tokenId ? { ...t, x, y } : t)),
      };
    }),

  patchToken: (tokenId, changes) =>
    set((state) => {
      if (!state.rtTokens) return state;
      return {
        rtTokens: state.rtTokens.map((t) => (t.id === tokenId ? { ...t, ...changes } : t)),
      };
    }),

  addToken: (token) =>
    set((state) => {
      const existing = state.rtTokens ?? [];
      // Idempotency: skip if the token is already in the list
      if (existing.some((t) => t.id === token.id)) return state;
      return { rtTokens: [...existing, token] };
    }),

  removeToken: (tokenId) =>
    set((state) => {
      if (!state.rtTokens) return state;
      return { rtTokens: state.rtTokens.filter((t) => t.id !== tokenId) };
    }),

  optimisticMoveToken: (tokenId, x, y) =>
    set((state) => {
      if (!state.rtTokens) return state;
      return {
        rtTokens: state.rtTokens.map((t) => (t.id === tokenId ? { ...t, x, y } : t)),
      };
    }),

  // ── Fog region ──────────────────────────────────────────────────────────

  addFogRegion: (region) =>
    set((state) => {
      if (state.fogRegions.some((r) => r.id === region.id)) return state;
      return { fogRegions: [...state.fogRegions, region] };
    }),

  patchFogRegion: (fogRegionId, changes) =>
    set((state) => {
      const nextFogRegions = state.fogRegions.map((r) =>
        r.id === fogRegionId ? { ...r, ...changes } : r,
      );
      if (import.meta.env.DEV) {
        const before = state.fogRegions.find((r) => r.id === fogRegionId);
        const after = nextFogRegions.find((r) => r.id === fogRegionId);
        console.debug('[sessionStore:fog] patchFogRegion', {
          fogRegionId,
          found: !!before,
          beforeRevealed: before?.revealed,
          afterRevealed: after?.revealed,
          changedKeys: Object.keys(changes),
        });
      }
      return { fogRegions: nextFogRegions };
    }),

  removeFogRegion: (fogRegionId) =>
    set((state) => ({
      fogRegions: state.fogRegions.filter((r) => r.id !== fogRegionId),
    })),

  // ── Wall ─────────────────────────────────────────────────────────────────

  addWall: (wall) =>
    set((state) => {
      if (state.walls.some((w) => w.id === wall.id)) return state;
      return { walls: [...state.walls, wall] };
    }),

  patchWall: (wallId, changes) =>
    set((state) => ({
      walls: state.walls.map((w) => (w.id === wallId ? { ...w, ...changes } : w)),
    })),

  removeWall: (wallId) =>
    set((state) => ({
      walls: state.walls.filter((w) => w.id !== wallId),
    })),

  // ── Light source ──────────────────────────────────────────────────────────

  addLightSource: (light) =>
    set((state) => {
      if (state.lightSources.some((l) => l.id === light.id)) return state;
      return { lightSources: [...state.lightSources, light] };
    }),

  patchLightSource: (lightSourceId, changes) =>
    set((state) => ({
      lightSources: state.lightSources.map((l) =>
        l.id === lightSourceId ? { ...l, ...changes } : l,
      ),
    })),

  removeLightSource: (lightSourceId) =>
    set((state) => ({
      lightSources: state.lightSources.filter((l) => l.id !== lightSourceId),
    })),

  // ── Terrain zone ──────────────────────────────────────────────────────────

  addTerrainZone: (zone) =>
    set((state) => {
      if (state.terrainZones.some((z) => z.id === zone.id)) return state;
      return { terrainZones: [...state.terrainZones, zone] };
    }),

  patchTerrainZone: (terrainZoneId, changes) =>
    set((state) => ({
      terrainZones: state.terrainZones.map((z) =>
        z.id === terrainZoneId ? { ...z, ...changes } : z,
      ),
    })),

  removeTerrainZone: (terrainZoneId) =>
    set((state) => ({
      terrainZones: state.terrainZones.filter((z) => z.id !== terrainZoneId),
    })),

  setRtInitiative: (entries) => set({ rtInitiative: entries }),

  setCombatActive: (active) => set({ combatActive: active }),

  setTokenHpMap: (hpMap) => set({ tokenHpMap: hpMap }),

  addChatMessage: (msg) =>
    set((state) => {
      // Idempotency: server may echo to both campaign room and whisper targets
      if (state.chatMessages.some((m) => m.id === msg.id)) return state;
      return { chatMessages: [...state.chatMessages, msg] };
    }),

  bumpShopSync: () => set((state) => ({ shopSyncVersion: state.shopSyncVersion + 1 })),

  setSocketError: (code) => set({ lastSocketError: code }),

  setSessionActive: (active, startedAt = null) =>
    set({ sessionActive: active, sessionStartedAt: active ? (startedAt ?? null) : null }),

  clearChatHistory: () => set({ chatMessages: [] }),

  clearMapState: () =>
    set({
      rtTokens: null,
      mapHydrated: false,
      fogRegions: [],
      walls: [],
      lightSources: [],
      terrainZones: [],
      rtGridOpacity: null,
      rtInitiative: [],
      combatActive: false,
      tokenHpMap: {},
    }),

  reset: () => set({ ...initialState }),
}));
