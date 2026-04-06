# Realtime Architecture Cleanup — Campaign Lobby & Map Session

> **Status:** Draft  
> **Scope:** Full audit and cleanup plan for all realtime behavior in campaign lobby and map session  
> **Supersedes:** Realtime-specific portions of [`session-gameplay-system-redesign.md`](session-gameplay-system-redesign.md)  
> **Created:** 2026-04-02

---

## 1 Current-State Architecture Audit

### 1.1 Event Flow Topology

```mermaid
flowchart TB
    subgraph Client
        CP[CampaignPage]
        MPR[MapPageResolver]
        MPI[MapPageInner]
        UMS[useMapSocket hook]
        USD[useSessionData hook]
        UCA[useCampaigns hook]
        UM[useMaps hook]
        SS[Singleton Socket]
    end

    subgraph Server
        RH[realtime.handlers.ts]
        RA[realtime.auth.ts]
        PR[presence.ts]
        CS[campaigns.service.ts]
        MS[maps.service.ts]
    end

    subgraph DataStores
        PG[(PostgreSQL)]
        RD[(Redis pub/sub adapter)]
        MEM[(In-process presence Map)]
    end

    CP -->|useMapSocket - campaignId, mapId=null| UMS
    MPR -->|useMapSocket - campaignId, mapId=null| UMS
    MPI -->|useMapSocket - campaignId, mapId| UMS
    UMS --> SS
    SS <-->|Socket.io| RH
    RH --> RA
    RH --> PR
    RH --> PG
    PR --> MEM
    RH --> RD

    CP -->|React Query HTTP| CS
    MPI -->|React Query HTTP| MS
    MPI -->|React Query HTTP| UCA
    USD -->|React Query HTTP| UCA
```

### 1.2 Socket Event Inventory

| Event | Direction | Room | Source Handler | Client Listener | Notes |
|-------|-----------|------|---------------|-----------------|-------|
| `campaign:join` | C→S | — | [`realtime.handlers.ts:286`](../apps/server/src/modules/realtime/realtime.handlers.ts:286) | — | Joins campaign room, updates presence |
| `campaign:leave` | C→S | — | [`realtime.handlers.ts:312`](../apps/server/src/modules/realtime/realtime.handlers.ts:312) | — | Leaves campaign room |
| `campaign:players_update` | S→C | campaign | [`realtime.handlers.ts:232`](../apps/server/src/modules/realtime/realtime.handlers.ts:232) | [`useMapSocket.ts:200`](../apps/client/src/hooks/useMapSocket.ts:200) | Broadcast on join/leave |
| `map:join` | C→S | — | [`realtime.handlers.ts:331`](../apps/server/src/modules/realtime/realtime.handlers.ts:331) | — | Joins map room, sends MAP_STATE |
| `map:leave` | C→S | — | [`realtime.handlers.ts:359`](../apps/server/src/modules/realtime/realtime.handlers.ts:359) | — | Leaves map room |
| `map:state` | S→C | socket | [`realtime.handlers.ts:347`](../apps/server/src/modules/realtime/realtime.handlers.ts:347) | [`useMapSocket.ts:192`](../apps/client/src/hooks/useMapSocket.ts:192) | Full hydration on join |
| `map:change` | C→S, S→C | campaign | [`realtime.handlers.ts:984`](../apps/server/src/modules/realtime/realtime.handlers.ts:984) | [`useMapSocket.ts:199`](../apps/client/src/hooks/useMapSocket.ts:199) | DM switches active map |
| `token:move` | C→S, S→C | map | [`realtime.handlers.ts:384`](../apps/server/src/modules/realtime/realtime.handlers.ts:384) | [`useMapSocket.ts:193`](../apps/client/src/hooks/useMapSocket.ts:193) | Token position update |
| `token:create` | C→S, S→C | map | [`realtime.handlers.ts:440`](../apps/server/src/modules/realtime/realtime.handlers.ts:440) | [`useMapSocket.ts:194`](../apps/client/src/hooks/useMapSocket.ts:194) | New token placed |
| `token:update` | C→S, S→C | map | [`realtime.handlers.ts:477`](../apps/server/src/modules/realtime/realtime.handlers.ts:477) | [`useMapSocket.ts:195`](../apps/client/src/hooks/useMapSocket.ts:195) | Token props changed |
| `token:delete` | C→S, S→C | map | [`realtime.handlers.ts:512`](../apps/server/src/modules/realtime/realtime.handlers.ts:512) | [`useMapSocket.ts:196`](../apps/client/src/hooks/useMapSocket.ts:196) | Token removed |
| `chat:message` | C→S, S→C | campaign | [`realtime.handlers.ts:899`](../apps/server/src/modules/realtime/realtime.handlers.ts:899) | [`useMapSocket.ts:197`](../apps/client/src/hooks/useMapSocket.ts:197) | Chat message |
| `dice:roll` | C→S, S→C | campaign | [`realtime.handlers.ts:939`](../apps/server/src/modules/realtime/realtime.handlers.ts:939) | [`useMapSocket.ts:198`](../apps/client/src/hooks/useMapSocket.ts:198) | Dice roll result |
| `cursor:move` | C→S, S→C | map | [`realtime.handlers.ts:968`](../apps/server/src/modules/realtime/realtime.handlers.ts:968) | **Not wired** | Cursor broadcasting exists but no client listener |
| `presence:update` | S→C | campaign | [`realtime.handlers.ts:300`](../apps/server/src/modules/realtime/realtime.handlers.ts:300) | **Not wired** | Presence exists but client ignores it |
| `error` | S→C | socket | [`realtime.handlers.ts:172`](../apps/server/src/modules/realtime/realtime.handlers.ts:172) | **Not wired** | Error events are emitted but never displayed to user |
| `ping`/`pong` | C↔S | socket | [`realtime.handlers.ts:1026`](../apps/server/src/modules/realtime/realtime.handlers.ts:1026) | — | Keepalive |
| Fog/Wall/Light/Terrain CRUD | C→S, S→C | map | [`realtime.handlers.ts:532-896`](../apps/server/src/modules/realtime/realtime.handlers.ts:532) | **Not wired on client** | Server handlers exist, no client listeners |

