# Grid Alignment & DM/Player UI Separation

> **Status:** Draft  
> **Scope:** DM-adjustable grid scale/offset aligned to map art + DM-vs-player UI split  
> **Depends on:** Working map image upload, DM token spawning/editing/dragging (all done)

---

## 1 Current State Analysis

### Grid Rendering

[`GridLayer.ts`](apps/client/src/components/map/GridLayer.ts:1) draws a static square grid using PixiJS `Graphics`. It accepts `gridWidth`, `gridHeight`, and `cellPx` — all sourced from the [`GameMap`](packages/shared/src/types/map.ts:41) entity. Lines always start at pixel `(0, 0)` with no offset.

[`gridUtils.ts`](apps/client/src/components/map/gridUtils.ts:1) provides `pixelToGrid`, `gridToPixel`, `snapToGrid`, and `clampGridPos`. None of these account for a grid offset; they all assume the grid origin is `(0, 0)`.

### Data Model

[`maps`](apps/server/src/db/schema/maps.ts:17) DB table stores:
- `gridWidth` / `gridHeight` (cells)
- `gridCellPx` (px per cell, default 70)
- `gridType` (square / hex / none)

There are **no columns** for grid X/Y offset. The [`GameMap`](packages/shared/src/types/map.ts:41) type, [`updateMapSchema`](packages/shared/src/schemas/map.schema.ts:53), and [`UpdateMapInput`](packages/shared/src/types/map.ts:169) likewise have no offset fields.

### MapCanvas

[`MapCanvas.tsx`](apps/client/src/components/map/MapCanvas.tsx:31) creates the PixiJS app and layers. The background sprite is sized to `gridWidth * gridCellPx` × `gridHeight * gridCellPx`, and the `GridLayer` is placed at the same origin. There is no mechanism to shift the grid relative to the background image.

### Session UI — DM vs Player

[`MapPage.tsx`](apps/client/src/pages/MapPage.tsx:758) renders a single layout for both roles. DM-only elements are guarded by `session.isDm`:
- [`DmToolbar`](apps/client/src/components/session/DmToolbar.tsx:28) — tool palette (select, wall, fog, light, measure, ping)
- [`DmTokenPanel`](apps/client/src/components/session/DmTokenPanel.tsx:46) — spawn/remove tokens
- [`DmTokenEditPanel`](apps/client/src/components/session/DmTokenEditPanel.tsx) — edit selected token

Players see the same `MapCanvas`, `PartyPanel`, `RightPanel`, and `ChatPanel` as the DM. There is **no map-settings panel, no grid adjustment UI**, and no concept of a "DM settings sidebar" that players cannot see.

---

## 2 Requirements

### R1 — Grid Alignment Controls (DM only)

The DM must be able to:

1. **Change grid cell size** (`gridCellPx`) — continuous slider or number input (10–300 px).
2. **Set grid X/Y offset** — move the grid origin so lines align with pre-drawn map art. Offset in pixels, range `[0, cellPx)` for each axis.
3. **See a real-time preview** of grid changes overlaid on the map image before saving.
4. **Persist** grid settings so all players see the aligned grid when they connect.

### R2 — DM vs Player UI Separation

1. **DM view** includes all controls: map settings, grid alignment, token management, fog/wall/light tools, and the full canvas.
2. **Player view** is stripped down: canvas + chat + party panel + right panel (character sheet). No DM controls are visible.
3. A dedicated **DM Settings Panel** (new component) holds grid alignment and future map-level settings (fog toggle, grid style, etc.).

---

## 3 Technical Design

### 3.1 Schema & API Changes

#### 3.1.1 New DB Columns

Add two integer columns to the `maps` table:

| Column | Type | Default | Description |
|--------|------|---------|-------------|
| `grid_offset_x` | `integer` | `0` | Horizontal pixel offset of the grid origin |
| `grid_offset_y` | `integer` | `0` | Vertical pixel offset of the grid origin |

Create migration file `apps/server/src/db/migrations/0005_grid_offset.sql`.

#### 3.1.2 Shared Types

Add `gridOffsetX` and `gridOffsetY` to:

