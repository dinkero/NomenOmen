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
//     `hydrateMapState` in sessionStore replaces `rtTokens` entirely — hydration path.
//  3. When any client moves a token, the server broadcasts `token:move`.
//     `patchTokenPosition` in sessionStore patches only the moved token's (x, y).
//  4. When the *local* player drags their token:
//     a. `optimisticMoveToken` applies an optimistic patch to `rtTokens`
//        immediately so the canvas snaps to the new position without waiting.
//     b. It emits `token:move` via the socket (which the server persists and
//        re-broadcasts to all clients including the mover).
//     c. When the server broadcast arrives back at this client it patches the
//        same token again — because it's idempotent (same x, y) this is
//        visually a no-op.
//     d. Phase-3: the HTTP useMoveToken fallback was removed. The socket layer
//        (with reconnection) is the sole persistence path for moves.
//  5. token:create / token:update / token:delete events are handled so the
//     token list stays coherent without a full page refresh.
//  6. map:change — handled entirely inside useSessionSocket: the hook emits
//     map:leave for the old room, clears rtTokens via clearMapState(), updates
//     sessionStore.activeMapId, then emits map:join for the new room.
//     MapPage reads activeMapId from the store — no component remount needed.
//
// Phase-2 change: MapPageResolver + MapPageInner merged into a single MapPage
// component.  The key={activeMapId} remount hack has been removed.  Panel state,
// initiative list, selected token, and chat history all survive map switches.
// ---------------------------------------------------------------------------

import { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import { useParams, useNavigate, Link } from 'react-router';
import { useQueryClient, useQueries } from '@tanstack/react-query';
import {
  useMapDetail,
  useUpdateToken,
  useMaps,
  useCreateToken,
  useDeleteToken,
  useUpdateMap,
} from '../hooks/useMaps';
import { useSessionSocket } from '../hooks/useSessionSocket';
import { useSessionStore } from '../stores/sessionStore';
import { useAuthStore } from '../stores/authStore';
import { useDice3DStore } from '../stores/dice3dStore';
import { useSessionData } from '../hooks/useSessionData';
import {
  useFullCharacter,
  useUpdateCharacter,
  useUpdateSpellSlot,
  useUpdateResource,
  useCastSpell,
  useShortRest,
  useLongRest,
  useAddItem,
  useUpdateItem,
  useDeleteItem,
  useUpdateCurrencies,
  useAddSpell,
  useCreateAttack,
  useCreateFeature,
  useCreateResource,
} from '../hooks/useCharacters';
import { getFullCharacter } from '../services/character.service';
import { useSrdSpells } from '../hooks/useSrd';
import { useCampaign, useSetActiveMap } from '../hooks/useCampaigns';
import { MapCanvas } from '../components/map/MapCanvas';
import type { CanvasToken } from '../components/map/types';
import type {
  MapToken,
  CampaignPlayer,
  CreateTokenInput,
  UpdateTokenInput,
  TokenType,
  SrdSpell,
  CharacterFullDetailResponse,
  AddItemInput,
  UpdateItemInput,
  UpdateCurrenciesInput,
  AddSpellInput,
  CreateAttackInput,
  CreateFeatureInput,
  CreateResourceInput,
  InitiativeEntryPayload,
  MapPingBroadcast,
  CampaignContentResolved,
} from '@nomenomen/shared';
import type { SessionChatMessage } from '../components/session/types';
import {
  SessionTopBar,
  PartyPanel,
  ChatWidget,
  DmToolbar,
  TokenBar,

  DmGridPanel,
  DmFogPanel,
  DmWallPanel,
  DmWallEditPanel,
  DmLightPanel,
  FloatingPanel,
  GameplayHud,
  TokenHud,
} from '../components/session';
import { ShopModal } from '../components/session/ShopModal';
import { DmShopPanel } from '../components/session/DmShopPanel';
import { DmBestiaryPanel } from '../components/session/DmBestiaryPanel';

import { Dice3DOverlay } from '../components/dice3d';
import type {
  DmTool,
  InitiativeEntry,
  GridPreviewState,
  OverlayPanelId,
} from '../components/session';
import type {
  FogToolOptions,
  WallToolOptions,
  LightToolOptions,
  DrawingCallbacks,
} from '../components/map/types';
import type { FogShape, WallType, DoorState, Point, Wall, TokenHpEntry } from '@nomenomen/shared';
import { useChatWidgetStore } from '../stores/chatWidgetStore';
import { getPresetImageUrl } from '../components/session/tokenPresets';
import { computeAllWallSplits } from '../components/map/wallUtils';
import { DmCombatHpSetupModal } from '../components/session/DmCombatHpSetupModal';
import {
  TokenConditionTooltip,
  type TokenHoverInfo,
} from '../components/session/TokenConditionTooltip';
import type { TokenHoverPayload } from '../components/map/types';

// ── Helpers ────────────────────────────────────────────────────────────────

/** MapToken → CanvasToken.
 *  HP bar data is no longer embedded here — it is applied by MapCanvas via the
 *  dedicated tokenHpMap prop and the fast-path updateHpBars() method, which
 *  avoids triggering a full token sync when only HP changes. */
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
//
// Phase-2: Merged MapPageResolver + MapPageInner into a single component.
//
// Active-map ownership:
//   • On initial load, `activeMapId` is determined from:
//     1. URL param (legacy /maps/:mapId route) — takes priority
//     2. sessionStore.activeMapId (if already set by a prior socket event)
//     3. HTTP campaign.activeMapId (initial hydration from React Query)
//   • After the socket connects, useSessionSocket.handleMapChange updates
//     sessionStore.activeMapId on every map:change event.  MapPage reads it
//     from the store via useSessionStore — no key= remount required.
//   • When the DM locally selects a map (emitMapChange), we also update the
//     store immediately for an optimistic local transition.
//
// Map data:
//   • useMapDetail re-fetches whenever activeMapId changes (React Query key).
//   • rtTokens is cleared by useSessionSocket before the new map:join, so
//     stale tokens from the previous map are never displayed.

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
    <MapPageCore
      campaignId={campaignId}
      urlMapId={urlMapId ?? null}
      userId={userId}
      username={username}
    />
  );
}

// ── Core (params guaranteed non-null) ─────────────────────────────────────
//
// Extracted so all hooks receive stable, non-nullable campaignId without
// relying on non-null assertions. This is a thin wrapper — no key= remount.

interface MapPageCoreProps {
  campaignId: string;
  /** Map ID from the URL (legacy route), or null for the session route. */
  urlMapId: string | null;
  userId: string | undefined;
  username: string;
}

