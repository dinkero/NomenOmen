# Map/Grid/Token Architecture Re-design — v2 (Final)

> **Status**: Approved for implementation  
> **Created**: 2026-04-03  
> **Last updated**: 2026-04-03  
> **Scope**: Owlbear-style absolute world grid, map image alignment via drag/scale, edit mode vs play mode, token snap fix, realtime sync for image transform

---

## 1. Executive Summary

The user wants an **Owlbear Rodeo–style map alignment UX** where:

1. The **grid is immutable in world space** — a fixed, axis-aligned lattice at origin `(0,0)`.
2. The **map image is draggable/scalable underneath** the grid to align artwork to the grid.
3. **Edit mode vs Play mode** — in Edit mode the DM manipulates the map image; in Play mode the map is locked and only tokens move.
4. Tokens snap to the world grid regardless of how the map image was positioned.

### Current Pain Points

| Area | Issue |
|------|-------|
| Grid | Numeric sliders for offset/cellPx feel clunky; user wants drag-to-align |
| Tokens | Not sticking to grid; drag sync issues across clients |
| Coordinate model | Grid offset moves the grid, not the image — inverted from Owlbear model |

### Out of Scope for This Plan

Chat sender names, dice overlay centering, and debug overlay cleanup are tracked separately. This plan focuses exclusively on the map/grid/token architecture change.

---

## 2. Gap Analysis — Current vs Target

### 2.1 Current PixiJS Architecture

From [`MapCanvas.tsx`](../apps/client/src/components/map/MapCanvas.tsx:1):

```
Stage
 └─ worldContainer  — pan/zoom applied here; scale/x/y transform
      ├─ backgroundSprite   — map image, zIndex 0
      ├─ gridLayer          — zIndex 10
      └─ tokenLayer         — zIndex 20
```

**Problems identified in the code**:

1. **[`GridLayer.ts`](../apps/client/src/components/map/GridLayer.ts:54)**: The `_draw()` method applies `offsetX/offsetY` to shift grid lines — this is the *opposite* of the Owlbear model where the grid stays fixed and the image moves.

2. **[`gridUtils.ts`](../apps/client/src/components/map/gridUtils.ts:49)**: `snapToGrid()`, `pixelToGrid()`, and `gridToPixel()` all take `offsetX`/`offsetY` parameters that perturb the grid origin. In the new model, offset is always 0.

3. **[`TokenSprite.ts`](../apps/client/src/components/map/TokenSprite.ts:120)**: Token positioning uses `this.x = opts.token.x * this._cellPx + this._gridOffsetX` — the offset term must be removed.

4. **[`TokenLayer.ts`](../apps/client/src/components/map/TokenLayer.ts:84)**: Every `sprite.update()` and `new TokenSprite()` call passes `gridOffsetX/gridOffsetY` — all must be changed to 0 or the parameters removed entirely.

5. **[`MapCanvas.tsx`](../apps/client/src/components/map/MapCanvas.tsx:94)**: Background sprite is sized to `gridWidth * gridCellPx` and placed as a sibling — it needs its own sub-container with independent transform.

6. **[`DmGridPanel.tsx`](../apps/client/src/components/session/DmGridPanel.tsx:1)**: The entire panel is built around `gridOffsetX/gridOffsetY` sliders — it must be replaced with a map-image alignment mode.

### 2.2 Target Architecture — Immutable World Grid

```
Stage
 └─ worldContainer  — pan/zoom applied here
      ├─ mapImageContainer        — holds the map sprite; has its own x/y/scaleX/scaleY
      │    └─ mapSprite
      ├─ gridLayer                — always at origin 0,0; cellPx fixed
      └─ tokenLayer               — snaps to gridLayer coords
```

Key invariant: **`gridLayer.x = gridLayer.y = 0`** always. `cellPx` is immutable after map creation. The map image floats underneath and the DM drags/scales it to line up with the grid.

### 2.3 Data Model Changes

#### Current [`maps`](../apps/server/src/db/schema/maps.ts:17) schema fields

| Field | Type | DB Type | Purpose |
|-------|------|---------|---------|
| `gridWidth` | `integer` | `integer` | cells |
| `gridHeight` | `integer` | `integer` | cells |
| `gridCellPx` | `integer` | `integer` | pixels per cell |
| `gridOffsetX` | `integer` | `integer` | px offset of grid origin |
| `gridOffsetY` | `integer` | `integer` | px offset of grid origin |
| `imageUrl` | `text` | `text` | background image |