- [`GameMap`](packages/shared/src/types/map.ts:41) interface
- [`CreateMapInput`](packages/shared/src/types/map.ts:159) (optional, default 0)
- [`UpdateMapInput`](packages/shared/src/types/map.ts:169) (optional)
- [`gameMapEntitySchema`](packages/shared/src/schemas/map.schema.ts:180) (z.number().int())
- [`createMapSchema`](packages/shared/src/schemas/map.schema.ts:40) (z.number().int().min(0).max(300).default(0))
- [`updateMapSchema`](packages/shared/src/schemas/map.schema.ts:53) (z.number().int().min(0).max(300).optional())

#### 3.1.3 Server DTO

Update [`toMapDto`](apps/server/src/modules/maps/maps.service.ts:68) to include `gridOffsetX` / `gridOffsetY`.

The existing `PATCH /maps/:mapId` route already parses `updateMapSchema` and applies it — no new route needed. Once the schema includes the new fields they flow through automatically.

#### 3.1.4 Socket Broadcast

When the DM saves grid settings, the server should broadcast a new `map:gridUpdate` event (or reuse `map:state`) so connected players see the change in real time without a page reload.

### 3.2 Client — Grid Rendering with Offset

#### 3.2.1 GridLayer Changes

[`GridLayer`](apps/client/src/components/map/GridLayer.ts:7) `GridLayerOptions` gains:
```
offsetX?: number;  // px, default 0
offsetY?: number;  // px, default 0
```

The [`_draw()`](apps/client/src/components/map/GridLayer.ts:45) method shifts all line start positions by `(offsetX, offsetY)` and extends the grid one extra row/column to cover the visible area:

```
Vertical lines:  x = offsetX + col * cellPx  for col in [-1 .. gridWidth]
Horizontal lines: y = offsetY + row * cellPx  for row in [-1 .. gridHeight]
```

Lines outside `[0, totalW]` / `[0, totalH]` are clipped by setting the PixiJS Graphics mask or by clamping draw coordinates.

#### 3.2.2 Grid Utility Updates

[`snapToGrid`](apps/client/src/components/map/gridUtils.ts:34) and [`pixelToGrid`](apps/client/src/components/map/gridUtils.ts:6) must account for offset:

```ts
function pixelToGrid(px, py, cellPx, offsetX = 0, offsetY = 0) {
  return {
    gx: Math.floor((px - offsetX) / cellPx),
    gy: Math.floor((py - offsetY) / cellPx),
  };
}

function snapToGrid(px, py, cellPx, offsetX = 0, offsetY = 0) {
  return {
    px: Math.round((px - offsetX) / cellPx) * cellPx + offsetX,
    py: Math.round((py - offsetY) / cellPx) * cellPx + offsetY,
  };
}
```

#### 3.2.3 MapCanvas Integration

[`MapCanvas.tsx`](apps/client/src/components/map/MapCanvas.tsx:109) passes `map.gridOffsetX` / `map.gridOffsetY` to the `GridLayer` constructor and to `TokenLayer` (for snap calculations). When map props change, the existing `gridLayerRef.current?.refresh()` call propagates the new offset.

### 3.3 Client — DM Grid Alignment (Exact Owlbear Rodeo Replica)

#### How Owlbear Rodeo Does It

In Owlbear Rodeo, the DM opens **Map Settings → Grid**, which presents:

1. A **full-screen alignment mode** that dims the background and highlights the grid.
2. **Two draggable crosshair points** placed on the map. The DM positions them on two known grid intersection points visible in the map art.
3. Two separate numeric inputs: **"Columns"** (number of grid columns between the two points horizontally) and **"Rows"** (number of grid rows between the two points vertically).
4. The system **auto-calculates cell width and height** independently: `cellW = |pointB.x - pointA.x| / columns`, `cellH = |pointB.y - pointA.y| / rows`. For square grids, it averages/locks them.
5. The system **auto-calculates offset**: `offsetX = pointA.x % cellW`, `offsetY = pointA.y % cellH`.
6. The grid preview **updates in real time** as the DM drags points or changes column/row counts.
7. A **"Done"** button exits alignment mode and saves. A **"Cancel"** reverts.

We replicate this workflow exactly.

#### New Components

**`DmGridPanel.tsx`** — `apps/client/src/components/session/DmGridPanel.tsx`