### 1.3 Identified Failure Modes & Gaps

#### GAP-1: Duplicate `useMapSocket` Instances Competing on Shared Singleton

**Hotspot:** [`useMapSocket.ts`](../apps/client/src/hooks/useMapSocket.ts:59) singleton + [`MapPageResolver`](../apps/client/src/pages/MapPage.tsx:334) + [`MapPageInner`](../apps/client/src/pages/MapPage.tsx:576)

Both `MapPageResolver` and `MapPageInner` call [`useMapSocket()`](../apps/client/src/hooks/useMapSocket.ts:86) independently. They share the same singleton socket. When `MapPageInner` unmounts during a map switch via `key={activeMapId}`, its cleanup runs [`socket.off()`](../apps/client/src/hooks/useMapSocket.ts:213) with specific handler references — but then also emits `campaign:leave` at line 227. This **leaves the campaign room** even though `MapPageResolver` is still mounted and needs it for `map:change` events.

**Symptoms:**
- After the first map switch, the player may stop receiving `map:change` broadcasts
- The `joinRooms` function at line 140 only fires on `connect` events — if the socket is already connected, the cleanup-and-remount during map switch doesn't re-join the campaign room
- Race condition: cleanup `campaign:leave` from old `MapPageInner` fires after `campaign:join` from new one

#### GAP-2: `map:state` Only Sent to Joining Socket, Not on Map Switch

**Hotspot:** [`realtime.handlers.ts:347`](../apps/server/src/modules/realtime/realtime.handlers.ts:347)

When a client emits `map:join`, the server sends `map:state` only to `socket.emit()` — the requesting socket. This is correct for initial join. However, when the DM emits `map:change`, the server broadcasts `map:change` to the campaign room, but does NOT trigger `map:state` for anyone. Each client must independently leave the old map room and join the new one. The `key={activeMapId}` approach in `MapPageResolver` works around this by forcing a full remount, but this means:

- Full React component tree teardown and rebuild on every map switch
- Loss of chat history, panel state, and other non-map state
- Race window where the old `MapPageInner` cleanup and new mount overlap

#### GAP-3: Campaign Lobby Has No Realtime Activity Stream

**Hotspot:** [`CampaignPage.tsx:159`](../apps/client/src/pages/CampaignPage.tsx:159)

`CampaignPage` uses `useMapSocket` solely for `onPlayersUpdate`, which triggers a `queryClient.invalidateQueries()`. This means:

- No realtime presence indicators — the `presence:update` event is broadcast by the server but the client never renders it
- No realtime map list updates — if another DM tab creates a map, the lobby doesn't update
- No realtime `activeMapId` sync — if the DM sets an active map from another tab or from the session, the lobby doesn't reflect it until manual refresh
- The lobby fires `campaign:join` but ignores most campaign-scoped events

#### GAP-4: React Query Cache Invalidation vs Socket State — Dual Source of Truth

**Hotspot:** [`useMaps.ts`](../apps/client/src/hooks/useMaps.ts:88) `onSuccess` invalidation + [`MapPage.tsx:697`](../apps/client/src/pages/MapPage.tsx:697) HTTP mutation + socket emit

Multiple paths update the same data:

| Action | Socket Path | HTTP Path | Cache Invalidation |
|--------|------------|-----------|-------------------|
| Token move | `emitTokenMove` → server broadcast → `handleRtTokenMove` | `moveTokenMutation.mutate` | **None** — intentional |
| Token update | Server broadcasts `token:update` → `handleRtTokenUpdate` | `updateTokenMutation.mutate` → invalidates detail query | **Yes** — races with socket |
| Token create | Server broadcasts `token:create` → `handleRtTokenCreate` | `createTokenMutation.mutate` → invalidates detail query | **Yes** — races with socket |
| Token delete | Server broadcasts `token:delete` → `handleRtTokenDelete` | `deleteTokenMutation.mutate` → invalidates detail query | **Yes** — races with socket |
| Map change | `emitMapChange` → server broadcast | `setActiveMapMutation.mutate` → invalidates campaign query | **Both paths exist** |