function MapPageCore({ campaignId, urlMapId, userId, username }: MapPageCoreProps) {
  // ── Campaign HTTP data ────────────────────────────────────────────────────

  const campaignQuery = useCampaign(campaignId);
  const campaignActiveMapId = campaignQuery.data?.campaign?.activeMapId ?? null;
  const isDm = campaignQuery.data?.campaign?.dmUserId === userId;

  // ── Active-map ID resolution ──────────────────────────────────────────────
  //
  // Priority for initial value:
  //   1. URL param (legacy /maps/:mapId route)
  //   2. sessionStore.activeMapId (set by a prior socket map:change event if
  //      this component mounts while a socket session is already live)
  //   3. HTTP campaign.activeMapId (typical initial load)
  //
  // After mount the store is the authoritative source: useSessionSocket writes
  // to it on every map:change event, and we read it here reactively.

  const storeActiveMapId = useSessionStore((s) => s.activeMapId);
  const setStoreActiveMapId = useSessionStore((s) => s.setActiveMapId);
  const setStorePlayers = useSessionStore((s) => s.setPlayers);
  const resetSessionStore = useSessionStore((s) => s.reset);

  // Reset the session store and chat widget store when the page unmounts so
  // stale chat messages, tokens, presence, and unread counts from this session
  // don't bleed into the next session.
  useEffect(() => {
    return () => {
      resetSessionStore();
      useChatWidgetStore.getState().reset();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Seed the store from the HTTP campaign query on initial load.
  // We only write when the store doesn't have a value yet (or when urlMapId
  // overrides it from the legacy route) to avoid overwriting a socket-fresh value.
  useEffect(() => {
    if (urlMapId) {
      // Legacy URL route always wins — keep store in sync with the URL param
      setStoreActiveMapId(urlMapId);
    } else if (useSessionStore.getState().activeMapId === null && campaignActiveMapId !== null) {
      // Only seed from HTTP when the socket hasn't set a value yet.
      // We read the store state directly (not the selector value) to get the
      // snapshot at effect-run time — avoids overwriting a socket-fresh value
      // that may have arrived between render and effect execution.
      setStoreActiveMapId(campaignActiveMapId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlMapId, campaignActiveMapId]);

  // Seed sessionStore.players from the HTTP campaign query (initial hydration).
  // The socket's campaign:players_update will keep it live afterward.
  const httpPlayers = campaignQuery.data?.players;
  useEffect(() => {
    if (httpPlayers && httpPlayers.length > 0 && useSessionStore.getState().players.length === 0) {
      setStorePlayers(httpPlayers);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [httpPlayers]);

  // The effective active map ID:
  //  - If on the legacy route, urlMapId is always authoritative.
  //  - Otherwise the store value (driven by socket events and local updates).
  const activeMapId: string | null = urlMapId ?? storeActiveMapId;

  // For non-DM players, don't join the map room until the session is active.
  // This prevents the server from sending the full map:state (tokens, walls,
  // fog, lights) which triggers the expensive PixiJS + visibility polygon
  // initialisation — the main cause of the player-side browser freeze.
  // The socket still joins the campaign room so it can receive session:started.
  const sessionActive = useSessionStore((s) => s.sessionActive);
  const socketMapId = isDm ? activeMapId : sessionActive ? activeMapId : null;

  // ── Realtime socket (single instance for the whole page) ─────────────────
  //
  // useSessionSocket handles ALL events by writing to sessionStore directly.
  // It also handles mapId transitions: when activeMapId changes (from store),
  // the hook's secondary effect emits map:leave / map:join automatically.

  // Flag set when the player clicks the initiative button in the HUD.
  // Consumed once when the dice result is finalised (animationComplete or ack).
  const pendingInitiativeRollRef = useRef(false);

  // incomingPings: array of pings received from the server; passed to MapCanvas.
  // We append to it and MapCanvas consumes each entry to trigger the animation.
  const [incomingPings, setIncomingPings] = useState<
    Array<{ pingId: string; x: number; y: number; color: string | null }>
  >([]);

  const handleMapPingReceived = useCallback((payload: MapPingBroadcast) => {
    setIncomingPings((prev) => [
      ...prev,
      {
        pingId: payload.pingId,
        x: payload.position.x,
        y: payload.position.y,
        color: payload.color ?? null,
      },
    ]);
  }, []);

  const {
    emitTokenMove,
    emitChatMessage,
    emitDiceRoll,
    emitMapChange,
    emitInitiativeSet,
    emitCombatStart,
    emitCombatEnd,
    emitFogCreate,
    emitFogUpdate,
    emitFogDelete,
    emitWallCreate,
    emitWallUpdate,
    emitWallDelete,
    emitLightCreate,
    emitLightDelete,
    emitMapPing,
    emitTokenHpUpdate,
    emitSessionStart,
    emitSessionEnd,
    emitLongRest,
    emitShortRest,
  } = useSessionSocket({ campaignId, mapId: socketMapId, onMapPing: handleMapPingReceived });

  // ── HTTP map data ─────────────────────────────────────────────────────────
  //
  // Re-fetches automatically when activeMapId changes (it's part of the query key).

  const { data, isLoading, error } = useMapDetail(campaignId, activeMapId ?? '');
  const createTokenMutation = useCreateToken(campaignId, activeMapId ?? '');
  const deleteTokenMutation = useDeleteToken(campaignId, activeMapId ?? '');
  const updateTokenMutation = useUpdateToken(campaignId, activeMapId ?? '');
  const updateMapMutation = useUpdateMap(campaignId, activeMapId ?? '');
  // HTTP fallback for active-map changes — used alongside the socket emit so
  // changes persist even if the socket hasn't completed the handshake yet.
  const setActiveMapMutation = useSetActiveMap(campaignId);

  // Maps list — needed for the DM map selector in the top bar
  const mapsQuery = useMaps(campaignId);
  const maps = mapsQuery.data ?? [];

  // ── Realtime token + chat state — read from sessionStore ──────────────────
  //
  // `rtTokens`:
  //   - null  → socket hasn't sent map:state yet; fall back to HTTP tokens
  //   - array → socket has hydrated; this is the single source of truth
  //
  // We seed rtTokens from HTTP data on first load via a store interaction
  // so the canvas renders tokens immediately without waiting for the socket.

  const rtTokens = useSessionStore((s) => s.rtTokens);
  const chatMessages = useSessionStore((s) => s.chatMessages);
  // sessionActive is read earlier (before useSessionSocket) to gate map:join
  const sessionStartedAt = useSessionStore((s) => s.sessionStartedAt);
  const mapHydrated = useSessionStore((s) => s.mapHydrated);
  const fogRegions = useSessionStore((s) => s.fogRegions);
  const walls = useSessionStore((s) => s.walls);
  const lightSources = useSessionStore((s) => s.lightSources);
  const terrainZones = useSessionStore((s) => s.terrainZones);
  const rtInitiative = useSessionStore((s) => s.rtInitiative);
  const combatActive = useSessionStore((s) => s.combatActive);
  const rtGridOpacity = useSessionStore((s) => s.rtGridOpacity);
  const tokenHpMap = useSessionStore((s) => s.tokenHpMap);
  const seedFromHttpData = useSessionStore((s) => s.seedFromHttpData);

  // Declared early so it can be used for characterHpMap and later for mutations.
  const queryClient = useQueryClient();

  // ── Hydration: seed store from HTTP data before socket hydrates ──────────
  //
  // Fog regions, walls, light sources, and terrain zones arrive in the HTTP
  // response alongside tokens.  We seed the sessionStore from the HTTP
  // snapshot so the canvas renders fog/walls/lights immediately without
  // waiting for the socket `map:state` event.  Each `add*` action is
  // idempotent (skips duplicates by ID), so seeding is safe even if the
  // socket hydration has already arrived.
  //
  // Once the socket sends `map:state`, `hydrateMapState` atomically replaces
  // all store arrays — from that point on the socket is the sole authority.
  //
  // Components read fog/walls/lights/terrain DIRECTLY from the store at all
  // times.  There is no conditional fallback to HTTP data.  This ensures
  // incremental socket events (fog:create, fog:update, etc.) always mutate
  // the same data source the canvas is reading.

  // Seed sessionStore from HTTP data before socket hydrates.
  // Uses seedFromHttpData for a single atomic batch update, avoiding N
  // individual store updates which would trigger N re-renders during load.
  // The socket's hydrateMapState will overwrite these once it arrives.
  useEffect(() => {
    if (mapHydrated) return; // socket already hydrated — don't overwrite
    seedFromHttpData({
      tokens: data?.tokens,
      fogRegions: data?.fogRegions,
      walls: data?.walls,
      lightSources: data?.lightSources,
      terrainZones: data?.terrainZones,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.tokens, data?.fogRegions, data?.walls, data?.lightSources, data?.terrainZones]);

  // ── Chat / dice action handlers ───────────────────────────────────────────

  /**
   * Called by ChatWidget when the user sends a text message.
   * Emits the message to the server; authoritative echo lands via handleChatMessage.
   * The `pendingId` is forwarded to `emitChatMessage` so the server can echo it
   * back in the broadcast, enabling the sender to identify and drop its
   * optimistic local copy without heuristics.
   */
  const handleSendChatMessage = useCallback(
    (content: string, pendingId: string) => {
      emitChatMessage(content, 'text', pendingId);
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
   * campaign room members, causing their activeMapId in the store to update.
   * We also update the store locally (optimistic) so the DM sees the switch
   * immediately without waiting for the server round-trip.
   *
   * Note: useSessionSocket's mapId-change effect handles the room transition
   * (map:leave / clearMapState / map:join) automatically when activeMapId
   * changes — no explicit room management needed here.
   */
  const handleDmMapChange = useCallback(
    (newMapId: string | null) => {
      if (import.meta.env.DEV) {
        console.debug('[MapPage] handleDmMapChange', {
          newMapId,
          prevActiveMapId: activeMapId,
          campaignId,
        });
      }
      // Optimistic local update — store update drives activeMapId reactively
      setStoreActiveMapId(newMapId);
      // Primary path: socket emit (server persists + broadcasts to all clients)
      emitMapChange(newMapId);
      // Safety net: also persist via HTTP in case socket isn't connected yet
      // (race window on page load before handshake completes).
      // The server will emit map:change socket event regardless of path.
      if (newMapId) {
        setActiveMapMutation.mutate(newMapId);
      }
    },
    [emitMapChange, setStoreActiveMapId, setActiveMapMutation],
  );

  // ── Derived token list for the canvas ─────────────────────────────────────
  //
  // Priority: rtTokens (from socket) > data.tokens (from HTTP initial load)
  // rtTokens is seeded from HTTP data above, so after first render this is
  // always the socket-maintained list.
  //
  // Memoized to avoid creating a new array reference on every render — the
  // MapCanvas token-sync effect depends on this reference and triggers an
  // expensive visibility polygon recomputation each time it changes.

  const tokens: CanvasToken[] = useMemo(
    () => (rtTokens ?? data?.tokens ?? []).map((t) => toCanvasToken(t)),
    [rtTokens, data?.tokens],
  );

  // ── Session state (campaign info, party list, initiative) ─────────────────

  // Collect all character IDs from player tokens on the map — includes tokens
  // belonging to players who are not currently in the session.
  const playerCharacterIds = useMemo(() => {
    const ids = new Set<string>();
    for (const t of tokens) {
      if (t.tokenType === 'character' && t.characterId) ids.add(t.characterId);
    }
    // Also include characters from campaign player roster (covers players whose
    // token may not yet be on the map).
    for (const p of campaignQuery.data?.players ?? []) {
      if (p.characterId) ids.add(p.characterId);
    }
    return [...ids];
  }, [tokens, campaignQuery.data?.players]);

  // Fetch full character data for every player character on the map.
  // useQueries fires one request per characterId, all sharing the same cache
  // key as useFullCharacter — so results are shared across the component.
  // Absent players' characters are fetched here so their HP is always visible.
  const playerCharacterQueries = useQueries({
    queries: playerCharacterIds.map((id) => ({
      queryKey: ['characters', id, 'full'],
      queryFn: () => getFullCharacter(id),
      staleTime: 30_000,
    })),
  });

  // Build characterId → HP map from the query results (live, not cache snapshot).
  const characterHpMap = useMemo(() => {
    const map: Record<string, { current: number; max: number; temp: number }> = {};
    playerCharacterIds.forEach((id, i) => {
      const data = playerCharacterQueries[i]?.data;
      if (data?.character) {
        map[id] = {
          current: data.character.hitPointsCurrent,
          max: data.character.hitPointsMax,
          temp: data.character.hitPointsTemp ?? 0,
        };
      }
    });
    return map;
  }, [playerCharacterIds, playerCharacterQueries]);

  // When the socket broadcasts a token:hp_update (anyone edits HP), patch the
  // React Query cache for that token's character so all clients see the change
  // immediately — without waiting for a stale-time expiry or page refresh.
  useEffect(() => {
    for (const t of tokens) {
      if (t.tokenType !== 'character' || !t.characterId) continue;
      const liveHp = tokenHpMap[t.id];
      if (!liveHp) continue;
      queryClient.setQueryData<CharacterFullDetailResponse>(
        ['characters', t.characterId, 'full'],
        (old) => {
          if (!old) return old;
          return {
            ...old,
            character: {
              ...old.character,
              hitPointsCurrent: liveHp.current,
              hitPointsMax: liveHp.max,
              hitPointsTemp: liveHp.temp ?? old.character.hitPointsTemp,
            },
          };
        },
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tokenHpMap]);

  const { session, party, initiative } = useSessionData({
    campaignId,
    mapId: activeMapId,
    map: data?.map ?? null,
    tokens,
    characterHpMap,
  });

  // ── Player token identification via campaign_players.characterId ──────────
  //
  // The campaign query is already cached, so this re-use does NOT trigger an
  // additional network request.

  const myPlayer =
    !isDm && userId
      ? (campaignQuery.data?.players ?? []).find((p) => p.userId === userId)
      : undefined;
  const myCharacterId = myPlayer?.characterId ?? null;

  const playerToken =
    !session.isDm && myCharacterId
      ? tokens.find((t) => t.characterId === myCharacterId)
      : !session.isDm && userId
        ? // Fallback: first character token (handles case where character wasn't assigned)
          tokens.find((t) => t.tokenType === 'character' && t.characterId !== null)
        : undefined;
  const playerTokenId = playerToken?.id;

  // ── Canvas interaction handlers ───────────────────────────────────────────

  const [selectedTokenId, setSelectedTokenId] = useState<string | null>(null);
  // Token hover state — drives the condition tooltip overlay
  const [tokenHoverInfo, setTokenHoverInfo] = useState<TokenHoverInfo | null>(null);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const [selectedWallId, setSelectedWallId] = useState<string | null>(null);
  const [showCombatHpModal, setShowCombatHpModal] = useState(false);

  // Store actions used for optimistic updates
  const optimisticMoveToken = useSessionStore((s) => s.optimisticMoveToken);
  const patchToken = useSessionStore((s) => s.patchToken);

  /**
   * Called by TokenLayer when the player finishes dragging their token.
   *
   * Flow:
   *  1. Optimistic update — patch the store immediately so the canvas doesn't
   *     snap back while waiting for the WS round-trip.
   *  2. Socket emit  — server persists + broadcasts to all clients.
   *
   * Phase-3: the HTTP useMoveToken fallback was removed.  The socket layer
   * (with built-in reconnection) is the sole persistence path for token moves.
   * The server broadcasts token:move back to all clients (including the mover),
   * which re-patches the store — this is a no-op since the coordinates are the
   * same as the optimistic update.
   */
  const handleCanvasTokenMove = useCallback(
    (tokenId: string, x: number, y: number) => {
      if (import.meta.env.DEV) {
        console.debug('[MapPage] handleCanvasTokenMove', { tokenId, x, y, activeMapId });
      }
      // 1. Optimistic update directly in sessionStore
      optimisticMoveToken(tokenId, x, y);

      // 2. Socket emit (server will re-broadcast to all clients, including us)
      emitTokenMove(tokenId, x, y);
    },
    [optimisticMoveToken, emitTokenMove],
  );

  const handleTokenHover = useCallback(
    (payload: TokenHoverPayload | null) => {
      if (!payload) {
        setTokenHoverInfo(null);
        return;
      }
      const tok = tokens.find((t) => t.id === payload.tokenId);
      if (!tok) {
        setTokenHoverInfo(null);
        return;
      }
      // Only show tooltip if token has conditions (excluding npc_status internal tag)
      const hasConds = tok.conditions?.some((c) => c.startsWith('cond:'));
      if (!hasConds) {
        setTokenHoverInfo(null);
        return;
      }
      setTokenHoverInfo({
        tokenId: payload.tokenId,
        tokenLabel: tok.label,
        conditions: tok.conditions ?? [],
        screenX: payload.screenX,
        screenY: payload.screenY,
      });
    },
    [tokens],
  );

  const handleTokenSelect = useCallback(
    (id: string | null) => {
      setSelectedTokenId(id);
      // Clicking a token deselects any selected wall
      setSelectedWallId(null);

      // Synchronously update activeCharacterId in the same React batch so that
      // TokenHud's key (which includes activeCharacterId) only changes once,
      // preventing a spurious intermediate remount that would reset aurasExpanded.
      //
      // Without this, the useEffect([selectedTokenId]) that calls
      // setActiveCharacterId runs one tick later, causing two renders:
      //   1. key = "char1-npcId"  (intermediate — wrong character still loaded)
      //   2. key = "none-npcId"   (correct — remounts TokenHud, resets state)
      // If the user clicks "Auras" between these two renders, the remount in
      // render 2 collapses the aura section.
      if (!isDm) return; // players don't drive activeCharacterId from here
      if (id === null) return; // deselect: keep existing character shown
      const clickedToken = tokens.find((t) => t.id === id);
      if (!clickedToken) return;
      const charId = clickedToken.characterId ?? null;
      if (charId) {
        setActiveCharacterId(charId);
        setOpenPanels((prev) => {
          const next = new Set(prev);
          next.add('sheet');
          return next;
        });
      } else {
        // NPC token — clear any previously inspected character
        setActiveCharacterId(null);
      }
    },
    [isDm, tokens],
  );

  /**
   * Called by MapCanvas when the DM drops a token from the Token Bar.
   *
   * Resolves an imageUrl for the token:
   *  - NPC/object presets: converts the react-icon to an SVG data URL via
   *    `getPresetImageUrl(presetId)` so the PixiJS sprite shows the same icon.
   *  - Character tokens: uses the portrait URL forwarded from the drag data.
   *
   * Then constructs a CreateTokenInput and fires the HTTP creation mutation.
   */
  const handleTokenDrop = useCallback(
    (
      data: {
        presetId?: string;
        imageUrl?: string;
        color?: string;
        label: string;
        tokenType: TokenType;
        width: number;
        height: number;
        characterId?: string;
        /** Monster HP average — present when dragged from bestiary. */
        hpAverage?: number;
        /** Monster HP formula — present when dragged from bestiary. */
        hpFormula?: string | null;
        /** Monster AC — present when dragged from bestiary. */
        ac?: number;
        /** Monster CR — present when dragged from bestiary. */
        cr?: string;
        /** Content library ID — present when dragged from bestiary. */
        monsterId?: string;
      },
      gridX: number,
      gridY: number,
    ) => {
      if (import.meta.env.DEV) {
        console.debug('[MapPage] handleTokenDrop', { data, gridX, gridY });
      }

      // Resolve the image URL:
      //  1. Preset icon → generate SVG data URL from the preset registry
      //  2. Character portrait → use the URL forwarded in the drag data
      //  3. Otherwise → no image (falls back to coloured circle)
      let resolvedImageUrl: string | undefined;
      if (data.presetId) {
        resolvedImageUrl = getPresetImageUrl(data.presetId) ?? undefined;
      } else if (data.imageUrl) {
        resolvedImageUrl = data.imageUrl;
      }

      const input: CreateTokenInput = {
        tokenType: data.tokenType,
        label: data.label,
        x: gridX,
        y: gridY,
        width: data.width,
        height: data.height,
      };
      if (data.characterId) {
        input.characterId = data.characterId;
      }
      if (resolvedImageUrl) {
        input.imageUrl = resolvedImageUrl;
      }
      if (data.color) {
        input.color = data.color;
      }
      if (data.monsterId) {
        input.bestiaryId = data.monsterId;
      }
      // If this is a bestiary token with HP, emit token:hp_update after creation
      const bestiaryHp = data.hpAverage;
      if (bestiaryHp && bestiaryHp > 0) {
        createTokenMutation.mutate(input, {
          onSuccess: (createdToken) => {
            const tokenId = createdToken?.token?.id;
            if (tokenId) {
              emitTokenHpUpdate({ [tokenId]: { current: bestiaryHp, max: bestiaryHp } });
            }
          },
        });
      } else {
        createTokenMutation.mutate(input);
      }
    },
    [createTokenMutation, emitTokenHpUpdate],
  );

  /**
   * Called by the TokenBar "Place" button when the DM clicks to place a
   * player character token at a default grid position (center of the map).
   * Passes the player's portrait URL so the token renders with their image.
   */
  const handlePlacePlayer = useCallback(
    (player: CampaignPlayer) => {
      if (!player.characterId) return;

      const gridWidth = data?.map?.gridWidth ?? 30;
      const gridHeight = data?.map?.gridHeight ?? 30;
      const centerX = Math.floor(gridWidth / 2);
      const centerY = Math.floor(gridHeight / 2);

      const input: CreateTokenInput = {
        characterId: player.characterId,
        tokenType: 'character',
        label: player.characterName ?? player.username ?? 'Player',
        x: centerX,
        y: centerY,
        width: 1,
        height: 1,
      };

      // Include portrait URL if available
      if (player.portraitUrl) {
        input.imageUrl = player.portraitUrl;
      }

      if (import.meta.env.DEV) {
        console.debug('[MapPage] handlePlacePlayer', { player: player.username, input });
      }

      createTokenMutation.mutate(input);
    },
    [createTokenMutation, data?.map?.gridWidth, data?.map?.gridHeight],
  );

  /**
   * Called by DmBestiaryPanel "Add to Map" button — places a monster token
   * at the map center with the monster's image and emits HP.
   */
  const handleBestiaryAddToMap = useCallback(
    (monster: CampaignContentResolved) => {
      const d = monster.resolvedData;
      const gridWidth = data?.map?.gridWidth ?? 30;
      const gridHeight = data?.map?.gridHeight ?? 30;
      const centerX = Math.floor(gridWidth / 2);
      const centerY = Math.floor(gridHeight / 2);

      // Resolve size → grid dimensions
      const SIZE_DIMS: Record<string, number> = {
        T: 1, S: 1, M: 1, L: 2, H: 3, G: 4,
        Tiny: 1, Small: 1, Medium: 1, Large: 2, Huge: 3, Gargantuan: 4,
      };
      const dim = SIZE_DIMS[String(d.size ?? 'M')] ?? 1;

      // Use token image, falling back to fluff art
      const imageUrl = d.tokenUrl ? String(d.tokenUrl)
        : d.fluffImageUrl ? String(d.fluffImageUrl)
        : undefined;

      const input: CreateTokenInput = {
        tokenType: 'npc',
        label: monster.name,
        x: centerX,
        y: centerY,
        width: dim,
        height: dim,
      };
      if (imageUrl) input.imageUrl = imageUrl;
      input.bestiaryId = monster.id;

      if (import.meta.env.DEV) {
        console.debug('[MapPage] handleBestiaryAddToMap', { monster: monster.name, input });
      }

      const hp = Number(d.hp) || 0;
      createTokenMutation.mutate(input, {
        onSuccess: (createdToken) => {
          const tokenId = createdToken?.token?.id;
          if (hp > 0 && tokenId) {
            emitTokenHpUpdate({ [tokenId]: { current: hp, max: hp } });
          }
        },
      });
    },
    [createTokenMutation, data?.map?.gridWidth, data?.map?.gridHeight, emitTokenHpUpdate],
  );

  /**
   * Called by DmTokenEditPanel when the DM edits token properties.
   *
   * Flow:
   *  1. Optimistic update — patch the store immediately so the canvas reflects
   *     the change without waiting for the HTTP round-trip.
   *  2. HTTP mutation — persists the change to the server.  The server will
   *     broadcast a token:update event that patches the store again (idempotent).
   */
  const handleUpdateToken = useCallback(
    (tokenId: string, input: UpdateTokenInput) => {
      if (import.meta.env.DEV) {
        console.debug('[MapPage] handleUpdateToken', {
          tokenId,
          changedKeys: Object.keys(input),
          activeMapId,
        });
      }
      // 1. Optimistic update directly in sessionStore
      patchToken(tokenId, input as Partial<MapToken>);

      // 2. HTTP persistence
      updateTokenMutation.mutate({ tokenId, input });
    },
    [patchToken, updateTokenMutation],
  );

  /**
   * Called by DmTokenEditPanel when the DM updates HP for the selected token.
   * Broadcasts the HP change to all clients via token:hp_update.
   */
  const handleUpdateTokenHp = useCallback(
    (tokenId: string, hp: TokenHpEntry) => {
      emitTokenHpUpdate({ [tokenId]: hp });
    },
    [emitTokenHpUpdate],
  );

  // Derive the selected token object for the edit panel
  const selectedToken = selectedTokenId
    ? (tokens.find((t) => t.id === selectedTokenId) ?? null)
    : null;

  // Derive the selected wall object for the wall edit panel
  const selectedWall = selectedWallId ? (walls.find((w) => w.id === selectedWallId) ?? null) : null;

  // ── DM toolbar ────────────────────────────────────────────────────────────
  //
  // The 'grid' tool acts as a toggle for the DmGridPanel — selecting it opens
  // the panel, re-selecting it (or cancelling) closes it.

  const [activeTool, setActiveTool] = useState<DmTool>('select');
  // Players also need a limited tool mode (ping only)
  const [playerActiveTool, setPlayerActiveTool] = useState<'select' | 'ping'>('select');
  // DM bestiary panel open state is now driven by openPanels ('bestiary')

  // 'P' key toggles player ping mode (non-DM only)
  useEffect(() => {
    if (session.isDm) return;
    const handler = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName ?? '';
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'p' || e.key === 'P') {
        setPlayerActiveTool((t) => (t === 'ping' ? 'select' : 'ping'));
      }
      if (e.key === 'Escape') {
        setPlayerActiveTool('select');
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [session.isDm]);

  // DM tool keyboard shortcuts: S=select, W=wall, F=fog, L=light, E=eraser, P=ping
  useEffect(() => {
    if (!session.isDm) return;
    const handler = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName ?? '';
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      switch (e.key) {
        case 's':
        case 'S':
          setActiveTool('select');
          break;
        case 'w':
        case 'W':
          setActiveTool('wall');
          break;
        case 'f':
        case 'F':
          setActiveTool('fog');
          break;
        case 'l':
        case 'L':
          setActiveTool('light');
          break;
        case 'e':
        case 'E':
          setActiveTool('eraser');
          break;
        case 'p':
        case 'P':
          setActiveTool('ping');
          break;
        case 'Escape':
          setActiveTool('select');
          break;
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [session.isDm]);

  // ── DM grid settings panel ────────────────────────────────────────────────
  //
  // `gridPreview` — local override values while the panel is open;
  //                 drives MapCanvas in real-time without persisting.
  //                 null means "use values from map object directly".
  //
  // gridPanelOpen is derived from openPanels — declared after openPanels below.

  const [gridPreview, setGridPreview] = useState<GridPreviewState | null>(null);
  // Grid opacity persists across panel open/close for the session (not saved to DB).
  const [sessionGridOpacity, setSessionGridOpacity] = useState<number | undefined>(undefined);

  // Clear wall selection whenever the drawing tool changes.
  useEffect(() => {
    setSelectedWallId(null);
  }, [activeTool]);

  const handleToolChange = useCallback((tool: DmTool) => {
    setActiveTool(tool);
  }, []);

  const handleGridPreview = useCallback((values: GridPreviewState) => {
    setGridPreview(values);
  }, []);

  const handleGridApply = useCallback(
    (values: GridPreviewState) => {
      // Save opacity locally for immediate feedback while HTTP round-trip completes
      if (values.gridOpacity !== undefined) {
        setSessionGridOpacity(values.gridOpacity);
      }
      // Persist all grid settings including opacity to DB so all clients receive
      // the correct value when they join via map:state
      updateMapMutation.mutate(
        {
          gridCellPx: values.gridCellPx,
          gridOffsetX: values.gridOffsetX,
          gridOffsetY: values.gridOffsetY,
          ...(values.gridOpacity !== undefined ? { gridOpacity: values.gridOpacity } : {}),
          ...(values.gridCellFeet !== undefined ? { gridCellFeet: values.gridCellFeet } : {}),
        },
        {
          onSuccess: () => {
            // Clear preview and close grid panel
            setGridPreview(null);
            handleClosePanel('grid');
          },
        },
      );
    },
    [updateMapMutation],
  );

  const handleGridCancel = useCallback(() => {
    setGridPreview(null);
    handleClosePanel('grid');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Fog / Wall / Light tool options ──────────────────────────────────────

  const [fogToolOptions, setFogToolOptions] = useState<FogToolOptions>({
    shape: 'rectangle',
    revealOnDraw: false,
  });
  /** When true, dragging on the canvas in fog mode erases fog regions. */
  const [fogEraseMode, setFogEraseMode] = useState(false);

  // Reset erase mode when the fog tool is deactivated.
  useEffect(() => {
    if (activeTool !== 'fog') setFogEraseMode(false);
  }, [activeTool]);

  const [wallToolOptions, setWallToolOptions] = useState<WallToolOptions>({
    wallType: 'wall',
    doorState: 'closed',
    blocksVision: true,
    blocksMovement: true,
  });

  const [lightToolOptions, setLightToolOptions] = useState<LightToolOptions>({
    brightRadius: 4,
    dimRadius: 8,
    color: '#ffa040',
    intensity: 1,
  });

  // ── Drawing callbacks (fog/wall/light create via socket) ──────────────────

  const handleFogCreate = useCallback(
    (shape: FogShape, points: Point[], revealed: boolean) => {
      if (!activeMapId) return;
      emitFogCreate({ shape, points, revealed });
    },
    [activeMapId, emitFogCreate],
  );

  const handleWallCreate = useCallback(
    (
      start: Point,
      end: Point,
      opts: Omit<WallToolOptions, 'doorState'> & { doorState: DoorState | null },
    ) => {
      if (!activeMapId) return;

      // When placing a door or window, split any collinear overlapping wall
      // segments: delete the overlapping portion and re-create the remainder
      // stubs as plain walls, then place the new door/window.
      if (opts.wallType === 'door' || opts.wallType === 'window') {
        const splits = computeAllWallSplits(walls, start, end);
        for (const split of splits) {
          emitWallDelete(split.toDelete);
          for (const stub of split.toCreate) {
            // Find the original wall to inherit its properties
            const original = walls.find((w) => w.id === split.toDelete);
            emitWallCreate({
              wallType: 'wall',
              doorState: null,
              start: stub.start,
              end: stub.end,
              blocksVision: original?.blocksVision ?? true,
              blocksMovement: original?.blocksMovement ?? true,
            });
          }
        }
      }

      emitWallCreate({
        wallType: opts.wallType,
        doorState: opts.doorState,
        start,
        end,
        blocksVision: opts.blocksVision,
        blocksMovement: opts.blocksMovement,
      });
    },
    [activeMapId, emitWallCreate, emitWallDelete, walls],
  );

  const handleLightCreate = useCallback(
    (position: Point, opts: LightToolOptions) => {
      if (!activeMapId) return;
      emitLightCreate({
        tokenId: null,
        lightType: 'bright',
        position,
        brightRadius: opts.brightRadius,
        dimRadius: opts.dimRadius,
        color: opts.color,
        intensity: opts.intensity,
      });
    },
    [activeMapId, emitLightCreate],
  );

  const handleFogToggleReveal = useCallback(
    (fogRegionId: string, revealed: boolean) => {
      emitFogUpdate(fogRegionId, { revealed });
    },
    [emitFogUpdate],
  );

  const handleLightDeleteFromCanvas = useCallback(
    (lightSourceId: string) => {
      emitLightDelete(lightSourceId);
    },
    [emitLightDelete],
  );

  const handleWallDeleteFromCanvas = useCallback(
    (wallId: string) => {
      emitWallDelete(wallId);
      setSelectedWallId(null);
    },
    [emitWallDelete],
  );

  const handleWallSelect = useCallback((wallId: string | null) => {
    setSelectedWallId(wallId);
  }, []);

  const patchWall = useSessionStore((s) => s.patchWall);

  const handleWallUpdate = useCallback(
    (wallId: string, changes: Partial<Wall>) => {
      // Apply optimistic update immediately so the panel reflects the change
      // without waiting for the server round-trip.
      patchWall(wallId, changes);
      emitWallUpdate(wallId, changes);
    },
    [emitWallUpdate, patchWall],
  );

  const handleFogDeleteFromCanvas = useCallback(
    (fogRegionId: string) => {
      emitFogDelete(fogRegionId);
    },
    [emitFogDelete],
  );

  const handlePingPlace = useCallback(
    (position: Point) => {
      // Pass the player's token colour so all clients render it with the right tint
      emitMapPing(position, playerToken?.color ?? null);
      // Auto-reset: DM goes back to select, player is reset at call site
      if (session.isDm) setActiveTool('select');
    },
    [emitMapPing, session.isDm, playerToken?.color],
  );

  const drawingCallbacks: DrawingCallbacks = useMemo(
    () => ({
      onFogCreate: handleFogCreate,
      onWallCreate: handleWallCreate,
      onLightCreate: handleLightCreate,
      onFogToggleReveal: handleFogToggleReveal,
      onLightDelete: handleLightDeleteFromCanvas,
      onWallDelete: handleWallDeleteFromCanvas,
      onFogDelete: handleFogDeleteFromCanvas,
      onPingPlace: handlePingPlace,
      onWallSelect: handleWallSelect,
    }),
    [
      handleFogCreate,
      handleWallCreate,
      handleLightCreate,
      handleFogToggleReveal,
      handleLightDeleteFromCanvas,
      handleWallDeleteFromCanvas,
      handleFogDeleteFromCanvas,
      handlePingPlace,
      handleWallSelect,
    ],
  );

  // Player-only drawing callbacks — memoized to avoid new reference each render
  const playerDrawingCallbacks = useMemo(
    () => ({
      onPingPlace: (pos: { x: number; y: number }) => {
        handlePingPlace(pos);
        setPlayerActiveTool('select'); // auto-reset after placing ping
      },
    }),
    [handlePingPlace],
  );

  // ── Fog All / Clear All fog helpers ──────────────────────────────────────

  const handleFogAll = useCallback(() => {
    if (!activeMapId || !data?.map) return;
    const { map: m } = data;
    const totalW = m.gridWidth * m.gridCellPx;
    const totalH = m.gridHeight * m.gridCellPx;
    emitFogCreate({
      shape: 'rectangle',
      points: [
        { x: 0, y: 0 },
        { x: totalW, y: totalH },
      ],
      revealed: false,
    });
  }, [activeMapId, data, emitFogCreate]);

  const handleClearAllFog = useCallback(() => {
    for (const region of fogRegions) {
      emitFogDelete(region.id);
    }
  }, [fogRegions, emitFogDelete]);

  // ── Initiative turn management ────────────────────────────────────────────
  //
  // Source of truth: `rtInitiative` from sessionStore (populated by the
  // server's initiative:update broadcast).
  //
  // When rtInitiative is empty (no broadcast yet), we fall back to the locally
  // derived `initiative` list from useSessionData so the panel is populated
  // as soon as tokens exist.
  //
  // All DM mutations (roll, next-turn, manual override) build a new ordered
  // list and immediately emit it via initiative:set. The server broadcasts it
  // back as initiative:update to ALL clients — so every connected player sees
  // the same state. The DM's own view updates via the store, not from local
  // state, so the round-trip is the single source of truth.
  //
  // Helper: convert InitiativeEntry[] (local UI type) → InitiativeEntryPayload[]
  // (shared wire type) for emission.

  function toPayload(entries: InitiativeEntry[]): InitiativeEntryPayload[] {
    return entries.map((e) => ({
      tokenId: e.id,
      label: e.name,
      initiative: e.initiative,
      isActive: e.isActive,
      isPlayer: e.isPlayer,
    }));
  }

  // Helper: convert InitiativeEntryPayload[] → InitiativeEntry[] by merging
  // with the current `initiative` derived list to restore HP/color/portrait.
  function fromPayload(
    payloadEntries: InitiativeEntryPayload[],
    derived: InitiativeEntry[],
  ): InitiativeEntry[] {
    const byId = new Map(derived.map((e) => [e.id, e]));
    const liveHpMap = useSessionStore.getState().tokenHpMap;

    // tokenId → characterId lookup (for resolving character HP by token).
    const tokenToCharId = new Map(
      tokens.filter((t) => t.characterId).map((t) => [t.id, t.characterId!]),
    );

    return payloadEntries.map((p) => {
      const base = byId.get(p.tokenId);
      const liveHp = liveHpMap[p.tokenId];
      // Player HP: character cache (covers absent players too) → live broadcast → derived.
      // NPC HP: DM-set tokenHpMap → derived.
      const charId = p.isPlayer ? tokenToCharId.get(p.tokenId) : undefined;
      const charHp = charId ? characterHpMap[charId] : undefined;

      return {
        id: p.tokenId,
        name: p.label,
        initiative: p.initiative,
        isActive: p.isActive,
        isPlayer: p.isPlayer,
        hpCurrent: charHp?.current ?? liveHp?.current ?? base?.hpCurrent ?? 0,
        hpMax: charHp?.max ?? liveHp?.max ?? base?.hpMax ?? 0,
        hpTemp: p.isPlayer ? (charHp?.temp ?? liveHp?.temp ?? base?.hpTemp ?? 0) : undefined,
        ac: base?.ac ?? 10,
        portraitUrl: base?.portraitUrl ?? null,
        conditions: base?.conditions ?? [],
        color: base?.color,
        npcStatus: base?.npcStatus,
      };
    });
  }

  // The displayed list: prefer the broadcast store state when available.
  const initiativeList: InitiativeEntry[] =
    rtInitiative.length > 0 ? fromPayload(rtInitiative, initiative) : initiative;

  const handleNextTurn = useCallback(() => {
    const current =
      useSessionStore.getState().rtInitiative.length > 0
        ? fromPayload(useSessionStore.getState().rtInitiative, initiative)
        : initiative;
    if (current.length === 0) return;
    const activeIdx = current.findIndex((e) => e.isActive);
    const nextIdx = (activeIdx + 1) % current.length;
    const next = current.map((e, i) => ({ ...e, isActive: i === nextIdx }));
    emitInitiativeSet(toPayload(next));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [emitInitiativeSet, initiative]);

  /** Roll a d20 for every NPC entry, keep player values unchanged, re-sort, broadcast. */
  const handleRollInitiative = useCallback(() => {
    const current =
      useSessionStore.getState().rtInitiative.length > 0
        ? fromPayload(useSessionStore.getState().rtInitiative, initiative)
        : initiative;
    const rolled = current.map((e) =>
      e.isPlayer ? e : { ...e, initiative: Math.floor(Math.random() * 20) + 1 },
    );
    const sorted = [...rolled]
      .sort((a, b) => b.initiative - a.initiative)
      .map((e, i) => ({ ...e, isActive: i === 0 }));
    emitInitiativeSet(toPayload(sorted));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [emitInitiativeSet, initiative]);

  /**
   * DM clicks "Start Combat" — opens the HP setup modal first.
   * The actual combat:start is emitted only when the DM confirms the modal.
   */
  const handleStartCombat = useCallback(() => {
    setShowCombatHpModal(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * Called when DM confirms the HP setup modal.
   * 1. Emit HP overrides via token:hp_update so all clients see bars.
   * 2. Start combat.
   * 3. Auto-roll initiative for NPCs.
   */
  const handleCombatHpConfirm = useCallback(
    (hpMap: Record<string, TokenHpEntry>) => {
      setShowCombatHpModal(false);
      // Broadcast HP overrides to all clients
      if (Object.keys(hpMap).length > 0) {
        emitTokenHpUpdate(hpMap);
      }
      // Start combat
      emitCombatStart();
      // Auto-roll initiative for NPCs
      const current =
        useSessionStore.getState().rtInitiative.length > 0
          ? fromPayload(useSessionStore.getState().rtInitiative, initiative)
          : initiative;
      if (current.length > 0) {
        const rolled = current.map((e) =>
          e.isPlayer ? e : { ...e, initiative: Math.floor(Math.random() * 20) + 1 },
        );
        const sorted = [...rolled]
          .sort((a, b) => b.initiative - a.initiative)
          .map((e, i) => ({ ...e, isActive: i === 0 }));
        emitInitiativeSet(toPayload(sorted));
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [emitCombatStart, emitInitiativeSet, emitTokenHpUpdate, initiative],
  );

  const handleCombatHpCancel = useCallback(() => {
    setShowCombatHpModal(false);
  }, []);

  /**
   * DM ends combat: emits combat:end so all clients hide the initiative tracker
   * and the initiative list is cleared.
   */
  const handleEndCombat = useCallback(() => {
    emitCombatEnd();
    // Clear initiative when combat ends
    emitInitiativeSet([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [emitCombatEnd, emitInitiativeSet]);

  /** DM override: set a specific entry's initiative, re-sort, broadcast. */
  const handleSetInitiative = useCallback(
    (id: string, value: number) => {
      const current =
        useSessionStore.getState().rtInitiative.length > 0
          ? fromPayload(useSessionStore.getState().rtInitiative, initiative)
          : initiative;
      const activeId = current.find((e) => e.isActive)?.id;
      const updated = current.map((e) => (e.id === id ? { ...e, initiative: value } : e));
      const sorted = [...updated]
        .sort((a, b) => b.initiative - a.initiative)
        .map((e) => ({ ...e, isActive: e.id === activeId }));
      emitInitiativeSet(toPayload(sorted));
      // eslint-disable-next-line react-hooks/exhaustive-deps
    },
    [emitInitiativeSet, initiative],
  );

  /**
   * Called from GameplayHud when the player clicks a skill/ability to roll.
   * Emits the roll to the server (shows in chat + 3D dice).
   */
  const handleHudRollDice = useCallback(
    (notation: string, _label: string) => {
      emitDiceRoll(notation);
    },
    [emitDiceRoll],
  );

  /**
   * Called from GameplayHud when the player clicks the initiative badge.
   * Sets a flag so the next finalised dice result updates the initiative panel.
   */
  const handleHudRollInitiative = useCallback(() => {
    pendingInitiativeRollRef.current = true;
  }, []);

  // ── Initiative update from dice result ────────────────────────────────────
  //
  // When 3D dice are enabled: fires when animationComplete becomes true
  // (physics settled → banner visible → correct total known).
  // When 3D dice are disabled: fires immediately on dice:roll_ack via the
  // same animationComplete path (useDice3DStore.resolve sets it true instantly
  // in the non-3D branch of handleDiceRollAck).
  //
  // We read the total from useDice3DStore.resolvedRoll which at this point
  // already has the correct modifier applied (fixed in resolveFromPhysics).

  const dice3dAnimationComplete = useDice3DStore((s) => s.animationComplete);
  const dice3dResolvedRoll = useDice3DStore((s) => s.resolvedRoll);

  useEffect(() => {
    if (!dice3dAnimationComplete) return;
    if (!pendingInitiativeRollRef.current) return;
    if (!dice3dResolvedRoll) return;
    if (!playerTokenId) return;

    pendingInitiativeRollRef.current = false;

    const total = dice3dResolvedRoll.total;
    const storeInitiative = useSessionStore.getState().rtInitiative;
    const current =
      storeInitiative.length > 0 ? fromPayload(storeInitiative, initiative) : initiative;

    const activeId = current.find((e) => e.isActive)?.id;
    const updated = current.map((e) => (e.id === playerTokenId ? { ...e, initiative: total } : e));
    const sorted = [...updated]
      .sort((a, b) => b.initiative - a.initiative)
      .map((e) => ({ ...e, isActive: e.id === activeId }));
    emitInitiativeSet(toPayload(sorted));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dice3dAnimationComplete]);

  // ── Overlay panel visibility ──────────────────────────────────────────────
  //
  // Open panel set — any combination may be open simultaneously.
  // Default: party is open at session start.
  // Chat is now managed by the always-rendered ChatWidget (bottom-right widget).
  // These survive map switches because they are local state of MapPageCore,
  // not of any remounted child.

  const [openPanels, setOpenPanels] = useState<Set<OverlayPanelId>>(
    () => new Set<OverlayPanelId>(['party']),
  );

  // Derived from openPanels — true when the Grid dock button is toggled on.
  const gridPanelOpen = openPanels.has('grid');

  // Clear grid preview whenever the grid panel closes.
  useEffect(() => {
    if (!gridPanelOpen) {
      setGridPreview(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gridPanelOpen]);

  const handleTogglePanel = useCallback((id: OverlayPanelId) => {
    setOpenPanels((prev) => {
      const next = new Set(prev);

      // Tokens, Grid, and Bestiary are mutually exclusive in the top bar tool cluster.
      const topBarTrays: OverlayPanelId[] = ['tokens', 'grid', 'bestiary'];
      if (topBarTrays.includes(id)) {
        if (next.has(id)) {
          next.delete(id);
        } else {
          next.add(id);
          for (const other of topBarTrays) {
            if (other !== id) next.delete(other);
          }
        }
        return next;
      }

      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const handleClosePanel = useCallback((id: OverlayPanelId) => {
    setOpenPanels((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  }, []);

  // (Grid panel is controlled purely by openPanels — no sync with activeTool needed.)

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
    !isDm ? (myCharacterId ?? null) : null,
  );

  // When myCharacterId becomes available (e.g. after campaign data loads) and
  // no explicit selection has been made yet, auto-select own character for players.
  useEffect(() => {
    if (!isDm && myCharacterId && activeCharacterId === null) {
      setActiveCharacterId(myCharacterId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDm, myCharacterId]);

  // React to canvas token selection changes (PLAYER ONLY).
  //
  // DM logic is handled synchronously inside handleTokenSelect so that both
  // setSelectedTokenId and setActiveCharacterId are batched into a single React
  // render, preventing the TokenHud key from going through a spurious
  // intermediate value (which would remount the component and reset aurasExpanded).
  //
  // Players: own token → revert to own character; other character token → view sheet
  useEffect(() => {
    if (isDm) return; // DM handled in handleTokenSelect

    if (selectedTokenId === null) {
      // Deselect: players revert to their own character
      if (myCharacterId) {
        setActiveCharacterId(myCharacterId);
      }
      return;
    }

    const clickedToken = tokens.find((t) => t.id === selectedTokenId);
    if (!clickedToken) return;

    const charId = clickedToken.characterId ?? null;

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTokenId]);

  // When the DM is inspecting another player's character, poll every 5 s so
  // HP, spell slots, resources etc. stay live without requiring a page reload.
  // Players reading their own character don't need polling — mutations already
  // invalidate the cache via patchCharacterCache.
  const isDmInspecting = isDm && !!activeCharacterId;
  const characterQuery = useFullCharacter(activeCharacterId ?? '', {
    refetchInterval: isDmInspecting ? 5000 : false,
  });
  const characterData = characterQuery.data;

  // ── Character mutation hooks (spell slots / resources / rests) ────────────
  //
  // These are keyed on `activeCharacterId`. When it changes the hooks
  // re-initialise — the mutations from the previous character are discarded,
  // which is the correct behaviour since we don't want cross-character writes.
  //
  // Players only get the mutation callbacks for their own character.
  // The DM can also edit any inspected character via the same callbacks.

  const isOwnCharacter = !isDm && activeCharacterId === myCharacterId;
  const canEditCharacter = isOwnCharacter || (isDm && !!activeCharacterId);

  const updateCharacterMutation = useUpdateCharacter();
  const updateSpellSlotMutation = useUpdateSpellSlot(activeCharacterId ?? '');
  const updateResourceMutation = useUpdateResource(activeCharacterId ?? '');
  const castSpellMutation = useCastSpell(activeCharacterId ?? '');
  const shortRestMutation = useShortRest(activeCharacterId ?? '');
  const longRestMutation = useLongRest(activeCharacterId ?? '');
  const addItemMutation = useAddItem(activeCharacterId ?? '');
  const updateItemMutation = useUpdateItem(activeCharacterId ?? '');
  const deleteItemMutation = useDeleteItem(activeCharacterId ?? '');
  const updateCurrenciesMutation = useUpdateCurrencies(activeCharacterId ?? '');
  const addSpellMutation = useAddSpell(activeCharacterId ?? '');
  const createAttackMutation = useCreateAttack(activeCharacterId ?? '');
  const createFeatureMutation = useCreateFeature(activeCharacterId ?? '');
  const createResourceMutation = useCreateResource(activeCharacterId ?? '');

  /** Optimistic helper — immediately patches the cached CharacterFullDetailResponse. */
  const patchCharacterCache = useCallback(
    (updater: (old: CharacterFullDetailResponse) => CharacterFullDetailResponse) => {
      if (!activeCharacterId) return;
      queryClient.setQueryData<CharacterFullDetailResponse>(
        ['characters', activeCharacterId, 'full'],
        (old) => (old ? updater(old) : old),
      );
    },
    [activeCharacterId, queryClient],
  );

  /**
   * Expend or restore a spell slot directly.
   * Left-click pip = expend (+1 used). Shift/right-click = restore (-1 used).
   */
  const handleSpellSlotChange = useCallback(
    (slotLevel: number, newUsed: number) => {
      if (!activeCharacterId || !canEditCharacter) return;

      // Optimistic update
      patchCharacterCache((old) => ({
        ...old,
        spellSlots: old.spellSlots.map((s) =>
          s.slotLevel === slotLevel ? { ...s, used: Math.min(s.total, Math.max(0, newUsed)) } : s,
        ),
      }));

      // Server mutation — revert on error
      updateSpellSlotMutation.mutate(
        { slotLevel, used: newUsed },
        {
          onError: () => {
            queryClient.invalidateQueries({
              queryKey: ['characters', activeCharacterId, 'full'],
            });
          },
        },
      );
    },
    [
      activeCharacterId,
      canEditCharacter,
      patchCharacterCache,
      updateSpellSlotMutation,
      queryClient,
    ],
  );

  /**
   * Expend or restore a class resource pip.
   */
  const handleResourceChange = useCallback(
    (resourceId: string, newCurrent: number) => {
      if (!activeCharacterId || !canEditCharacter) return;

      // Optimistic update
      patchCharacterCache((old) => ({
        ...old,
        resources: old.resources.map((r) =>
          r.id === resourceId ? { ...r, current: Math.min(r.max, Math.max(0, newCurrent)) } : r,
        ),
      }));

      // Server mutation — revert on error
      updateResourceMutation.mutate(
        { resourceId, input: { current: newCurrent } },
        {
          onError: () => {
            queryClient.invalidateQueries({
              queryKey: ['characters', activeCharacterId, 'full'],
            });
          },
        },
      );
    },
    [activeCharacterId, canEditCharacter, patchCharacterCache, updateResourceMutation, queryClient],
  );

  /**
   * Called from GameplayHud when the player (or DM) manually edits HP current
   * or temp HP.
   *
   * 1. Optimistically patches the React Query cache so the HUD updates instantly.
   * 2. Persists to the character DB via PATCH /characters/:id.
   * 3. Emits token:hp_update so the initiative panel (and all other clients)
   *    see the new values immediately.
   */
  const handleHudHpChange = useCallback(
    (newCurrent: number, newTemp: number) => {
      if (!activeCharacterId || !canEditCharacter) return;

      // 1. Optimistic UI patch
      patchCharacterCache((old) => ({
        ...old,
        character: {
          ...old.character,
          hitPointsCurrent: newCurrent,
          hitPointsTemp: newTemp,
        },
      }));

      // 2. Persist to DB
      updateCharacterMutation.mutate(
        { id: activeCharacterId, input: { hitPointsCurrent: newCurrent, hitPointsTemp: newTemp } },
        {
          onError: () => {
            queryClient.invalidateQueries({
              queryKey: ['characters', activeCharacterId, 'full'],
            });
          },
        },
      );

      // 3. Broadcast live HP (current + max + temp) to all clients via
      //    token:hp_update so the initiative panel reflects the change.
      const hpMax = characterData?.character?.hitPointsMax ?? newCurrent;
      if (playerTokenId && !isDm) {
        // Player editing their own character.
        emitTokenHpUpdate({
          [playerTokenId]: { current: newCurrent, max: hpMax, temp: newTemp },
        });
      } else if (isDm && activeCharacterId) {
        // DM editing a player's character — find the token linked to this character.
        const linkedToken = tokens.find((t) => t.characterId === activeCharacterId);
        if (linkedToken) {
          emitTokenHpUpdate({
            [linkedToken.id]: { current: newCurrent, max: hpMax, temp: newTemp },
          });
        }
      }
    },
    [
      activeCharacterId,
      canEditCharacter,
      patchCharacterCache,
      updateCharacterMutation,
      queryClient,
      playerTokenId,
      isDm,
      tokens,
      characterData,
      emitTokenHpUpdate,
    ],
  );

  /**
   * Cast a prepared spell, consuming a slot.
   * On success the server returns the updated slot array which we apply
   * directly to the cache (no separate invalidation needed since the
   * mutation's onSuccess already calls invalidateQueries).
   */
  const handleCastSpell = useCallback(
    (spellId: string, slotLevel: number) => {
      if (!activeCharacterId || !canEditCharacter) return;

      // Optimistic: if leveled, speculatively mark one slot as used
      if (slotLevel > 0) {
        patchCharacterCache((old) => ({
          ...old,
          spellSlots: old.spellSlots.map((s) =>
            s.slotLevel === slotLevel && s.used < s.total ? { ...s, used: s.used + 1 } : s,
          ),
        }));
      }

      castSpellMutation.mutate(
        { spellId, slotLevel },
        {
          onError: () => {
            queryClient.invalidateQueries({
              queryKey: ['characters', activeCharacterId, 'full'],
            });
          },
        },
      );
    },
    [activeCharacterId, canEditCharacter, patchCharacterCache, castSpellMutation, queryClient],
  );

  /** Take a short rest (server handles resource recovery). */
  const handleShortRest = useCallback(() => {
    if (!activeCharacterId || !canEditCharacter) return;
    shortRestMutation.mutate(undefined, {
      onError: () => {
        queryClient.invalidateQueries({
          queryKey: ['characters', activeCharacterId, 'full'],
        });
      },
    });
  }, [activeCharacterId, canEditCharacter, shortRestMutation, queryClient]);

  /** Take a long rest (server handles full recovery). */
  const handleLongRest = useCallback(() => {
    if (!activeCharacterId || !canEditCharacter) return;
    longRestMutation.mutate(undefined, {
      onError: () => {
        queryClient.invalidateQueries({
          queryKey: ['characters', activeCharacterId, 'full'],
        });
      },
    });
  }, [activeCharacterId, canEditCharacter, longRestMutation, queryClient]);

  /**
   * Called from GameplayHud when player or DM changes vision range.
   * Updates the player's own token (or the DM's inspected character token).
   * Optimistic via patchToken → persisted via HTTP → broadcast via token:update.
   */
  const handleVisionChange = useCallback(
    (newFeet: number) => {
      const tokenToUpdate = session.isDm
        ? tokens.find((t) => t.characterId === activeCharacterId)
        : playerToken;
      if (!tokenToUpdate) return;
      handleUpdateToken(tokenToUpdate.id, { visionRange: newFeet });
    },
    [session.isDm, tokens, activeCharacterId, playerToken, handleUpdateToken],
  );

  /** Update character currencies with optimistic patch. */
  const handleCurrencyChange = useCallback(
    (input: UpdateCurrenciesInput) => {
      if (!activeCharacterId || !canEditCharacter) return;

      // Optimistic update
      patchCharacterCache((old) => ({
        ...old,
        currencies: { ...old.currencies, ...input },
      }));

      updateCurrenciesMutation.mutate(input, {
        onError: () => {
          queryClient.invalidateQueries({
            queryKey: ['characters', activeCharacterId, 'full'],
          });
        },
      });
    },
    [
      activeCharacterId,
      canEditCharacter,
      patchCharacterCache,
      updateCurrenciesMutation,
      queryClient,
    ],
  );

  /** Add a new item to the character's inventory. */
  const handleAddItem = useCallback(
    (input: AddItemInput) => {
      if (!activeCharacterId || !canEditCharacter) return;

      // Optimistic: append a temporary item entry
      const tempId = `temp-${Date.now()}`;
      patchCharacterCache((old) => ({
        ...old,
        items: [
          ...old.items,
          {
            id: tempId,
            characterId: activeCharacterId,
            itemId: input.itemId ?? null,
            srdItemName: null,
            customName: input.customName ?? null,
            quantity: input.quantity ?? 1,
            equipped: input.equipped ?? false,
            attuned: input.attuned ?? false,
            notes: input.notes ?? null,
          },
        ],
      }));

      addItemMutation.mutate(input, {
        onError: () => {
          queryClient.invalidateQueries({
            queryKey: ['characters', activeCharacterId, 'full'],
          });
        },
        onSuccess: () => {
          // Server response includes the real item with a server-generated ID.
          // invalidateQueries (already triggered by the hook's onSuccess) will
          // replace the temp entry with the authoritative data.
        },
      });
    },
    [activeCharacterId, canEditCharacter, patchCharacterCache, addItemMutation, queryClient],
  );

  /** Update an existing item (equip toggle, quantity change, etc.). */
  const handleUpdateItem = useCallback(
    (itemId: string, input: UpdateItemInput) => {
      if (!activeCharacterId || !canEditCharacter) return;

      // Optimistic update
      patchCharacterCache((old) => ({
        ...old,
        items: old.items.map((i) => (i.id === itemId ? { ...i, ...input } : i)),
      }));

      updateItemMutation.mutate(
        { itemId, input },
        {
          onError: () => {
            queryClient.invalidateQueries({
              queryKey: ['characters', activeCharacterId, 'full'],
            });
          },
        },
      );
    },
    [activeCharacterId, canEditCharacter, patchCharacterCache, updateItemMutation, queryClient],
  );

  /** Delete an item from the character's inventory. */
  const handleDeleteItem = useCallback(
    (itemId: string) => {
      if (!activeCharacterId || !canEditCharacter) return;

      // Optimistic: remove from list immediately
      patchCharacterCache((old) => ({
        ...old,
        items: old.items.filter((i) => i.id !== itemId),
      }));

      deleteItemMutation.mutate(itemId, {
        onError: () => {
          queryClient.invalidateQueries({
            queryKey: ['characters', activeCharacterId, 'full'],
          });
        },
      });
    },
    [activeCharacterId, canEditCharacter, patchCharacterCache, deleteItemMutation, queryClient],
  );

  /** True while any character mutation is in flight. */
  const isCharacterMutating =
    updateCharacterMutation.isPending ||
    updateSpellSlotMutation.isPending ||
    updateResourceMutation.isPending ||
    castSpellMutation.isPending ||
    shortRestMutation.isPending ||
    longRestMutation.isPending ||
    addItemMutation.isPending ||
    updateItemMutation.isPending ||
    deleteItemMutation.isPending ||
    updateCurrenciesMutation.isPending ||
    addSpellMutation.isPending ||
    createAttackMutation.isPending ||
    createFeatureMutation.isPending ||
    createResourceMutation.isPending;

  // Fetch all SRD spells (high limit, cached forever) so the HUD can resolve
  // spell names from the CharacterSpell.spellId foreign keys.
  // This single request is shared across all TanStack Query subscribers.
  const srdSpellsQuery = useSrdSpells({ limit: 500 });
  const srdSpellMap: Record<string, SrdSpell> = {};
  if (srdSpellsQuery.data?.spells) {
    for (const spell of srdSpellsQuery.data.spells) {
      srdSpellMap[spell.id] = spell;
    }
  }

  // ── Bulk import handlers (5e.tools JSON paste) ───────────────────────────

  const handleImportSpells = useCallback(
    async (inputs: AddSpellInput[]) => {
      if (!activeCharacterId || !canEditCharacter) return;
      // Resolve spell names to SRD UUIDs
      const srdByName = new Map<string, string>();
      if (srdSpellsQuery.data?.spells) {
        for (const spell of srdSpellsQuery.data.spells) {
          srdByName.set(spell.name.toLowerCase(), spell.id);
        }
      }
      for (const input of inputs) {
        const uuid = srdByName.get(input.spellId.toLowerCase());
        if (uuid) {
          await addSpellMutation.mutateAsync({ ...input, spellId: uuid });
        }
      }
      queryClient.invalidateQueries({ queryKey: ['characters', activeCharacterId, 'full'] });
    },
    [activeCharacterId, canEditCharacter, addSpellMutation, srdSpellsQuery.data, queryClient],
  );

  const handleImportItems = useCallback(
    async (inputs: AddItemInput[]) => {
      if (!activeCharacterId || !canEditCharacter) return;
      for (const input of inputs) {
        await addItemMutation.mutateAsync(input);
      }
      queryClient.invalidateQueries({ queryKey: ['characters', activeCharacterId, 'full'] });
    },
    [activeCharacterId, canEditCharacter, addItemMutation, queryClient],
  );

  const handleImportAttacks = useCallback(
    async (inputs: CreateAttackInput[]) => {
      if (!activeCharacterId || !canEditCharacter) return;
      for (const input of inputs) {
        await createAttackMutation.mutateAsync(input);
      }
      queryClient.invalidateQueries({ queryKey: ['characters', activeCharacterId, 'full'] });
    },
    [activeCharacterId, canEditCharacter, createAttackMutation, queryClient],
  );

  const handleImportFeatures = useCallback(
    async (inputs: CreateFeatureInput[]) => {
      if (!activeCharacterId || !canEditCharacter) return;
      for (const input of inputs) {
        await createFeatureMutation.mutateAsync(input);
      }
      queryClient.invalidateQueries({ queryKey: ['characters', activeCharacterId, 'full'] });
    },
    [activeCharacterId, canEditCharacter, createFeatureMutation, queryClient],
  );

  const handleImportResources = useCallback(
    async (inputs: CreateResourceInput[]) => {
      if (!activeCharacterId || !canEditCharacter) return;
      for (const input of inputs) {
        await createResourceMutation.mutateAsync(input);
      }
      queryClient.invalidateQueries({ queryKey: ['characters', activeCharacterId, 'full'] });
    },
    [activeCharacterId, canEditCharacter, createResourceMutation, queryClient],
  );

  // When a party member row is clicked (party panel), load their character sheet.
  // Must be defined before early returns to maintain hook call order.
  const handleSelectPartyMember = useCallback(
    (userId: string) => {
      // Find the party member to get their characterId
      const member = party.find((m) => m.id === userId);
      const charId = member?.characterId ?? null;
      if (charId) {
        // If the DM is already inspecting this member and the sheet panel is open,
        // clicking again closes the inspection panel (toggle behaviour).
        setActiveCharacterId((prevCharId) => {
          if (prevCharId === charId) {
            // Same member — close the sheet panel and clear the selection
            setOpenPanels((prev) => {
              const next = new Set(prev);
              next.delete('sheet');
              return next;
            });
            return null;
          }
          // Different member — open panel and switch to the new character
          setOpenPanels((prev) => {
            const next = new Set(prev);
            next.add('sheet');
            return next;
          });
          return charId;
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

  // Players only see visible tokens; DM sees all tokens (invisible ones rendered
  // at reduced opacity inside TokenSprite).  The player's own token is always
  // included — even if marked invisible — so the fog-of-war sight circle can
  // be computed from its position.
  // NOTE: This useMemo must stay ABOVE the early returns below (React hooks
  // must be called in the same order on every render).
  const canvasTokens = useMemo(
    () =>
      session.isDm ? tokens : tokens.filter((t) => t.visible !== false || t.id === playerTokenId),
    [tokens, session.isDm, playerTokenId],
  );

  // ── Render states ─────────────────────────────────────────────────────────

  // Campaign is still loading — show spinner
  if (campaignQuery.isLoading) return <LoadingScreen />;

  // No active map on session route — show friendly message / DM map selector
  if (!activeMapId) {
    return (
      <NoActiveMapScreen
        campaignId={campaignId}
        isDm={isDm}
        onSelectMap={(mapId) => {
          setStoreActiveMapId(mapId);
        }}
      />
    );
  }

  // Map data is loading (after activeMapId is set)
  if (isLoading) return <LoadingScreen />;
  if (error || !data) return <ErrorScreen campaignId={campaignId} />;

  const { map } = data;
  const isDev = import.meta.env.DEV;

  // If the DM has an unsaved grid preview, overlay those values for real-time canvas feedback.
  const effectiveMap = gridPreview ? { ...map, ...gridPreview } : map;
  // Grid opacity priority:
  //   1. Preview value (DM editing in real-time)
  //   2. Session value (DM applied but socket hasn't re-broadcast yet)
  //   3. rtGridOpacity from socket map:state (authoritative for all clients)
  //   4. map.gridOpacity from HTTP data (fallback)
  const effectiveGridOpacity =
    gridPreview?.gridOpacity ?? sessionGridOpacity ?? rtGridOpacity ?? map.gridOpacity;

  return (
    <div
      ref={mapContainerRef}
      className="relative h-screen w-screen overflow-hidden bg-[var(--color-bg)]"
      style={{ fontFamily: 'Inter, system-ui, -apple-system, sans-serif' }}
    >
      {/* ── PixiJS canvas — full viewport surface ─────────────────────────
          The canvas is the primary surface. All other UI elements are
          absolutely-positioned overlays layered on top of it.

          For non-DM players, the canvas is only mounted after the DM has
          started the session.  This avoids the expensive PixiJS + WebGL
          initialisation (background image decode, visibility polygon
          raycast, fog cacheAsTexture) running while the player is still
          on the "Waiting for session" screen — which previously froze the
          browser tab and caused socket.io ping timeouts.
      ──────────────────────────────────────────────────────────────────── */}
      {(session.isDm || sessionActive) && (
        <MapCanvas
          map={effectiveMap}
          tokens={canvasTokens}
          tokenHpMap={tokenHpMap}
          playerTokenId={playerTokenId}
          isDm={session.isDm}
          onTokenMove={handleCanvasTokenMove}
          onTokenSelect={handleTokenSelect}
          onTokenDrop={session.isDm ? handleTokenDrop : undefined}
          onTokenHover={handleTokenHover}
          debug={isDev}
          gridOpacity={effectiveGridOpacity}
          fogRegions={fogRegions}
          walls={walls}
          lightSources={lightSources}
          terrainZones={terrainZones}
          activeTool={session.isDm ? activeTool : playerActiveTool}
          fogToolOptions={{ ...fogToolOptions, eraseMode: fogEraseMode }}
          wallToolOptions={wallToolOptions}
          lightToolOptions={lightToolOptions}
          drawingCallbacks={session.isDm ? drawingCallbacks : playerDrawingCallbacks}
          incomingPings={incomingPings}
        />
      )}

      {/* ── Top bar overlay (z-20) ─────────────────────────────────────── */}
      {session.isDm ? (
        <SessionTopBar
          session={session}
          maps={maps}
          onMapChange={handleDmMapChange}
          openPanels={openPanels}
          onTogglePanel={handleTogglePanel}
          sessionActive={sessionActive}
          onSessionStart={emitSessionStart}
          onSessionEnd={emitSessionEnd}
          tokenPanel={
            <TokenBar
              players={campaignQuery.data?.players ?? []}
              tokens={tokens}
              onRemoveToken={(tokenId) => deleteTokenMutation.mutate(tokenId)}
              onPlacePlayer={handlePlacePlayer}
              isCreating={createTokenMutation.isPending}
            />
          }
          gridPanel={
            map ? (
              <DmGridPanel
                map={map}
                onPreview={handleGridPreview}
                onApply={handleGridApply}
                onCancel={handleGridCancel}
                isSaving={updateMapMutation.isPending}
                initialOpacity={sessionGridOpacity}
              />
            ) : undefined
          }
          dmMapInfo={{
            gridWidth: effectiveMap.gridWidth,
            gridHeight: effectiveMap.gridHeight,
            gridCellPx: effectiveMap.gridCellPx,
            gridOffsetX: effectiveMap.gridOffsetX ?? 0,
            gridOffsetY: effectiveMap.gridOffsetY ?? 0,
            tokenCount: tokens.length,
            gridEditing: gridPanelOpen,
          }}
          onLongRestAll={emitLongRest}
          onShortRestAll={emitShortRest}
          bestiaryPanel={
            <DmBestiaryPanel
              campaignId={campaignId}
              onClose={() => handleClosePanel('bestiary')}
              onAddToMap={handleBestiaryAddToMap}
            />
          }
        />
      ) : null}

      {/* ── Player "waiting for session" overlay ─────────────────────────
          Non-DM players see a translucent overlay when the DM has not yet
          started the session.  The map is still visible behind it (so the
          player knows the map loaded) but interactive controls are disabled.
      ──────────────────────────────────────────────────────────────────── */}
      {!session.isDm && !sessionActive && (
        <div className="fixed inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-black/70 pointer-events-none">
          <div className="flex flex-col items-center gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]/90 px-8 py-6 shadow-2xl pointer-events-auto">
            <div className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--color-border)] bg-[var(--color-surface-alt)]">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.5}
                className="h-5 w-5 text-[var(--color-text-muted)]"
              >
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
            </div>
            <p className="text-sm font-semibold text-[var(--color-text)]">Waiting for session</p>
            <p className="text-xs text-[var(--color-text-muted)] text-center max-w-xs">
              The Dungeon Master hasn&apos;t started the session yet. You&apos;ll be notified
              automatically when it begins.
            </p>
          </div>
        </div>
      )}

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
          <DmToolbar
            activeTool={activeTool}
            onToolChange={handleToolChange}
          />

          {/* Fog tool panel — opens when the ☁ Fog tool is active */}
          {activeTool === 'fog' && (
            <DmFogPanel
              options={fogToolOptions}
              onChange={setFogToolOptions}
              onFogAll={handleFogAll}
              onClearAll={handleClearAllFog}
              regionCount={fogRegions.length}
              eraseMode={fogEraseMode}
              onToggleEraseMode={() => setFogEraseMode((v) => !v)}
            />
          )}

          {/* Wall tool panel — opens when the ▥ Wall tool is active */}
          {activeTool === 'wall' && (
            <DmWallPanel
              options={wallToolOptions}
              onChange={setWallToolOptions}
              wallCount={walls.length}
            />
          )}

          {/* Wall edit panel — appears when a wall/door/window is clicked in select mode */}
          <DmWallEditPanel
            wall={selectedWall}
            onUpdate={handleWallUpdate}
            onDelete={handleWallDeleteFromCanvas}
          />

          {/* Light tool panel — opens when the ☀ Light tool is active */}
          {activeTool === 'light' && (
            <DmLightPanel
              options={lightToolOptions}
              onChange={setLightToolOptions}
              lightCount={lightSources.length}
              gridCellFeet={data?.map?.gridCellFeet ?? 5}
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
          combatActive={combatActive}
          selectedMemberId={selectedPartyMemberId}
          onSelectMember={handleSelectPartyMember}
          onNextTurn={handleNextTurn}
          onRollInitiative={session.isDm ? handleRollInitiative : undefined}
          onSetInitiative={session.isDm ? handleSetInitiative : undefined}
          onUpdateCombatantHp={
            session.isDm
              ? (id, current, max) => handleUpdateTokenHp(id, { current, max })
              : undefined
          }
          onStartCombat={session.isDm ? handleStartCombat : undefined}
          onEndCombat={session.isDm ? handleEndCombat : undefined}
          isDm={session.isDm}
          onClose={() => handleClosePanel('party')}
        />
      )}

      {/* DM map switcher panel */}
      {session.isDm && openPanels.has('maps') && (
        <FloatingPanel
          title="Maps"
          icon="🗺"
          width={240}
          defaultPosition={{
            x: Math.max(20, (typeof window !== 'undefined' ? window.innerWidth : 800) / 2 - 120),
            y: 60,
          }}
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
                  {m.id === session.mapId && '▶ '}
                  {m.name}
                </button>
              ))
            )}
          </div>
        </FloatingPanel>
      )}

      {/* Shop modal — player-facing shop browser */}
      {openPanels.has('shop') && !session.isDm && (
        <ShopModal
          campaignId={campaignId}
          characterId={myCharacterId ?? undefined}
          currentGold={characterData?.currencies?.gold ?? 0}
          onClose={() => handleClosePanel('shop')}
        />
      )}

      {/* DM shop management panel */}
      {openPanels.has('shop') && session.isDm && (
        <FloatingPanel
          title="Shop Manager"
          icon="🏪"
          width={380}
          defaultPosition={{
            x: Math.max(20, (typeof window !== 'undefined' ? window.innerWidth : 1200) / 2 - 190),
            y: 80,
          }}
          onClose={() => handleClosePanel('shop')}
        >
          <div className="p-4">
            <DmShopPanel campaignId={campaignId} onClose={() => handleClosePanel('shop')} />
          </div>
        </FloatingPanel>
      )}

      {/* 3D dice overlay — always rendered; manages its own visibility */}
      <Dice3DOverlay />

      {/* Chat widget — always rendered; manages its own open/close state */}
      <ChatWidget
        messages={chatMessages}
        currentUser={username}
        onSendMessage={handleSendChatMessage}
        onRoll={handleChatRoll}
      />

      {/* ── Condition tooltip — shown on token hover if conditions active ── */}
      {tokenHoverInfo && (
        <TokenConditionTooltip
          hover={tokenHoverInfo}
          containerRect={mapContainerRef.current?.getBoundingClientRect() ?? null}
        />
      )}

      {/* ── Unified Token HUD — top-right compact overlay (z-20) ────────
          Works for: player characters, DM inspecting players, DM viewing
          NPC tokens, and players viewing NPC tokens.
          Replaces the old GameplayHud + DmTokenEditPanel + TokenInfoPopup.
      ──────────────────────────────────────────────────────────────────── */}
      <TokenHud
        key={`${activeCharacterId ?? 'none'}-${selectedTokenId ?? ''}`}
        character={characterData?.character}
        abilityScores={characterData?.abilityScores}
        classes={characterData?.classes}
        attacks={characterData?.attacks}
        spellSlots={characterData?.spellSlots}
        resources={characterData?.resources}
        spells={characterData?.spells}
        items={characterData?.items}
        currencies={characterData?.currencies}
        skills={characterData?.skills}
        features={characterData?.features}
        srdSpellMap={srdSpellMap}
        token={selectedToken}
        tokenHp={selectedToken ? tokenHpMap[selectedToken.id] : undefined}
        campaignId={campaignId}
        isDm={session.isDm}
        isOwnToken={selectedTokenId === playerTokenId}
        isLoading={characterQuery.isLoading && !!activeCharacterId}
        onClose={session.isDm
          ? () => { setActiveCharacterId(null); setSelectedTokenId(null); }
          : selectedTokenId && selectedTokenId !== playerTokenId
            ? () => setSelectedTokenId(null)
            : undefined
        }
        onSpellSlotChange={canEditCharacter ? handleSpellSlotChange : undefined}
        onResourceChange={canEditCharacter ? handleResourceChange : undefined}
        onCastSpell={canEditCharacter ? handleCastSpell : undefined}
        onShortRest={canEditCharacter ? handleShortRest : undefined}
        onLongRest={canEditCharacter ? handleLongRest : undefined}
        onCurrencyChange={canEditCharacter ? handleCurrencyChange : undefined}
        onAddItem={canEditCharacter ? handleAddItem : undefined}
        onUpdateItem={canEditCharacter ? handleUpdateItem : undefined}
        onDeleteItem={canEditCharacter ? handleDeleteItem : undefined}
        isMutating={isCharacterMutating}
        onRollDice={handleHudRollDice}
        onRollInitiative={canEditCharacter ? handleHudRollInitiative : undefined}
        onHpChange={canEditCharacter ? handleHudHpChange : undefined}
        visionRange={
          session.isDm
            ? tokens.find((t) => t.characterId === activeCharacterId)?.visionRange
            : playerToken?.visionRange
        }
        onVisionChange={canEditCharacter ? handleVisionChange : undefined}
        onUpdateToken={session.isDm ? handleUpdateToken : undefined}
        onDeleteToken={session.isDm ? (tokenId) => {
          deleteTokenMutation.mutate(tokenId);
          setSelectedTokenId(null);
        } : undefined}
        onUpdateTokenHp={session.isDm ? handleUpdateTokenHp : undefined}
        isSaving={updateTokenMutation.isPending}
        onImportSpells={canEditCharacter ? handleImportSpells : undefined}
        onImportItems={canEditCharacter ? handleImportItems : undefined}
        onImportAttacks={canEditCharacter ? handleImportAttacks : undefined}
        onImportFeatures={canEditCharacter ? handleImportFeatures : undefined}
        onImportResources={canEditCharacter ? handleImportResources : undefined}
      />

      {/* ── Shop button — bottom-right (z-20) — all users ────────────────── */}
      <div className="absolute bottom-28 right-2 z-20">
        <button
          onClick={() => handleTogglePanel('shop')}
          title={openPanels.has('shop') ? 'Close shop' : 'Open shop'}
          aria-pressed={openPanels.has('shop')}
          className={`flex h-9 w-9 items-center justify-center rounded-full border text-base shadow-lg transition ${
            openPanels.has('shop')
              ? 'border-amber-500 bg-amber-600/80 text-white'
              : 'border-[var(--color-border)] bg-[var(--color-surface)] bg-opacity-90 text-[var(--color-text-muted)] hover:border-amber-500/60 hover:text-amber-400'
          }`}
        >
          🏪
        </button>
      </div>

      {/* ── Player ping button — bottom-centre (z-20) ────────────────────
          Visible to all users (DM has the ping in DmToolbar instead).
          Clicking activates ping mode; next click on the map places the ping.
      ──────────────────────────────────────────────────────────────────── */}
      {!session.isDm && (
        <div className="absolute bottom-14 right-2 z-20">
          <button
            onClick={() => setPlayerActiveTool((t) => (t === 'ping' ? 'select' : 'ping'))}
            title={
              playerActiveTool === 'ping'
                ? 'Cancel ping (click map to place)'
                : 'Ping a location (P)'
            }
            aria-pressed={playerActiveTool === 'ping'}
            className={`flex h-9 w-9 items-center justify-center rounded-full border text-base shadow-lg transition ${
              playerActiveTool === 'ping'
                ? 'animate-pulse border-red-400 bg-red-600 bg-opacity-80 text-white'
                : 'border-[var(--color-border)] bg-[var(--color-surface)] bg-opacity-90 text-[var(--color-text-muted)] hover:border-[var(--color-primary)] hover:text-[var(--color-text)]'
            }`}
          >
            📍
          </button>
        </div>
      )}

      {/* ── DM Combat HP Setup Modal (shown before starting combat) ──────── */}
      {session.isDm && showCombatHpModal && (
        <DmCombatHpSetupModal
          tokens={tokens}
          existingHpMap={tokenHpMap}
          characterHpMap={(() => {
            // Build a map of characterId → {current, max} from cached character data.
            // This seeds player token HP from their actual character sheet values
            // rather than falling back to 10.
            const map: Record<string, { current: number; max: number }> = {};
            const players = campaignQuery.data?.players ?? [];
            for (const p of players) {
              if (!p.characterId) continue;
              const cached = queryClient.getQueryData<{
                character?: { hitPointsCurrent?: number; hitPointsMax?: number };
              }>(['characters', p.characterId]);
              if (cached?.character) {
                map[p.characterId] = {
                  current: cached.character.hitPointsCurrent ?? 10,
                  max: cached.character.hitPointsMax ?? 10,
                };
              }
            }
            return map;
          })()}
          onConfirm={handleCombatHpConfirm}
          onCancel={handleCombatHpCancel}
        />
      )}
    </div>
  );
}