Floating side panel that appears when the DM activates grid alignment. Contains:

| Control | Description |
|---------|-------------|
| **Alignment toggle** | "Edit Grid" button that enters/exits alignment mode |
| **Columns** | Number input — how many grid columns span between the two points |
| **Rows** | Number input — how many grid rows span between the two points |
| **Computed cell size** | Read-only display showing the calculated cell px |
| **Grid type** | Dropdown: square / hex / none |
| **Grid color** | Color picker for grid line color |
| **Grid opacity** | Slider 0–1 for grid line opacity |
| **Done** | Save computed values via `PATCH /maps/:mapId` and exit alignment mode |
| **Cancel** | Revert to saved values and exit alignment mode |

**`GridAlignmentOverlay.ts`** — `apps/client/src/components/map/GridAlignmentOverlay.ts`

PixiJS Container rendered at zIndex 15 only during alignment mode. Contains:

- **Two draggable crosshair handles** — large circle + crosshair lines, each separately positionable. Handle A is yellow, Handle B is cyan (matching Owlbear Rodeo's visual language).
- **Connecting dashed line** between the two handles.
- **Measurement labels** — floating text next to each handle showing pixel coordinates, and a label at the midpoint showing computed cell size.
- **Dimmed background overlay** — semi-transparent dark layer behind the grid to improve visibility of alignment points against busy map art.

Handles operate in **world space** (not screen space) so they zoom/pan correctly with the map.

**UX flow — exact Owlbear reproduction:**

```mermaid
flowchart TD
    A[DM clicks Edit Grid in toolbar/panel] --> B[Enter alignment mode]
    B --> C[Background dims, grid highlights in bright color]
    C --> D[Two crosshair handles appear at default positions]
    D --> E[DM drags Handle A to a known grid intersection on the map art]
    E --> F[DM drags Handle B to another grid intersection]
    F --> G[DM enters column count and row count in side panel]
    G --> H[System computes cellW cellH offsetX offsetY]
    H --> I[Grid preview redraws instantly with computed values]
    I --> J{Happy with alignment?}
    J -->|Yes| K[DM clicks Done]
    K --> L[PATCH /maps/:mapId with gridCellPx gridOffsetX gridOffsetY]
    L --> M[Server persists and broadcasts map:gridUpdate]
    M --> N[All clients see aligned grid]
    J -->|No| O[DM adjusts handles or column/row counts]
    O --> H
    J -->|Abort| P[DM clicks Cancel]
    P --> Q[Revert to persisted values, exit alignment mode]
```

#### Auto-Compute Algorithm

```ts
// Given two handle positions in world-pixel space:
const dx = Math.abs(handleB.x - handleA.x);
const dy = Math.abs(handleB.y - handleA.y);

// Column/row counts from the side panel inputs:
const cellW = columns > 0 ? dx / columns : currentCellPx;
const cellH = rows > 0 ? dy / rows : currentCellPx;

// For square grids, average to a single cell size:
const cellPx = gridType === 'square'
  ? Math.round((cellW + cellH) / 2)
  : Math.round(cellW); // hex grids use width

// Offset = position of Handle A modulo cell size
const offsetX = ((handleA.x % cellPx) + cellPx) % cellPx;
const offsetY = ((handleA.y % cellPx) + cellPx) % cellPx;
```

#### Local Preview State

While in alignment mode, a local `gridPreview` state overrides the map's grid values for the canvas. No API calls until "Done".

```ts
interface GridAlignmentState {
  active: boolean;
  handleA: { x: number; y: number };
  handleB: { x: number; y: number };
  columns: number;         // grid columns between handles
  rows: number;            // grid rows between handles
  // Computed (derived, not user-input):
  computedCellPx: number;
  computedOffsetX: number;
  computedOffsetY: number;
}
```

The `effectiveMap` passed to `MapCanvas` merges preview values when alignment is active:

```ts
const effectiveMap = gridAlignment.active
  ? {
      ...map,
      gridCellPx: gridAlignment.computedCellPx,
      gridOffsetX: gridAlignment.computedOffsetX,
      gridOffsetY: gridAlignment.computedOffsetY,
    }
  : map;
```

### 3.4 Owlbear Rodeo-Style Full UI Redesign

The current NomenOmen layout uses a traditional sidebar-based design: fixed top bar, left panel for party, right panel for character sheet, and a bottom chat bar. This fundamentally differs from Owlbear Rodeo's approach, which gives **maximum canvas space** with floating, dismissible panels and a bottom dock.

#### 3.4.1 Owlbear Rodeo UI Anatomy (Reference)

From the Owlbear docs and screenshots, the layout is:

```
┌──────────────────────────────────────────────────────────────┐
│ 🐻 👤 ⚙  (top-left: logo, players, settings)       ▼ (top-right: collapse)  │
│                                                              │
│  ┌─────────┐                                    ┌──────────┐│
│  │ Players  │                                    │ Move     ││
│  │ ● GM     │     FULL-SCREEN MAP CANVAS         │ Rotate   ││
│  │ ● Player │                                    │ Fog      ││
│  └─────────┘      (tokens, grid, map art)        │ Draw     ││
│                                                  │ Pointer  ││
│  ┌──────────┐                                    │ Text     ││
│  │ Init/HP  │                                    │ Undo     ││
│  │ tracker  │                                    └──────────┘│
│  └──────────┘                                                │
│                                                              │
│ ┌──────────── Bottom Dock ──────────────────────────────────┐│
│ │ ⋮ │ ◆ Scene │ 🔍│🖼│⛰│🏗│🏠│✂│💬│🎲│⊞│        │ 5ft │││
│ └────────────────────────────────────────────────────────────┘│
└──────────────────────────────────────────────────────────────┘
```

Key design principles:
1. **Canvas-first** — the map fills the entire viewport with no permanent sidebars
2. **Floating panels** — all UI elements float over the canvas and can be dismissed
3. **Bottom dock** — central navigation bar at the bottom for all asset management
4. **Right toolbar** — vertical tool palette on the right edge for DM drawing/interaction tools
5. **Top-left cluster** — small icon group for settings, players, and dice
6. **Minimal player view** — players see the map, the bottom dock, and their own tokens; no DM tools

#### 3.4.2 New Layout Architecture for NomenOmen

We migrate from the current sidebar layout to an Owlbear-style floating layout:

```mermaid
flowchart TB
    subgraph Owlbear-style Layout
        direction TB
        TL[Top-Left: Logo + Players + Settings icons]
        TR[Top-Right: Collapse/expand panel toggle]
        RT[Right: Vertical Tool Palette - DM only]
        BD[Bottom: Dock Bar - scene/map/tokens/chat/dice/grid]
        FP[Floating Panels - dismiss on click-away]
        MC[Full-Screen MapCanvas]
    end
```

**Current vs New component mapping:**

| Current Component | New Owlbear-style Equivalent | Notes |
|---|---|---|
| [`SessionTopBar`](apps/client/src/components/session/SessionTopBar.tsx) | **TopLeftCluster** — 3 small icons: back, players, settings | Replaces the full-width bar. Scene/map name moves to bottom dock. |
| [`PartyPanel`](apps/client/src/components/session/PartyPanel.tsx) | **PlayersFloatingPanel** — expands from top-left Players icon | Floating, dark, semi-transparent. Shows initiative + party HP. |
| [`DmToolbar`](apps/client/src/components/session/DmToolbar.tsx) | **RightToolbar** — vertical icon strip on right edge | Same tools, right-side position like Owlbear. DM-only. |
| [`DmTokenPanel`](apps/client/src/components/session/DmTokenPanel.tsx) | Moves into **Bottom Dock → Characters tab** | Token spawning via the dock asset manager panel. |
| [`DmTokenEditPanel`](apps/client/src/components/session/DmTokenEditPanel.tsx) | **Top Context Bar** — appears when a token is selected | Like Owlbear's context-sensitive action bar at top-center. |
| [`RightPanel`](apps/client/src/components/session/RightPanel.tsx) | **CharacterSheetFloatingPanel** — opens from dock or token click | Floating panel over the canvas, no permanent sidebar. |
| [`ChatPanel`](apps/client/src/components/session/ChatPanel.tsx) | **Bottom Dock → Chat tab** — chat panel pops up from dock | Chat as a floating panel activated from the dock, not a permanent bar. |
| `DmGridPanel` (new) | **Bottom Dock → Grid icon** — grid settings/alignment panel | Launches grid alignment mode from the dock. |

#### 3.4.3 New Component Tree

```
MapPage.tsx
├── TopLeftCluster.tsx          (logo/back, players icon, settings icon)
│   └── PlayersFloatingPanel    (expands on click)
├── TopContextBar.tsx           (appears when token selected - DM: edit/resize/visibility)
├── MapCanvas                   (FULL VIEWPORT - PixiJS)
│   ├── GridLayer
│   ├── TokenLayer
│   └── GridAlignmentOverlay    (when active)
├── RightToolbar.tsx            (DM only: move/wall/fog/light/draw/pointer/text/undo)
├── BottomDock.tsx              (always visible)
│   ├── SceneLabel              (current map name)
│   ├── DockButton: Search
│   ├── DockButton: Maps        (DM: opens map switcher panel)
│   ├── DockButton: Tokens      (DM: opens token asset manager)
│   ├── DockButton: Characters  (opens character list/spawn)
│   ├── DockButton: Chat        (toggles chat floating panel)
│   ├── DockButton: Dice        (opens dice roller)
│   └── DockButton: Grid        (DM: opens grid settings/alignment)
├── ChatFloatingPanel.tsx       (from dock)
├── DiceFloatingPanel.tsx       (from dock)
├── MapSwitcherPanel.tsx        (DM: from dock)
├── TokenAssetPanel.tsx         (DM: from dock)
├── CharacterSheetPanel.tsx     (from dock or token click)
└── GridSettingsPanel.tsx       (DM: from dock)
```

#### 3.4.4 DM vs Player View Differences

| UI Element | DM | Player |
|---|---|---|
| TopLeftCluster | All 3 icons | All 3 icons (settings limited) |
| RightToolbar | Full tool palette | Hidden |
| TopContextBar | Token edit controls on select | Token name/HP on select |
| BottomDock — Maps | Map switcher | Hidden |
| BottomDock — Tokens | Token asset manager | Hidden |
| BottomDock — Grid | Grid alignment | Hidden |
| BottomDock — Characters | Spawn characters + view | View own character only |
| BottomDock — Chat | Full chat | Full chat |
| BottomDock — Dice | Full dice | Full dice |
| Invisible tokens | Shown at 50% opacity | Hidden |
| Token dragging | All tokens | Own token only |

#### 3.4.5 Floating Panel Behavior

Following Owlbear Rodeo's pattern:
- Panels open from their dock button with a **slide-up animation**
- Only one dock panel is open at a time (clicking another closes the current)
- Panels have a **dark, semi-transparent background** with rounded corners
- Panels can be **dismissed** by clicking outside or pressing Escape
- Panel state is local (not persisted) — they reset on page reload
- The PlayersFloatingPanel is an exception: it can be open alongside a dock panel

#### 3.4.6 Player-Visible Token Filtering

Tokens with `visible: false` must be filtered for players:

```ts
const visibleTokens = isDm
  ? tokens
  : tokens.filter(t => t.visible);
```

DM sees all tokens; invisible ones rendered at 50% opacity in `TokenSprite`.

---

## 4 Staged Implementation Plan

### Stage 1 — Grid Offset Data Model (Backend + Shared)

1. Create migration `0005_grid_offset.sql` adding `grid_offset_x` and `grid_offset_y` columns to `maps`.
2. Update [`maps.ts`](apps/server/src/db/schema/maps.ts:17) Drizzle schema with the new columns.
3. Update [`map.ts`](packages/shared/src/types/map.ts:41) `GameMap`, `CreateMapInput`, `UpdateMapInput` types.
4. Update [`map.schema.ts`](packages/shared/src/schemas/map.schema.ts:40) Zod schemas (`createMapSchema`, `updateMapSchema`, `gameMapEntitySchema`).
5. Update [`toMapDto`](apps/server/src/modules/maps/maps.service.ts:68) to include new fields.
6. Verify: `PATCH /maps/:mapId { gridOffsetX: 10, gridOffsetY: 5 }` persists and returns correctly.

### Stage 2 — Grid Rendering with Offset (Client Canvas)

7. Update [`GridLayerOptions`](apps/client/src/components/map/GridLayer.ts:7) to include `offsetX` / `offsetY`.
8. Rewrite [`GridLayer._draw()`](apps/client/src/components/map/GridLayer.ts:45) to render offset lines and clip to map bounds.
9. Update [`pixelToGrid`](apps/client/src/components/map/gridUtils.ts:6), [`snapToGrid`](apps/client/src/components/map/gridUtils.ts:34), [`gridToPixel`](apps/client/src/components/map/gridUtils.ts:18) to accept and apply offset.
10. Update [`MapCanvas.tsx`](apps/client/src/components/map/MapCanvas.tsx:109) to pass offset to `GridLayer` and `TokenLayer`.
11. Update [`TokenLayer`](apps/client/src/components/map/TokenLayer.ts) / [`TokenSprite`](apps/client/src/components/map/TokenSprite.ts) snap logic to use offset-aware functions.
12. Verify: setting `gridOffsetX=15, gridOffsetY=15` via API shifts the visible grid on refresh.

### Stage 3 — DM Grid Alignment UI (Owlbear Rodeo-style)

13. Create `GridAlignmentOverlay.ts` in `apps/client/src/components/map/` — PixiJS Container with two draggable crosshair handles, connecting rectangle, and computed cell-size label.
14. Create `DmGridPanel.tsx` in `apps/client/src/components/session/` — floating panel with: alignment mode toggle, cell-span input, nudge ±1px buttons, collapsible numeric fallback controls (sliders for cellPx/offsetX/offsetY), grid style dropdown, and Apply/Cancel buttons.
15. Add `GridAlignmentState` management in `MapPage.tsx` — local state for preview values, handle positions, alignment-mode flag, cell span count.
16. Add "⊞ Grid" tool entry in [`DmToolbar`](apps/client/src/components/session/DmToolbar.tsx:14) that toggles alignment mode and opens `DmGridPanel`.
17. Wire `GridAlignmentOverlay` into `MapCanvas` — render at zIndex 15 only when alignment mode is active; relay handle drag events up to auto-compute `cellPx` and offset.
18. Implement auto-compute: `cellPx = dist(handleA, handleB) / cellSpan`, `offsetX = handleA.x % cellPx`, `offsetY = handleA.y % cellPx`. Update grid preview live as handles are dragged.
19. On Apply: call `useUpdateMap` mutation with computed values, exit alignment mode. On Cancel: revert to persisted map values, exit alignment mode.
20. Add `MapCanvas` reactivity: when `map.gridCellPx`, `map.gridOffsetX`, or `map.gridOffsetY` change, call `gridLayerRef.current?.refresh()` and resize the background sprite.
21. Verify: DM enters alignment mode, drags handles onto map art grid intersections, grid snaps to align in real-time, DM applies, grid persists on reload.

### Stage 4 — Real-time Grid Sync

22. Define `map:gridUpdate` socket event in shared types ([`realtime.ts`](packages/shared/src/types/realtime.ts) and [`realtime.schema.ts`](packages/shared/src/schemas/realtime.schema.ts)).
23. Server: after `PATCH /maps/:mapId` succeeds with grid changes, broadcast `map:gridUpdate` to all clients in the map room.
24. Client: handle `map:gridUpdate` in [`useMapSocket`](apps/client/src/hooks/useMapSocket.ts) — update cached map data and trigger canvas refresh.
25. Verify: DM saves grid settings, player's canvas updates in real time without page reload.

### Stage 5 — Owlbear-Style Layout Shell (UI Redesign)

26. Create `BottomDock.tsx` — horizontal dock bar at bottom-center with icon buttons for: map label, search, maps (DM), tokens (DM), characters, chat, dice, grid (DM). Uses dark semi-transparent background, rounded pill shape.
27. Create `TopLeftCluster.tsx` — 3 small icon buttons: back/logo, players toggle, settings toggle. Replaces `SessionTopBar`.
28. Create `TopContextBar.tsx` — appears at top-center when a token is selected. DM: edit/resize/visibility/delete controls. Player: name + HP display.
29. Create `RightToolbar.tsx` — vertical icon strip on right edge. Refactors existing `DmToolbar` to right-side position. DM-only.
30. Create `PlayersFloatingPanel.tsx` — floating panel from top-left. Shows party list + initiative tracker. Replaces `PartyPanel`.
31. Create `ChatFloatingPanel.tsx` — floating panel from bottom dock. Wraps existing `ChatPanel` content.
32. Create `DiceFloatingPanel.tsx` — floating dice roller panel from dock.
33. Create `CharacterSheetPanel.tsx` — floating character sheet panel. Replaces `RightPanel`.
34. Create `useDockState.ts` hook — manages which dock panel is open, exclusive toggle logic, click-away dismiss.
35. Rewrite [`MapPage.tsx`](apps/client/src/pages/MapPage.tsx) layout to Owlbear-style: full-viewport canvas + floating components layered on top. Remove sidebar/fixed-panel layout.

### Stage 6 — DM/Player Visibility Polish

36. Filter invisible tokens for player view in `MapPage.tsx`.
37. Add 50% opacity treatment for invisible tokens in DM view ([`TokenSprite.ts`](apps/client/src/components/map/TokenSprite.ts)).
38. Conditionally hide DM-only dock buttons (Maps, Tokens, Grid) for player view.
39. Show simplified TopContextBar for players (name + HP only, no edit controls).
40. Export all new components from barrel files.

### Stage 7 — Testing & Edge Cases

41. Test grid alignment with various map images (different sizes, non-square, high-res).
42. Test Owlbear-style handle dragging accuracy at different zoom levels — handle positions must be in world-space, not screen-space.
43. Test offset wrap-around: when offset ≥ cellPx, clamp or modulo to `[0, cellPx)`.
44. Test player reconnection after DM changes grid — verify socket hydrates latest settings.
45. Test that players cannot call `PATCH /maps/:mapId` directly (DM-only enforcement in [`assertMapDmAccess`](apps/server/src/modules/maps/maps.service.ts:241)).
46. Test floating panel dismiss behavior (click-away, Escape key, exclusive toggle).
47. Test responsive layout — dock should work on smaller viewports.

---

## 5 File Change Summary

### Backend / Shared

| File | Change |
|------|--------|
| `apps/server/src/db/migrations/0005_grid_offset.sql` | **New** — add `grid_offset_x`, `grid_offset_y` columns |
| [`apps/server/src/db/schema/maps.ts`](apps/server/src/db/schema/maps.ts) | Add `gridOffsetX`, `gridOffsetY` columns |
| [`packages/shared/src/types/map.ts`](packages/shared/src/types/map.ts) | Add fields to `GameMap`, `CreateMapInput`, `UpdateMapInput` |
| [`packages/shared/src/schemas/map.schema.ts`](packages/shared/src/schemas/map.schema.ts) | Add fields to Zod schemas |
| [`apps/server/src/modules/maps/maps.service.ts`](apps/server/src/modules/maps/maps.service.ts) | Update `toMapDto`; add grid-update broadcast |
| [`packages/shared/src/types/realtime.ts`](packages/shared/src/types/realtime.ts) | Add `map:gridUpdate` event types |
| [`packages/shared/src/schemas/realtime.schema.ts`](packages/shared/src/schemas/realtime.schema.ts) | Add `gridUpdatePayloadSchema` |
| [`apps/server/src/modules/realtime/realtime.handlers.ts`](apps/server/src/modules/realtime/realtime.handlers.ts) | Broadcast grid updates after map PATCH |

### Canvas / Grid Layer

| File | Change |
|------|--------|
| [`apps/client/src/components/map/GridLayer.ts`](apps/client/src/components/map/GridLayer.ts) | Support offset in options and drawing |
| [`apps/client/src/components/map/gridUtils.ts`](apps/client/src/components/map/gridUtils.ts) | Add offset params to all functions |
| [`apps/client/src/components/map/MapCanvas.tsx`](apps/client/src/components/map/MapCanvas.tsx) | Pass offset to layers; support alignment overlay; react to grid changes |
| [`apps/client/src/components/map/TokenLayer.ts`](apps/client/src/components/map/TokenLayer.ts) | Use offset-aware snap |
| [`apps/client/src/components/map/TokenSprite.ts`](apps/client/src/components/map/TokenSprite.ts) | Offset-aware positioning; invisible token 50% opacity |
| `apps/client/src/components/map/GridAlignmentOverlay.ts` | **New** — PixiJS draggable handle overlay for visual grid alignment |
| [`apps/client/src/components/map/index.ts`](apps/client/src/components/map/index.ts) | Export `GridAlignmentOverlay` |

### Owlbear-Style Layout Components (New)

| File | Change |
|------|--------|
| `apps/client/src/components/session/BottomDock.tsx` | **New** — bottom dock bar with icon buttons |
| `apps/client/src/components/session/TopLeftCluster.tsx` | **New** — top-left icon group (back, players, settings) |
| `apps/client/src/components/session/TopContextBar.tsx` | **New** — context-sensitive action bar for selected token |
| `apps/client/src/components/session/RightToolbar.tsx` | **New** — right-edge vertical tool palette (refactored from DmToolbar) |
| `apps/client/src/components/session/PlayersFloatingPanel.tsx` | **New** — floating party/initiative panel |
| `apps/client/src/components/session/ChatFloatingPanel.tsx` | **New** — floating chat panel from dock |
| `apps/client/src/components/session/DiceFloatingPanel.tsx` | **New** — floating dice roller from dock |
| `apps/client/src/components/session/CharacterSheetPanel.tsx` | **New** — floating character sheet from dock |
| `apps/client/src/components/session/GridSettingsPanel.tsx` | **New** — grid alignment/settings panel from dock |
| `apps/client/src/hooks/useDockState.ts` | **New** — dock panel state management hook |

### Modified Existing Components

| File | Change |
|------|--------|
| [`apps/client/src/pages/MapPage.tsx`](apps/client/src/pages/MapPage.tsx) | **Major rewrite** — Owlbear-style layout with floating panels |
| [`apps/client/src/components/session/index.ts`](apps/client/src/components/session/index.ts) | Export all new components |
| [`apps/client/src/hooks/useMapSocket.ts`](apps/client/src/hooks/useMapSocket.ts) | Handle `map:gridUpdate` event |

### Deprecated (Replaced but Not Deleted)

| File | Status |
|------|--------|
| [`apps/client/src/components/session/SessionTopBar.tsx`](apps/client/src/components/session/SessionTopBar.tsx) | Replaced by `TopLeftCluster` + `BottomDock` scene label |
| [`apps/client/src/components/session/DmToolbar.tsx`](apps/client/src/components/session/DmToolbar.tsx) | Replaced by `RightToolbar` |
| [`apps/client/src/components/session/PartyPanel.tsx`](apps/client/src/components/session/PartyPanel.tsx) | Replaced by `PlayersFloatingPanel` |
| [`apps/client/src/components/session/RightPanel.tsx`](apps/client/src/components/session/RightPanel.tsx) | Replaced by `CharacterSheetPanel` |
| [`apps/client/src/components/session/ChatPanel.tsx`](apps/client/src/components/session/ChatPanel.tsx) | Wrapped by `ChatFloatingPanel` (content reused) |
| [`apps/client/src/components/session/DmGridPanel.tsx`](apps/client/src/components/session/DmGridPanel.tsx) | Merged into `GridSettingsPanel` |

---

## 6 Recommended First Implementation Slice

**Stage 1 + Stage 2** — the backend schema change plus the offset-aware grid rendering. This is the foundation that everything else depends on and can be verified end-to-end by calling `PATCH /maps/:mapId` with offset values and seeing the grid shift on the canvas. No new UI components are needed for this slice — you can test via API directly.

**Stage 5 (Owlbear layout shell)** is the largest piece of work but is entirely client-side and orthogonal to the grid offset backend work. It can be developed in parallel or immediately after Stages 1-2 since it only depends on the existing `isDm` flag and map data that already flows through props.

The recommended order is:
1. **Stages 1-2** (grid offset backend + canvas) — foundation
2. **Stage 5** (Owlbear layout shell) — biggest visual impact, makes it "feel like Owlbear"
3. **Stage 3** (grid alignment UI) — builds on both the offset API and the new dock layout
4. **Stage 4** (real-time sync) — polish
5. **Stages 6-7** (visibility polish + testing) — hardening