For token create/update/delete: the HTTP mutation's `onSuccess` invalidates the React Query cache, which triggers a refetch. This refetch returns data that may momentarily conflict with `rtTokens` state, causing a flicker where the old HTTP data briefly replaces the socket-maintained state before the socket re-hydrates.

#### GAP-5: `presence:update` Broadcast but Never Consumed

**Hotspot:** [`presence.ts`](../apps/server/src/modules/realtime/presence.ts) + [`realtime.handlers.ts:300`](../apps/server/src/modules/realtime/realtime.handlers.ts:300)

Server maintains an in-process `Map<string, PresenceRecord>` and broadcasts `presence:update` on every join/leave/disconnect. The client [`useMapSocket`](../apps/client/src/hooks/useMapSocket.ts) has no `onPresenceUpdate` callback and no listener for this event. The entire presence subsystem is dead code on the client side.

#### GAP-6: Fog/Wall/Light/Terrain Socket Handlers Exist Server-Side But Not Client-Side

**Hotspot:** [`realtime.handlers.ts:532-896`](../apps/server/src/modules/realtime/realtime.handlers.ts:532) + [`useMapSocket.ts`](../apps/client/src/hooks/useMapSocket.ts)

The server implements full CRUD socket handlers for fog, walls, lights, and terrain zones. The `useMapSocket` hook does not expose or listen for any of these events. The `map:state` payload includes these entities, but incremental updates are lost — only a full rejoin would pick up changes.

#### GAP-7: `ChatPanel.tsx` Still Exists Alongside `ChatWidget.tsx`

**Hotspot:** [`ChatPanel.tsx`](../apps/client/src/components/session/ChatPanel.tsx) + [`ChatWidget.tsx`](../apps/client/src/components/session/ChatWidget.tsx) + [`index.ts`](../apps/client/src/components/session/index.ts:8)

Both components are exported from the session barrel. `ChatPanel` is the older version. `ChatWidget` is the newer chatbot-style widget that is actually used in `MapPage.tsx`. `ChatPanel` is dead code but still exported and importable, creating confusion.

#### GAP-8: No Socket Error Handling on Client

**Hotspot:** [`realtime.handlers.ts:172`](../apps/server/src/modules/realtime/realtime.handlers.ts:172) + [`useMapSocket.ts`](../apps/client/src/hooks/useMapSocket.ts)

The server emits `error` events with `{code, message}` payloads. The client never listens for these. Socket errors are silently swallowed — the user sees no feedback when their action fails.

#### GAP-9: `onPlayersUpdate` in CampaignPage Triggers Full Query Invalidation

**Hotspot:** [`CampaignPage.tsx:152-156`](../apps/client/src/pages/CampaignPage.tsx:152)

When `campaign:players_update` fires, the handler calls `queryClient.invalidateQueries({ queryKey: ['campaigns', id] })`. This refetches the entire campaign detail including players. The socket already sends the full player list in the event payload, so this HTTP round-trip is redundant — the data could be applied directly from the socket payload.

#### GAP-10: Disconnect Cleanup Has Stale Reference

**Hotspot:** [`realtime.handlers.ts:1032`](../apps/server/src/modules/realtime/realtime.handlers.ts:1032)

```typescript
const record = (socket as any)._campaignId as string | undefined;
```

This casts to `any` and reads `_campaignId` which is never set anywhere. The actual cleanup correctly iterates `socket.rooms` to find campaign rooms, so this line is dead code that can be removed.

---

## 2 Target Unified Realtime State Model

### 2.1 Design Principles

1. **Socket is the single source of truth for session state** — React Query HTTP fetches are used only for initial hydration and non-session data
2. **One `useMapSocket` instance per page** — no competing hook instances sharing a singleton
3. **Campaign-scoped events flow through the campaign room** — chat, dice, presence, map:change, player list
4. **Map-scoped events flow through the map room** — tokens, fog, walls, lights, terrain
5. **Socket event handlers update state directly** — no redundant React Query cache invalidation for data that flows through the socket
6. **The socket module exposes callbacks for all events the server can emit** — not a partial subset

### 2.2 Target Architecture

```mermaid
flowchart TB
    subgraph Client - Campaign Lobby
        CP2[CampaignPage]
        UCL[useCampaignLobby hook - NEW]
        UCL -->|campaign:join| SS2[Singleton Socket]
        UCL -->|listens| EV1[campaign:players_update]
        UCL -->|listens| EV2[presence:update]
        UCL -->|listens| EV3[map:change]
        UCL -->|listens| EV4[chat:message]
        UCL -->|listens| EV5[error]
    end

    subgraph Client - Map Session
        MP2[MapPage - single component]
        USM[useSessionSocket hook - RENAMED]
        USM -->|campaign:join + map:join| SS2
        USM -->|listens| EV6[map:state]
        USM -->|listens| EV7[token:*]
        USM -->|listens| EV8[fog/wall/light/terrain:*]
        USM -->|listens| EV1
        USM -->|listens| EV2
        USM -->|listens| EV3
        USM -->|listens| EV4
        USM -->|listens| EV5
    end

    subgraph Stores
        SST[sessionStore - Zustand - NEW]
        CWS[chatWidgetStore - existing]
    end

    SS2 <-->|Socket.io| SRV[Server]
    USM --> SST
    UCL --> SST
```