#### Proposed additions

| Field | DB column | DB Type | Default | Purpose |
|-------|-----------|---------|---------|---------|
| `imageX` | `image_x` | `real` | `0` | map image x-offset in world pixels |
| `imageY` | `image_y` | `real` | `0` | map image y-offset in world pixels |
| `imageScaleX` | `image_scale_x` | `real` | `1.0` | map image horizontal scale factor |
| `imageScaleY` | `image_scale_y` | `real` | `1.0` | map image vertical scale factor |

**Migration strategy**: `gridOffsetX/Y` columns are kept in the DB but **ignored** by new code. New columns are additive with defaults, so existing rows auto-migrate with zero side effects.

---

## 3. Target State Model

### 3.1 Shared TypeScript Interfaces

File: [`packages/shared/src/types/map.ts`](../packages/shared/src/types/map.ts:41)

```typescript
/** Transform for the map background image relative to the world grid. */
export interface MapImageTransform {
  x: number;       // pixels, world space
  y: number;
  scaleX: number;  // 1.0 = native resolution
  scaleY: number;
}

// GameMap gains:
export interface GameMap {
  // ... existing fields unchanged ...
  /** Map image position/scale in world space. Defaults to {x:0, y:0, scaleX:1, scaleY:1}. */
  imageTransform: MapImageTransform;
}
```

### 3.2 UpdateMapInput Extension

```typescript
export interface UpdateMapInput {
  // ... existing optional fields ...
  imageX?: number;
  imageY?: number;
  imageScaleX?: number;
  imageScaleY?: number;
}
```

### 3.3 Edit/Play Mode — Client-Only State

| Mode | Who can enter | Map image | Grid | Tokens |
|------|---------------|-----------|------|--------|
| **Edit** | DM only | Draggable, scalable | Visible, semi-transparent | Locked / dimmed |
| **Play** | All | Locked | Visible | Draggable per permissions |

Stored in Zustand or React local state — **NOT** persisted to DB. Default is Play.

```typescript
// sessionStore or local state in GameplayHud
type MapInteractionMode = 'play' | 'edit';
```

---

## 4. Realtime Sync Protocol Changes

### 4.1 New Event: `map:image:update`

File: [`packages/shared/src/types/realtime.ts`](../packages/shared/src/types/realtime.ts:63)

```typescript
// Add to WS_EVENTS:
MAP_IMAGE_UPDATE: 'map:image:update',

// New payload interface:
export interface MapImageUpdatePayload {
  mapId: string;
  transform: MapImageTransform;
}
```

| Direction | When | Payload |
|-----------|------|---------|
| C→S | DM releases drag handle or finishes scale gesture in Edit mode | `MapImageUpdatePayload` |
| S→C | Server persists to DB, then broadcasts to map room | `MapImageUpdatePayload` |

**Throttling**: During live-drag the DM client should debounce emits to ~100ms max. The final `pointerup` emit is the authoritative one that the server persists.

### 4.2 `map:state` Enhancement

The existing [`MapStatePayload`](../packages/shared/src/types/realtime.ts:146) should include the image transform so new joiners render the aligned image immediately:

```typescript
export interface MapStatePayload {
  mapId: string;
  tokens: MapToken[];
  fogRegions: FogRegion[];
  walls: Wall[];
  lightSources: LightSource[];
  terrainZones: TerrainZone[];
  // NEW:
  imageTransform: MapImageTransform;
}
```

### 4.3 `ServerToClientEvents` & `ClientToServerEvents` Updates

Add to both event maps in [`realtime.ts`](../packages/shared/src/types/realtime.ts:330):

```typescript
// ServerToClientEvents
[WS_EVENTS.MAP_IMAGE_UPDATE]: (payload: MapImageUpdatePayload) => void;

// ClientToServerEvents
[WS_EVENTS.MAP_IMAGE_UPDATE]: (payload: MapImageUpdatePayload) => void;
```

### 4.4 Session Store Addition

File: [`sessionStore.ts`](../apps/client/src/stores/sessionStore.ts:31)

```typescript
// New state field:
mapImageTransform: MapImageTransform | null;

// New actions:
setMapImageTransform: (transform: MapImageTransform) => void;

// hydrateMapState updated to also set mapImageTransform from payload
// clearMapState updated to null out mapImageTransform
```