### 2.3 State Ownership Table

| State | Owner | Hydration Source | Realtime Update Source | Notes |
|-------|-------|-----------------|----------------------|-------|
| Campaign detail | React Query | HTTP GET | `campaign:players_update` sets cache directly | No invalidation round-trip |
| Active map ID | `sessionStore` | HTTP campaign query, then socket | `map:change` event | Single source after hydration |
| Map detail metadata | React Query | HTTP GET on `mapId` change | — | Grid settings, image URL etc. |
| Token list | `sessionStore.rtTokens` | `map:state` on join | `token:move/create/update/delete` | Socket-only after hydration |
| Fog regions | `sessionStore.fogRegions` | `map:state` on join | `fog:create/update/delete` | Currently unimplemented client-side |
| Walls | `sessionStore.walls` | `map:state` on join | `wall:create/update/delete` | Currently unimplemented client-side |
| Light sources | `sessionStore.lightSources` | `map:state` on join | `light:create/update/delete` | Currently unimplemented client-side |
| Terrain zones | `sessionStore.terrainZones` | `map:state` on join | `terrain:create/update/delete` | Currently unimplemented client-side |
| Chat messages | `sessionStore.chatMessages` | Empty on mount | `chat:message` / `dice:roll` | Append-only, reset on map switch optional |
| Presence | `sessionStore.presence` | `presence:update` on join | `presence:update` events | New — currently dead |
| Player list | `sessionStore.players` | HTTP campaign query | `campaign:players_update` | Apply directly, no refetch |

### 2.4 Zustand Session Store Shape

```typescript
interface SessionStoreState {
  // ── Connection ──
  connected: boolean;
  socketId: string | null;

  // ── Campaign scope ──
  campaignId: string | null;
  activeMapId: string | null;
  players: CampaignPlayerWithUsername[];
  presence: PresenceEntry[];

  // ── Map scope ──
  rtTokens: MapToken[] | null;
  fogRegions: FogRegion[];
  walls: Wall[];
  lightSources: LightSource[];
  terrainZones: TerrainZone[];

  // ── Chat ──
  chatMessages: SessionChatMessage[];

  // ── Actions ──
  setConnected: (connected: boolean, socketId?: string) => void;
  setCampaignId: (id: string) => void;
  setActiveMapId: (id: string | null) => void;
  setPlayers: (players: CampaignPlayerWithUsername[]) => void;
  setPresence: (entries: PresenceEntry[]) => void;

  hydrateMapState: (payload: MapStatePayload) => void;
  patchToken: (tokenId: string, changes: Partial<MapToken>) => void;
  addToken: (token: MapToken) => void;
  removeToken: (tokenId: string) => void;

  addChatMessage: (msg: SessionChatMessage) => void;
  clearMapState: () => void;
  reset: () => void;
}
```

---

## 3 Dependencies & Prerequisites

### 3.1 Ordered Prerequisites

```mermaid
flowchart LR
    A[P0: Session Store] --> B[P1: Socket Hook Refactor]
    B --> C[P2: Eliminate Dual useMapSocket]
    C --> D[P3: Wire All Events]
    D --> E[P4: Remove HTTP Invalidation for Socket Data]
    E --> F[P5: Campaign Lobby Realtime]
    F --> G[P6: Cleanup Dead Code]
```

| ID | Prerequisite | Why |
|----|-------------|-----|
| P0 | Create Zustand `sessionStore` | Centralizes state so the socket hook and page components don't manage overlapping local states |
| P1 | Refactor `useMapSocket` → `useSessionSocket` | New hook writes to store instead of callbacks; single instance per page |
| P2 | Remove duplicate `useMapSocket` in `MapPageResolver` + `MapPageInner` | Eliminate campaign:leave race condition on map switch |
| P3 | Wire presence, error, fog/wall/light/terrain events | Complete the event matrix |
| P4 | Remove `queryClient.invalidateQueries` from socket-synced mutations | Eliminate HTTP/socket race conditions |
| P5 | Add `useCampaignLobby` for CampaignPage | Make lobby realtime without using the map socket hook |
| P6 | Delete dead code: `ChatPanel.tsx`, stale references, etc. | Clean tree |

### 3.2 External Dependencies

- None. All changes are internal refactoring. No new npm packages required.
- Redis adapter and Socket.io infrastructure are already configured and working.

---

## 4 Cleanup Targets — Old Code Paths to Remove

### 4.1 Files to Delete

| File | Reason |
|------|--------|
| [`apps/client/src/components/session/ChatPanel.tsx`](../apps/client/src/components/session/ChatPanel.tsx) | Superseded by [`ChatWidget.tsx`](../apps/client/src/components/session/ChatWidget.tsx); not used in any page |

### 4.2 Dead Code to Remove