### 4.5 Token Move Events — Unchanged but Clarified

[`TokenMovePayload`](../packages/shared/src/types/realtime.ts:173) already sends `x` and `y` as numbers. Currently these are grid coordinates (the DB column [`map_tokens.x`](../apps/server/src/db/schema/map-tokens.ts:38) is `real`).

**No payload change needed** — the values are already grid-cell coordinates. The fix is in the **client-side snap logic**, not the wire protocol. With the grid always at origin, the snap is simply:

```typescript
gx = Math.round(worldPx / cellPx)
gy = Math.round(worldPy / cellPx)
```

No offset term.

---

## 5. Token Snapping & Drag Behaviour

### 5.1 Simplified Grid Snap Logic

With grid always at `(0,0)`, [`gridUtils.ts`](../apps/client/src/components/map/gridUtils.ts:1) simplifies to:

```typescript
export function snapToGrid(px: number, py: number, cellPx: number): { px: number; py: number } {
  return {
    px: Math.round(px / cellPx) * cellPx,
    py: Math.round(py / cellPx) * cellPx,
  };
}

export function pixelToGrid(px: number, py: number, cellPx: number): { gx: number; gy: number } {
  return {
    gx: Math.floor(px / cellPx),
    gy: Math.floor(py / cellPx),
  };
}

export function gridToPixel(gx: number, gy: number, cellPx: number): { px: number; py: number } {
  return {
    px: gx * cellPx,
    py: gy * cellPx,
  };
}
```

The `offsetX`/`offsetY` parameters are removed from all signatures (breaking change, intentional).

### 5.2 Drag Sync Fix

**Observed issue**: Token position jumps or doesn't stick across clients.

**Root cause analysis from code inspection**:

1. **[`TokenSprite._handlePointerMove`](../apps/client/src/components/map/TokenSprite.ts:292)** converts screen coords to world coords via manual inverse transform — this includes `gridOffsetX/Y` in the snap, which can drift.
2. **Optimistic update race**: [`sessionStore.optimisticMoveToken`](../apps/client/src/stores/sessionStore.ts:284) patches `rtTokens` immediately, but the socket echo arrives with the same grid coords causing a redundant re-render that can flicker.

**Fix strategy**:

1. Remove `gridOffsetX/Y` from **all** snap/positioning calculations — offset is always 0.
2. On drag-end, client calls [`snapToGrid()`](../apps/client/src/components/map/gridUtils.ts:49) → [`pixelToGrid()`](../apps/client/src/components/map/gridUtils.ts:15) → emits `token:move` with integer grid coords.
3. Add a `draggingTokenIds: Set<string>` to session store. While a token ID is in this set, incoming `token:move` echoes for that token are **ignored** to prevent rubber-banding. Cleared on drag-end after a short delay (~200ms).

---

## 6. Component Change Specification

### 6.1 PixiJS Layer Changes

```mermaid
flowchart TD
    subgraph Before
        W1[worldContainer]
        W1 --> BG1[backgroundSprite zIndex=0]
        W1 --> GL1[gridLayer zIndex=10 - uses offsetX/offsetY]
        W1 --> TL1[tokenLayer zIndex=20 - uses offsetX/offsetY]
    end

    subgraph After
        W2[worldContainer]
        W2 --> MIC[mapImageContainer zIndex=0 - own x/y/scaleX/scaleY]
        MIC --> MS[mapSprite]
        W2 --> GL2[gridLayer zIndex=10 - always at 0,0]
        W2 --> TL2[tokenLayer zIndex=20 - no offset]
    end
```

### 6.2 Edit Mode Interaction Model

```mermaid
stateDiagram-v2
    state PlayMode {
        direction LR
        [*] --> Idle
        Idle --> TokenDrag: pointer down on token
        TokenDrag --> Idle: pointer up - snap and emit
        Idle --> ViewportPan: middle click or ctrl+drag
        ViewportPan --> Idle: pointer up
    }

    state EditMode {
        direction LR
        [*] --> MapIdle
        MapIdle --> MapDrag: pointer down on map image
        MapDrag --> MapIdle: pointer up - emit map:image:update
        MapIdle --> MapScale: scroll wheel or pinch
        MapScale --> MapIdle: gesture end - emit map:image:update
        MapIdle --> ViewportPanEdit: middle click or ctrl+drag
        ViewportPanEdit --> MapIdle: pointer up
    }

    [*] --> PlayMode
    PlayMode --> EditMode: DM clicks Edit toggle
    EditMode --> PlayMode: DM clicks Play toggle
```