| Location | Code | Reason |
|----------|------|--------|
| [`realtime.handlers.ts:1032`](../apps/server/src/modules/realtime/realtime.handlers.ts:1032) | `const record = (socket as any)._campaignId` | `_campaignId` is never set; cleanup uses `socket.rooms` instead |
| [`session/index.ts:8`](../apps/client/src/components/session/index.ts:8) | `export { ChatPanel }` | After deleting `ChatPanel.tsx` |
| [`MapPage.tsx:697`](../apps/client/src/pages/MapPage.tsx:697) | `moveTokenMutation.mutate({ tokenId, x, y })` in `handleCanvasTokenMove` | HTTP fallback for socket move is redundant — socket is reliable with reconnection; if HTTP is kept, it must not invalidate cache. Currently it doesn't, but the call adds latency for no benefit |

### 4.3 Patterns to Refactor

| Pattern | Current Location | Problem | Target |
|---------|-----------------|---------|--------|
| Callback-ref pattern in `useMapSocket` | [`useMapSocket.ts:104-122`](../apps/client/src/hooks/useMapSocket.ts:104) | 9 separate `useRef` + `useEffect` pairs for callbacks | Write to Zustand store directly; no callback refs needed |
| `rtTokens` + `rtTokensRef` local state | [`MapPage.tsx:426-432`](../apps/client/src/pages/MapPage.tsx:426) | Duplicated in component state | Move to `sessionStore.rtTokens` |
| `chatMessages` local state | [`MapPage.tsx:516`](../apps/client/src/pages/MapPage.tsx:516) | Local to `MapPageInner`, lost on map switch | Move to `sessionStore.chatMessages` |
| HTTP token mutations invalidating cache | [`useMaps.ts:82-84`](../apps/client/src/hooks/useMaps.ts:82), [`useMaps.ts:99`](../apps/client/src/hooks/useMaps.ts:99), [`useMaps.ts:110`](../apps/client/src/hooks/useMaps.ts:110) | `createToken`, `updateToken`, `deleteToken` all invalidate detail query on success | Remove `onSuccess` invalidation — socket handles state sync |
| Dual `useMapSocket` in MapPage | [`MapPage.tsx:334`](../apps/client/src/pages/MapPage.tsx:334) in Resolver + [`MapPage.tsx:576`](../apps/client/src/pages/MapPage.tsx:576) in Inner | Two hook instances compete | Single instance in a parent, or use store |
| `key={activeMapId}` forcing full remount | [`MapPage.tsx:360`](../apps/client/src/pages/MapPage.tsx:360) | Destroys and rebuilds entire component tree including chat, panels, canvas | Handle map switch via `clearMapState()` + re-join, not remount |
| `queryClient.invalidateQueries` on socket event | [`CampaignPage.tsx:154`](../apps/client/src/pages/CampaignPage.tsx:154), [`MapPage.tsx:314`](../apps/client/src/pages/MapPage.tsx:314) | HTTP round-trip to fetch data already in the socket payload | Apply socket payload data directly to React Query cache or store |

---

## 5 Phased Implementation Plan

### Phase 1: Foundation — Session Store & Socket Hook Refactor

**Goal:** Replace scattered local state and callback-ref patterns with a centralized Zustand store and a single clean socket hook.

**Tasks:**
- [ ] Create [`apps/client/src/stores/sessionStore.ts`](../apps/client/src/stores/sessionStore.ts) with shape from §2.4
- [ ] Rename `useMapSocket` → `useSessionSocket` — new hook writes to `sessionStore` directly instead of taking callback props
- [ ] `useSessionSocket` accepts `{ campaignId, mapId }` — joins rooms, binds ALL events
- [ ] `useSessionSocket` returns only emit functions — no state; consumers read from `sessionStore`
- [ ] `useSessionSocket` handles `map:change` by updating `sessionStore.activeMapId` and emitting `map:leave`/`map:join` for the new map
- [ ] Keep the singleton socket pattern but fix: only the hook instance that created the connection may emit `campaign:leave` on cleanup
- [ ] Wire `presence:update` → `sessionStore.setPresence()`
- [ ] Wire `error` events → toast notification or sessionStore error field

**Files Changed:**
- New: `apps/client/src/stores/sessionStore.ts`
- Major rewrite: `apps/client/src/hooks/useMapSocket.ts` → `apps/client/src/hooks/useSessionSocket.ts`

**Verification:**
- Socket connects and joins campaign room
- `map:state` hydrates `sessionStore.rtTokens`
- `token:move` patches store
- `map:change` updates `sessionStore.activeMapId`
- `presence:update` updates `sessionStore.presence`
- No stale closures; all event handlers read latest state from store

### Phase 2: MapPage Simplification — Single Socket Instance

**Goal:** Eliminate the `MapPageResolver` + `MapPageInner` double-hook pattern and the `key={activeMapId}` remount hack.