### 6.3 Edit Mode Visual Indicators

When in Edit mode:
- **Map image**: Shows drag handles at corners and edges; semi-transparent overlay with crosshatch pattern
- **Grid**: Rendered with slightly higher opacity / distinct color to make alignment obvious
- **Tokens**: Dimmed to 40% opacity, pointer events disabled
- **Mode badge**: Prominent "EDIT MODE" pill in top-center of canvas, with "Done" button

---

## 7. File-by-File Change List

### 7.1 Database & Schema

| File | Action |
|------|--------|
| `apps/server/src/db/migrations/0006_map_image_transform.sql` | **Create**: Add `image_x`, `image_y`, `image_scale_x`, `image_scale_y` columns to `maps` |
| [`apps/server/src/db/schema/maps.ts`](../apps/server/src/db/schema/maps.ts:17) | Add 4 new `real` columns with defaults |
| `apps/server/src/db/migrations/meta/_journal.json` | Append migration entry |

### 7.2 Shared Types

| File | Action |
|------|--------|
| [`packages/shared/src/types/map.ts`](../packages/shared/src/types/map.ts:41) | Add `MapImageTransform` interface; add `imageTransform` to `GameMap`; extend `UpdateMapInput` |
| [`packages/shared/src/types/realtime.ts`](../packages/shared/src/types/realtime.ts:63) | Add `MAP_IMAGE_UPDATE` to `WS_EVENTS`; add `MapImageUpdatePayload`; extend `MapStatePayload`; update event maps |

### 7.3 Server Routes & Socket Handler

| File | Action |
|------|--------|
| `apps/server/src/modules/maps/maps.routes.ts` | Accept `imageX/imageY/imageScaleX/imageScaleY` in PATCH body |
| `apps/server/src/modules/maps/maps.service.ts` | Map new fields from/to DB; compose `imageTransform` object on read |
| Server socket handler | Handle `map:image:update` — persist + broadcast; include `imageTransform` in `map:state` payload |

### 7.4 Client — Canvas Core

| File | Action |
|------|--------|
| [`MapCanvas.tsx`](../apps/client/src/components/map/MapCanvas.tsx:1) | Create `mapImageContainer` sub-container for the background sprite; apply `imageTransform` to it; accept `mode` prop; wire edit-mode drag/scale handlers |
| [`GridLayer.ts`](../apps/client/src/components/map/GridLayer.ts:1) | Remove `offsetX/offsetY` from options and `_draw()` — grid always starts at 0,0 |
| [`gridUtils.ts`](../apps/client/src/components/map/gridUtils.ts:1) | Remove `offsetX/offsetY` params from all functions |
| [`TokenLayer.ts`](../apps/client/src/components/map/TokenLayer.ts:1) | Remove `gridOffsetX/gridOffsetY` from options, `updateGrid()`, `sync()`, `select()`, and `_handleDragEnd()` |
| [`TokenSprite.ts`](../apps/client/src/components/map/TokenSprite.ts:1) | Remove `_gridOffsetX/_gridOffsetY` fields; update constructor, `update()`, and positioning formula |
| [`types.ts`](../apps/client/src/components/map/types.ts:29) | Add `mode?: MapInteractionMode` to `MapCanvasProps`; add `onImageTransformChange?: ...` callback |

### 7.5 Client — Session UI

| File | Action |
|------|--------|
| [`DmToolbar.tsx`](../apps/client/src/components/session/DmToolbar.tsx:18) | Replace `grid` tool with `edit` tool for map-image alignment mode toggle |
| [`DmGridPanel.tsx`](../apps/client/src/components/session/DmGridPanel.tsx:1) | **Replace entirely**: new `MapAlignPanel.tsx` with visual feedback instead of numeric sliders; or simplify to cellPx-only if retained |
| [`GameplayHud.tsx`](../apps/client/src/components/session/GameplayHud.tsx:1) | Add `mapInteractionMode` state; pass to `MapCanvas`; wire edit/play toggle; show mode banner |
| [`sessionStore.ts`](../apps/client/src/stores/sessionStore.ts:1) | Add `mapImageTransform` state + `setMapImageTransform` action + `draggingTokenIds` set |
| [`useSessionSocket.ts`](../apps/client/src/hooks/useSessionSocket.ts:1) | Subscribe to `map:image:update`; add `emitMapImageUpdate()` helper; update `hydrateMapState` handler |