**Tasks:**
- [x] Merge `MapPageResolver` and `MapPageInner` into a single `MapPage` component (via thin `MapPageCore` wrapper for non-null param safety)
- [x] Single `useSessionSocket({ campaignId, mapId: activeMapId })` call at the top
- [x] Map switching: when `sessionStore.activeMapId` changes, the hook emits `map:leave` for old map, `map:join` for new map, calls `sessionStore.clearMapState()`
- [x] Chat messages persist across map switches — stored in `sessionStore.chatMessages`, scoped to campaign
- [x] Panel open/close state persists across map switches — no full remount
- [x] Remove `key={activeMapId}` from `MapPageInner` render
- [x] Remove the duplicate `useMapSocket` call that was in `MapPageResolver`
- [x] Remove all local `rtTokens`, `chatMessages` state from `MapPage` — read from `sessionStore`; `initiativeList` kept as local UI state (client-side turn advancement)

**Files Changed:**
- Major rewrite: `apps/client/src/pages/MapPage.tsx`

**Verification:**
- DM switches map → all players see new map within 1 second
- Chat history preserved after map switch
- Panel state preserved after map switch
- No `campaign:leave`/`campaign:join` emitted on map switch — only `map:leave`/`map:join`
- `MapCanvas` updates to new map data
- Console shows no duplicate event registrations

### Phase 3: Eliminate HTTP/Socket Race Conditions

**Goal:** Remove React Query cache invalidation for data that flows through socket events.

**Status: ✅ Complete — 2026-04-03**

**Tasks:**
- [x] `useCreateToken` — remove `onSuccess` invalidation; socket `token:create` broadcast handles state *(already done in Phase 1)*
- [x] `useUpdateToken` — remove `onSuccess` invalidation; socket `token:update` broadcast handles state *(already done in Phase 1)*
- [x] `useDeleteToken` — remove `onSuccess` invalidation; socket `token:delete` broadcast handles state *(already done in Phase 1)*
- [x] `handleCanvasTokenMove` — remove HTTP `moveTokenMutation.mutate()` call; socket is sufficient with reconnection
- [x] `handleMapChange` callback in MapPage — `queryClient.invalidateQueries` was already absent; `useSetActiveMap` `onSuccess` invalidation removed from `useCampaigns.ts`
- [x] `handlePlayersUpdate` — apply player list directly from socket payload via `queryClient.setQueryData` instead of `invalidateQueries` HTTP round-trip
- [x] Verify `useMapDetail` HTTP fetch is still used for initial map metadata hydration only, not for token state *(confirmed)*
- [x] Set `staleTime: Infinity` on `useMapDetail` query — prevent background refetch

**Files Changed:**
- `apps/client/src/hooks/useMaps.ts` — `staleTime` raised to `Infinity` on `useMapDetail`; token mutations already had no `onSuccess` invalidation
- `apps/client/src/hooks/useCampaigns.ts` — removed `onSuccess` invalidation from `useSetActiveMap`
- `apps/client/src/pages/MapPage.tsx` — removed `useMoveToken` import + mutation; removed HTTP persistence call from `handleCanvasTokenMove`
- `apps/client/src/pages/CampaignPage.tsx` — replaced `invalidateQueries` with `queryClient.setQueryData<CampaignDetailResponse>` for player list; removed unused `mapKeys` import

**Verification:**
- Create a token → appears on all clients via socket, no HTTP refetch visible in network tab
- Move a token → only socket traffic, no HTTP PATCH
- DM switches map → campaign query NOT refetched; socket data applied directly
- Player joins campaign → player list updates via socket, not HTTP

### Phase 4: Campaign Lobby Realtime

**Status: ✅ Complete — 2026-04-03**

**Goal:** Make the campaign lobby page fully realtime — presence, active map status, player list, chat.

**Tasks:**
- [x] Create `useCampaignLobby` hook — lightweight wrapper that joins campaign room, listens for campaign-scoped events, writes to `sessionStore`; resets store on unmount
- [x] `CampaignPage` reads `sessionStore.players` and `sessionStore.presence` for realtime updates
- [x] Display online/offline indicators on player list using presence data — green/grey dot column added to `CampaignPlayerList`
- [x] Display active map status in realtime — `activeMapId` reads from `sessionStore` first (socket-authoritative), falls back to HTTP `campaign.activeMapId` before socket syncs
- [x] When player assigns a character, server now broadcasts `campaign:players_update` (with `characterName` included) — lobby picks up automatically via socket
- [x] `broadcastCampaignPlayers` updated to join characters table so `characterName` is included in all broadcasts
- [ ] Map list `campaign:maps_update` — deferred to a later phase; maps still use HTTP polling via `useMaps` query

**Files Changed (client):**
- New: `apps/client/src/hooks/useCampaignLobby.ts`
- Modified: `apps/client/src/pages/CampaignPage.tsx` — uses `useCampaignLobby`, reads `storeActiveMapId`, reads `presence`, passes presence to player list
- Modified: `apps/client/src/components/campaign/CampaignPlayerList.tsx` — optional `presence` prop; online dot column
- Modified: `apps/client/src/hooks/useCampaigns.ts` — removed `onSuccess` invalidation from `useAssignCharacter`

**Files Changed (server):**
- Modified: `apps/server/src/modules/campaigns/campaigns.routes.ts` — `assignCharacter` route now broadcasts `campaign:players_update` after persisting
- Modified: `apps/server/src/modules/realtime/realtime.handlers.ts` — `broadcastCampaignPlayers` joins characters table; includes `characterName` in payload