### 7.6 Client — Services / Hooks

| File | Action |
|------|--------|
| [`map.service.ts`](../apps/client/src/services/map.service.ts:1) | Pass new image transform fields in PATCH calls |
| [`useMaps.ts`](../apps/client/src/hooks/useMaps.ts:1) | Include `imageTransform` in cache invalidation |

---

## 8. Phased Implementation Order

```mermaid
flowchart TD
    subgraph Phase1[Phase 1 — Schema + Data Model]
        A1[Create migration 0006_map_image_transform.sql]
        A2[Update maps.ts schema - add 4 real columns]
        A3[Update shared MapImageTransform + GameMap types]
        A4[Update CreateMapInput / UpdateMapInput]
        A5[Update map routes + service to accept and return new fields]
    end

    subgraph Phase2[Phase 2 — Canvas Refactor]
        B1[MapCanvas: create mapImageContainer sub-container]
        B2[Apply imageTransform to mapImageContainer]
        B3[GridLayer: remove offset logic - grid at 0,0]
        B4[gridUtils: remove offsetX/offsetY params]
        B5[TokenLayer + TokenSprite: remove offset from all logic]
        B6[Sprite sizing: use imageTransform.scaleX/Y instead of grid*cellPx]
    end

    subgraph Phase3[Phase 3 — Edit Mode UX]
        C1[Add mode state to GameplayHud]
        C2[DmToolbar: add Edit/Play toggle button]
        C3[MapCanvas: edit-mode drag handler for mapImageContainer]
        C4[MapCanvas: edit-mode scale handler - scroll wheel / handles]
        C5[Visual indicators: dimmed tokens, mode badge, drag handles]
        C6[Replace DmGridPanel with MapAlignPanel or simplify]
    end

    subgraph Phase4[Phase 4 — Realtime + Persistence]
        D1[Add MAP_IMAGE_UPDATE to WS_EVENTS and type maps]
        D2[Server: handle map:image:update - persist + broadcast]
        D3[Server: include imageTransform in map:state payload]
        D4[Client: useSessionSocket subscribes to map:image:update]
        D5[Client: sessionStore gains mapImageTransform + draggingTokenIds]
        D6[Client: emitMapImageUpdate helper with debounce]
    end

    subgraph Phase5[Phase 5 — Token Snap Polish]
        E1[Verify simplified snap logic works end-to-end]
        E2[Add draggingTokenIds to prevent echo rubber-banding]
        E3[Test multi-client sync: DM drags token + player sees snap]
        E4[Edge cases: token at grid boundary, large tokens]
    end

    Phase1 --> Phase2 --> Phase3 --> Phase4 --> Phase5
```

---

## 9. Migration SQL — `0006_map_image_transform.sql`

```sql
-- ---------------------------------------------------------------------------
-- Migration 0006 — Add map image transform columns for Owlbear-style alignment
-- ---------------------------------------------------------------------------

ALTER TABLE maps ADD COLUMN IF NOT EXISTS image_x real NOT NULL DEFAULT 0;
ALTER TABLE maps ADD COLUMN IF NOT EXISTS image_y real NOT NULL DEFAULT 0;
ALTER TABLE maps ADD COLUMN IF NOT EXISTS image_scale_x real NOT NULL DEFAULT 1;
ALTER TABLE maps ADD COLUMN IF NOT EXISTS image_scale_y real NOT NULL DEFAULT 1;
```

---

## 10. API Contract Changes

### 10.1 GET `/api/v1/campaigns/:cid/maps/:mid`

Response `map` object gains:

```json
{
  "imageTransform": {
    "x": 0,
    "y": 0,
    "scaleX": 1.0,
    "scaleY": 1.0
  }
}
```

The server composes this from the four DB columns. `gridOffsetX`/`gridOffsetY` remain in the response for backward compat but are not used by new client code.

### 10.2 PATCH `/api/v1/campaigns/:cid/maps/:mid`

New optional body fields:

```json
{
  "imageX": 50.5,
  "imageY": -20.0,
  "imageScaleX": 1.05,
  "imageScaleY": 1.05
}
```

### 10.3 Socket Events