**Verification:**
- Open lobby in two browsers — presence shows both users online
- DM sets active map from session view — lobby updates without refresh
- Player assigns character — player list updates for all lobby users (characterName shows)
- Player disconnects — presence indicator goes offline within 30 seconds

### Phase 5: Wire Remaining Entity Events — Fog, Walls, Lights, Terrain

**Status: ✅ Complete — 2026-04-03**

**Goal:** Complete the realtime event matrix for all map entities.

**Tasks:**
- [x] Add fog/wall/light/terrain mutation actions to `sessionStore` (addFogRegion/patchFogRegion/removeFogRegion, addWall/patchWall/removeWall, addLightSource/patchLightSource/removeLightSource, addTerrainZone/patchTerrainZone/removeTerrainZone)
- [x] `useSessionSocket` binds `fog:create/update/delete`, `wall:create/update/delete`, `light:create/update/delete`, `terrain:create/update/delete` events → each calls the corresponding store action
- [x] Each event handler updates the corresponding array in `sessionStore`
- [x] `map:state` hydration populates all arrays (was already correctly wired via `hydrateMapState` since Phase 1)
- [x] Expose emit helpers for fog/wall/light/terrain CRUD on `useSessionSocket` return (`emitFogCreate/Update/Delete`, `emitWallCreate/Update/Delete`, `emitLightCreate/Update/Delete`, `emitTerrainCreate/Update/Delete`)
- [x] `MapPage` reads all four subsystem arrays from `sessionStore` and passes them to `MapCanvas` via new optional props — store state is now reactively wired to the canvas surface
- [ ] DM tools — fog drawing, wall drawing, etc. — can emit socket events for realtime sync *(deferred: DM drawing UI not yet implemented — emit helpers are ready; canvas rendering of fog/walls/lights/terrain deferred to Phase 6 canvas work)*

**Files Changed:**
- `apps/client/src/stores/sessionStore.ts` — 12 new fog/wall/light/terrain mutation actions added to interface and implementation; `initialState` Omit type updated
- `apps/client/src/hooks/useSessionSocket.ts` — 12 new event handlers registered/deregistered; 12 new emit helpers returned; 12 new type imports from `@nomenomen/shared`
- `apps/client/src/components/map/types.ts` — `MapCanvasProps` extended with optional `fogRegions`, `walls`, `lightSources`, `terrainZones` props; shared entity types imported
- `apps/client/src/pages/MapPage.tsx` — 4 new store selector reads (fogRegions, walls, lightSources, terrainZones); all 4 passed to `MapCanvas` as props

**Verification:**
- DM draws fog → all players see it immediately
- DM places a wall → all players see it
- DM adds a light source → all players see it
- Reconnecting client receives full state including fog/walls/lights/terrain

### Phase 6: Dead Code Cleanup & Final Polish

**Goal:** Remove all dead code identified in §4 and ensure the codebase is clean.

**Tasks:**
- [ ] Delete [`ChatPanel.tsx`](../apps/client/src/components/session/ChatPanel.tsx)
- [ ] Remove `ChatPanel` export from [`session/index.ts`](../apps/client/src/components/session/index.ts:8)
- [ ] Remove dead `_campaignId` cast in [`realtime.handlers.ts:1032`](../apps/server/src/modules/realtime/realtime.handlers.ts:1032)
- [ ] Remove old `useMapSocket.ts` if fully replaced by `useSessionSocket.ts`
- [ ] Clean up any remaining `console.debug` statements added for debugging
- [ ] Verify all shared type exports are used
- [ ] Review `useSessionData` hook — may be simplified now that `sessionStore` holds party and presence data

**Files Changed:**
- Delete: `apps/client/src/components/session/ChatPanel.tsx`
- Modified: `apps/client/src/components/session/index.ts`
- Modified: `apps/server/src/modules/realtime/realtime.handlers.ts`
- Delete or rename: `apps/client/src/hooks/useMapSocket.ts`
- Review: `apps/client/src/hooks/useSessionData.ts`

**Verification:**
- `pnpm build` succeeds with no warnings
- No unused exports
- No `ChatPanel` references in codebase
- grep for `useMapSocket` finds zero results

---

## 6 Testing & Verification Matrix

### 6.1 Per-Phase Verification Checklist