| Event | Direction | Payload |
|-------|-----------|---------|
| `map:image:update` | C→S, S→C | `{ mapId, transform: { x, y, scaleX, scaleY } }` |

---

## 11. Deprecation & Cleanup Targets

| File/Component | Action |
|----------------|--------|
| [`DmGridPanel.tsx`](../apps/client/src/components/session/DmGridPanel.tsx:1) | Deprecate entirely or strip to cellPx-only panel; offset sliders removed |
| [`gridUtils.ts`](../apps/client/src/components/map/gridUtils.ts:1) | Remove `offsetX/offsetY` params from all 3 exported functions |
| [`GridLayer.ts`](../apps/client/src/components/map/GridLayer.ts:1) | Remove `offsetX/offsetY` from `GridLayerOptions` and `_draw()` |
| [`TokenLayer.ts`](../apps/client/src/components/map/TokenLayer.ts:1) | Remove `gridOffsetX/gridOffsetY` from `TokenLayerOptions` and all internal uses |
| [`TokenSprite.ts`](../apps/client/src/components/map/TokenSprite.ts:1) | Remove `gridOffsetX/gridOffsetY` from `TokenSpriteOptions` and instance fields |
| [`MapCanvas.tsx`](../apps/client/src/components/map/MapCanvas.tsx:1) | Remove `map.gridOffsetX/Y` references; add `mapImageContainer` |
| `maps` DB schema | Keep `grid_offset_x/y` columns — drop in a future migration after confirming no reads |

---

## 12. Backwards Compatibility

1. **Database**: New columns have defaults — zero migration risk for existing rows.
2. **API**: Existing API consumers that don't send `imageX/Y/imageScaleX/Y` get defaults. Old `gridOffsetX/Y` fields remain in responses.
3. **Client**: `GameMap.imageTransform` falls back to `{ x: 0, y: 0, scaleX: 1, scaleY: 1 }` if the field is undefined. The server always returns it for new code.
4. **Socket**: Clients that don't listen for `map:image:update` simply won't see live image alignment from other DM sessions — no crash.

---

## 13. Acceptance Criteria

| # | Criterion | Phase |
|---|-----------|-------|
| 1 | Grid renders at world origin `(0,0)` always — no offset jitter | 2 |
| 2 | DM can drag the map image freely while the grid stays fixed | 3 |
| 3 | DM can scale the map image (uniform or per-axis) | 3 |
| 4 | Map image transform persists to DB and survives page reload | 4 |
| 5 | Other connected clients see the image move in near-realtime when DM aligns | 4 |
| 6 | In Play mode, map image is locked; tokens are draggable | 3 |
| 7 | Tokens snap to the world grid on drag-end | 2, 5 |
| 8 | Token positions sync correctly across all clients with no rubber-banding | 5 |
| 9 | New clients joining a map room receive the current `imageTransform` in `map:state` | 4 |

---

## 14. Recommended First Implementation Phase

**Phase 1 — Schema & Data Model** is the recommended starting point because:

1. It is low-risk (additive columns, no breaking changes).
2. It unblocks Phase 2 (canvas refactor) which is the core architectural change.
3. It can be merged and deployed independently.
4. No client-visible behaviour changes until Phase 2.

### Phase 1 Detailed Checklist

- [ ] Create `apps/server/src/db/migrations/0006_map_image_transform.sql` with the 4 `ALTER TABLE` statements
- [ ] Update `apps/server/src/db/migrations/meta/_journal.json` with new entry
- [ ] Add columns to [`apps/server/src/db/schema/maps.ts`](../apps/server/src/db/schema/maps.ts:17): `imageX`, `imageY`, `imageScaleX`, `imageScaleY` as `real` with defaults
- [ ] Add `MapImageTransform` interface to [`packages/shared/src/types/map.ts`](../packages/shared/src/types/map.ts:41)
- [ ] Add `imageTransform: MapImageTransform` to [`GameMap`](../packages/shared/src/types/map.ts:41) interface
- [ ] Extend [`UpdateMapInput`](../packages/shared/src/types/map.ts:175) with `imageX?`, `imageY?`, `imageScaleX?`, `imageScaleY?`
- [ ] Update map service: compose `imageTransform` from DB columns on read; decompose on write
- [ ] Update map routes: accept new fields in PATCH validation
- [ ] Verify existing tests still pass; add test for new fields round-trip

---

*End of plan.*