| # | Scenario | Phase | How to Verify |
|---|----------|-------|---------------|
| T1 | Socket connects on page load | P1 | Console shows `Socket connected` debug message |
| T2 | `map:state` hydrates store | P1 | Open React DevTools → Zustand store shows `rtTokens` populated |
| T3 | `token:move` patches single token in store | P1 | Move token in one browser → second browser shows movement |
| T4 | `map:change` updates `activeMapId` in store | P1 | DM switches map → store updates → component re-renders with new map |
| T5 | `presence:update` populates store | P1 | Join campaign → store shows presence entry |
| T6 | Socket `error` event displayed | P1 | Force an auth error → user sees toast/notification |
| T7 | Map switch without full remount | P2 | DM switches map → no React remount; chat history preserved |
| T8 | Only `map:leave`/`map:join` on map switch | P2 | Network tab shows no `campaign:leave` during map switch |
| T9 | No duplicate event handlers | P2 | Console log count for events = 1 per event type |
| T10 | No HTTP refetch on token create | P3 | Create token → Network tab shows socket only, no GET request |
| T11 | No HTTP refetch on token move | P3 | Move token → Network tab shows socket only |
| T12 | No HTTP refetch on map change | P3 | Switch map → no campaign detail HTTP request |
| T13 | Player list updates from socket payload | P3 | Player joins → list updates without HTTP GET |
| T14 | Lobby shows presence indicators | P4 | Two browsers open lobby → both show each other as online |
| T15 | Lobby shows active map change | P4 | DM sets active map in session → lobby shows new active map |
| T16 | Lobby player list updates in realtime | P4 | Player assigns character → lobby shows character name |
| T17 | Fog CRUD flows via socket | P5 | DM creates fog → player sees it immediately |
| T18 | Reconnection restores full state | P1+ | Kill server → restart → client reconnects → full state restored |
| T19 | Multiple clients stay in sync | All | 3+ browsers all show same token positions, chat messages, presence |
| T20 | Build succeeds with no dead imports | P6 | `pnpm build` exits 0 with no warnings |

### 6.2 Regression Safeguards

| Area | Risk | Mitigation |
|------|------|------------|
| Singleton socket shared across hooks | Listener leak or premature disconnect | Track listener count in dev mode; assert ≤ 1 listener per event |
| Zustand store hydration timing | Component renders before store is populated | Store initializes with null/empty arrays; components handle loading states |
| Map switch state reset | Stale tokens from previous map shown briefly | `clearMapState()` called synchronously before `map:join` emit |
| Chat message deduplication | Same message arrives via echo and broadcast | Existing idempotency guard by `message.id` — retained |
| Presence TTL | User appears online after browser crash | Server disconnect handler calls `removePresence()` — Socket.io ping timeout detects dead connections in 60s |

---

## 7 Hotspot Reference Index

Quick lookup for the files most likely to need changes in each phase:

| File | Phases | Role |
|------|--------|------|
| [`apps/client/src/hooks/useMapSocket.ts`](../apps/client/src/hooks/useMapSocket.ts) | P1 | Rewrite → `useSessionSocket.ts` |
| [`apps/client/src/pages/MapPage.tsx`](../apps/client/src/pages/MapPage.tsx) | P1, P2, P3 | Simplify: remove local state, remove dual hooks, remove key remount |
| [`apps/client/src/stores/sessionStore.ts`](../apps/client/src/stores/sessionStore.ts) | P1, P5 | New central store |
| [`apps/client/src/hooks/useSessionData.ts`](../apps/client/src/hooks/useSessionData.ts) | P2 | Simplify: reads from store instead of props |
| [`apps/client/src/hooks/useMaps.ts`](../apps/client/src/hooks/useMaps.ts) | P3 | Remove `onSuccess` invalidations |
| [`apps/client/src/hooks/useCampaigns.ts`](../apps/client/src/hooks/useCampaigns.ts) | P3, P4 | May need direct cache set from socket data |
| [`apps/client/src/pages/CampaignPage.tsx`](../apps/client/src/pages/CampaignPage.tsx) | P4 | Add lobby realtime via `useCampaignLobby` |
| [`apps/server/src/modules/realtime/realtime.handlers.ts`](../apps/server/src/modules/realtime/realtime.handlers.ts) | P4, P6 | Add `campaign:maps_update`, clean dead code |
| [`apps/server/src/modules/realtime/realtime.types.ts`](../apps/server/src/modules/realtime/realtime.types.ts) | P4 | Add new event types |
| [`apps/server/src/modules/realtime/presence.ts`](../apps/server/src/modules/realtime/presence.ts) | P4 | Already works; client just needs to consume |
| [`apps/server/src/modules/maps/maps.routes.ts`](../apps/server/src/modules/maps/maps.routes.ts) | P4 | Broadcast `campaign:maps_update` after create/delete |
| [`packages/shared/src/types/realtime.ts`](../packages/shared/src/types/realtime.ts) | P4, P5 | Add new event type definitions |
| [`apps/client/src/components/session/ChatPanel.tsx`](../apps/client/src/components/session/ChatPanel.tsx) | P6 | Delete |
| [`apps/client/src/components/session/index.ts`](../apps/client/src/components/session/index.ts) | P6 | Remove dead export |
| [`apps/client/src/components/campaign/CampaignPlayerList.tsx`](../apps/client/src/components/campaign/CampaignPlayerList.tsx) | P4 | Add presence indicators |

---

## 8 Recommended Implementation Start

**Begin with Phase 1: Foundation.**

This phase creates the `sessionStore` and rewrites the socket hook. Every subsequent phase depends on this foundation. The phase is self-contained — it changes 2 files and creates 1 new file — and produces immediately testable results.

**First commit target:** `sessionStore.ts` + `useSessionSocket.ts` passing all of T1–T6.

**Do not begin Phase 2 until Phase 1 is verified with two browser windows showing synchronized token state, presence, and map:change events flowing correctly through the store.**
