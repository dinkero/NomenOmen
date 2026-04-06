# Session & Gameplay System Redesign — Consolidated Implementation Plan

> **Status:** Draft  
> **Supersedes:** Portions of `map-management-and-token-spawning.md`, `grid-alignment-and-dm-ui-separation.md`, and `session-workflow-redesign.md`  
> **Created:** 2026-04-02

---

## 1 Executive Summary

This document consolidates user requirements for the NomenOmen session/gameplay system into a single actionable specification. It identifies gaps between existing plans, current implementation state, and the target UX — then defines a phased implementation path.

**Key User Requirements:**

1. Chat, party sheet, party list, and initiative must be **floating overlays** on top of the map, open/closable — not fixed boxes
2. Changing active map must switch for **all players in real time**
3. DM must be able to **place player tokens** on the map
4. Roll implementation / chat integration is missing or nonfunctional
5. Back arrow changes URL but **screen does not update**
6. Grid settings should support **paint-to-calibrate** — mouse-drag one map box to set grid size automatically
7. Whole system should function in **real time**
8. Player tokens must be **visible on the map**
9. Players need a **distinct overlay HUD** showing name, HP, spells, etc.
10. Clicking a spell should **consume an available slot/charge**

**Additional Requirement from User Feedback:**
- Implement **3D dice rolling** similar to Owlbear Rodeo

---

## 2 Gap Analysis

### 2.1 What Already Exists

| Feature | Implementation Status | Location |
|---------|----------------------|----------|
| Map rendering with PixiJS | ✅ Complete | [`MapCanvas.tsx`](apps/client/src/components/map/MapCanvas.tsx) |
| Token rendering and dragging | ✅ Complete | [`TokenLayer.ts`](apps/client/src/components/map/TokenLayer.ts), [`TokenSprite.ts`](apps/client/src/components/map/TokenSprite.ts) |
| Grid rendering with offset support | ✅ Complete | [`GridLayer.ts`](apps/client/src/components/map/GridLayer.ts), [`DmGridPanel.tsx`](apps/client/src/components/session/DmGridPanel.tsx) |
| Socket.io realtime infrastructure | ✅ Complete | [`useMapSocket.ts`](apps/client/src/hooks/useMapSocket.ts), [`realtime.handlers.ts`](apps/server/src/modules/realtime/realtime.handlers.ts) |
| Token CRUD via socket | ✅ Complete | `token:create`, `token:update`, `token:delete`, `token:move` events |
| Map switching via socket | ✅ Complete | `map:change` event with `handleMapChange` in [`MapPage.tsx`](apps/client/src/pages/MapPage.tsx:295) |
| DM token spawning panel | ✅ Complete | [`DmTokenPanel.tsx`](apps/client/src/components/session/DmTokenPanel.tsx) |
| Chat message socket | ✅ Complete | `chat:message` event |
| Server-side dice rolling | ✅ Complete | [`dice.ts`](apps/server/src/modules/realtime/dice.ts), `dice:roll` socket event |
| Character spell slots schema | ✅ Complete | [`character-spell-slots.ts`](apps/server/src/db/schema/character-spell-slots.ts) |
| Character spells schema | ✅ Complete | [`character-spells.ts`](apps/server/src/db/schema/character-spells.ts) |
| Grid offset DB columns | ✅ Complete | Migration `0005_grid_offset.sql` |

### 2.2 What is Broken or Incomplete

| Issue | Current State | Root Cause | Requirement # |
|-------|--------------|------------|---------------|
| **Fixed sidebar layout** | Chat, party, character sheet are fixed sidebars around the map | Prior plan Stage 5 was not implemented | #1 |
| **Map switch not propagating** | Socket `map:change` is broadcast but players may not see update | URL navigation conflict with React Router state | #2 |
| **Chat/roll not functional** | `emitChatMessage` and `emitDiceRoll` exist but ChatPanel may not connect | Wiring in [`MapPage.tsx:979-984`](apps/client/src/pages/MapPage.tsx:979) exists but may have prop issues | #4 |
| **Back arrow URL mismatch** | Clicking back arrow changes URL via React Router `<Link>` but page state doesnt update | React Router navigation to `/campaigns/:id` does not remount properly | #5 |
| **No paint-to-calibrate grid** | Current `DmGridPanel` uses two-point Owlbear-style handles | User wants single-box mouse drag instead | #6 |
| **No player HUD overlay** | Players see the same `RightPanel` as DM | No dedicated floating player HUD component | #9 |
| **No spell slot consumption** | Spell slots schema exists but no UI to decrement `used` on cast | Missing character mutation and UI trigger | #10 |
| **No 3D dice** | Dice roller is 2D text-based in ChatPanel | Owlbear uses external library or WebGL dice | User feedback |

### 2.3 What is Missing Entirely

| Feature | Notes |
|---------|-------|
| **Floating panel system** | No BottomDock, no floating/dismissible overlays — all panels are fixed |
| **Player HUD component** | Distinct from RightPanel — compact overlay showing HP, spell slots, resources |
| **Paint-to-calibrate grid mode** | Alternative to two-handle alignment |
| **Spell slot consumption API** | `PATCH /characters/:id/spell-slots/:level` endpoint |
| **3D dice rendering** | WebGL or library-based dice physics/animation |
| **Back navigation fix** | Proper unmount/remount or state reset on route change |

---

## 3 Target UX

### 3.1 DM View

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ TopLeftCluster: [←] [👤 Players] [⚙ Settings]                   [Online ●]  │
├──────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  ┌─────────────┐                                               ┌───────────┐│
│  │ Party Panel │                                               │ DmToolbar ││
│  │ - floating  │         FULL-SCREEN MAP CANVAS                │ - select  ││
│  │ - toggle    │         - PixiJS background                   │ - wall    ││
│  │             │         - grid overlay                        │ - fog     ││
│  │ Initiative  │         - player + NPC tokens                 │ - light   ││
│  │ - HP bars   │         - visible to all clients              │ - measure ││
│  └─────────────┘                                               │ - ping    ││
│                                                                │ - grid    ││
│  ┌─────────────────────────────────────────────────────────────┴───────────┐│
│  │ Context Bar: [token selected: Goblin 1] [Size: 1x1 ▼] [👁 Visible] [🗑] ││
│  └─────────────────────────────────────────────────────────────────────────┘│
│                                                                              │
│ ┌──────────────────────── BottomDock ────────────────────────────────────┐  │
│ │ [Tavern Map] │ 🔍 │ 🗺 Maps │ 🎭 Tokens │ 👥 Chars │ 💬 Chat │ 🎲 Dice │ ⊞ ││
│ └────────────────────────────────────────────────────────────────────────┘  │
│                                                                              │
│  ┌─────────────────────────────────────────────────────────────────────────┐│
│  │ ChatFloatingPanel - slides up from dock - dismissible                   ││
│  │ 3D Dice Tray - WebGL animated dice                                      ││
│  └─────────────────────────────────────────────────────────────────────────┘│
└──────────────────────────────────────────────────────────────────────────────┘
```

### 3.2 Player View

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ TopLeftCluster: [←] [👤 Players] [⚙]                            [Online ●]  │
├──────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  ┌─────────────┐         FULL-SCREEN MAP CANVAS               ┌────────────┐│
│  │ Party Panel │         - their token                        │ Player HUD ││
│  │ - floating  │         - other visible tokens               │ - floating ││
│  │ - HP only   │                                              │ - HP bar   ││
│  └─────────────┘                                              │ - Spell    ││
│                                                               │   slots    ││
│                                                               │ - Click to ││
│                                                               │   consume  ││
│                                                               └────────────┘│
│                                                                              │
│ ┌──────────────────────── BottomDock ────────────────────────────────────┐  │
│ │ [Tavern Map] │ 👥 Character │ 💬 Chat │ 🎲 Dice │                       ││
│ └────────────────────────────────────────────────────────────────────────┘  │
│                                                                              │
│  ┌─────────────────────────────────────────────────────────────────────────┐│
│  │ 3D Dice Tray - WebGL animated dice rolling                              ││
│  └─────────────────────────────────────────────────────────────────────────┘│
└──────────────────────────────────────────────────────────────────────────────┘
```

### 3.3 Panel Behaviors

| Panel | Open From | Dismiss By | DM Only |
|-------|-----------|------------|---------|
| PlayersFloatingPanel | TopLeftCluster 👤 icon | Click outside, Escape, toggle | No |
| PartyPanel with Initiative | Dock or TopLeft | Click outside, Escape | No - but DM sees more |
| CharacterSheetPanel | Dock 👥 or token click | Click outside, Escape | No |
| ChatFloatingPanel | Dock 💬 | Click outside, Escape | No |
| DiceFloatingPanel + 3D Tray | Dock 🎲 | Click outside, Escape | No |
| MapSwitcherPanel | Dock 🗺 | Click outside, Escape | Yes |
| TokenAssetPanel | Dock 🎭 | Click outside, Escape | Yes |
| GridSettingsPanel | Dock ⊞ | Click outside, Escape | Yes |
| PlayerHUD | Always visible for players | Not dismissible - can minimize | No - players only |

---

## 4 Technical Design

### 4.1 Floating Panel Architecture

**New Hook:** [`useDockState.ts`](apps/client/src/hooks/useDockState.ts)

```typescript
interface DockState {
  activePanel: DockPanelId | null;
  // Only one dock panel open at a time
  openPanel: (id: DockPanelId) => void;
  closePanel: () => void;
  togglePanel: (id: DockPanelId) => void;
}

type DockPanelId = 
  | 'maps'       // DM only
  | 'tokens'     // DM only
  | 'characters' 
  | 'chat'
  | 'dice'
  | 'grid';      // DM only
```

**Panel Positioning:** CSS `position: absolute` relative to the viewport, with `pointer-events: auto` only on the panel content to allow click-through on the map canvas.

**Dismiss Logic:**
1. Click outside panel → close
2. Escape key → close
3. Click different dock button → close current, open new

### 4.2 Real-time Map Switching Fix

**Current Issue:** The `map:change` socket event updates `activeMapId` state in [`MapPageResolver`](apps/client/src/pages/MapPage.tsx:295), but if the React Router URL doesnt change, some state may persist.

**Fix:**

1. In [`MapPageInner`](apps/client/src/pages/MapPage.tsx:356), when `mapId` prop changes, force a full state reset:
   - Clear `rtTokens` to `null` ✅ Already done at line 406-412
   - Clear `chatMessages` to `[]`
   - Clear `selectedTokenId` to `null`
   - Clear `initiativeList` to `[]`

2. In [`MapPageResolver`](apps/client/src/pages/MapPage.tsx:260), remove the stale closure in `useEffect` for `campaignActiveMapId`:
   - The condition `activeMapId === null` prevents updates after initial load
   - Change to always sync when `campaignActiveMapId` changes from the server

**Proposed Fix:**
```typescript
// Replace lines 283-292 with:
useEffect(() => {
  if (urlMapId) {
    setActiveMapId(urlMapId);
  } else if (campaignActiveMapId !== activeMapId) {
    // Always sync with server value when not using URL-specified map
    setActiveMapId(campaignActiveMapId);
  }
}, [urlMapId, campaignActiveMapId, activeMapId]);
```

### 4.3 Back Arrow Navigation Fix

**Current Issue:** React Router `<Link to="/campaigns/:id">` in [`SessionTopBar.tsx:39-45`](apps/client/src/components/session/SessionTopBar.tsx:39) changes the URL but doesnt trigger a full page transition due to React Router caching.

**Root Cause:** [`routes.tsx`](apps/client/src/app/routes.tsx:61) uses `KeyedCampaignPage` which keys by `id`, but this doesnt affect the transition from `MapPage` to `CampaignPage`.

**Fix Options:**

1. **Option A - useNavigate with replace:**
   Replace `<Link>` with `useNavigate()` and add `{ replace: true }` to force a clean navigation.

2. **Option B - Window location:**
   Use `window.location.href` for a hard navigation — simplest but loses SPA benefits.

3. **Option C - Route structure change:**
   Move MapPage inside AppShell children and use outlet context for state management.

**Recommended:** Option A — preserve SPA behavior while ensuring clean state.

### 4.4 Paint-to-Calibrate Grid Mode

**User Expectation:** Drag a rectangle on the map that corresponds to exactly one grid cell. The system calculates `gridCellPx` from the rectangle dimensions.

**Technical Design:**

```mermaid
flowchart TD
    A[DM clicks Grid tool in dock/toolbar] --> B[Grid settings panel opens]
    B --> C[DM clicks Paint to Calibrate button]
    C --> D[Enter calibration mode - cursor changes to crosshair]
    D --> E[DM mousedown on map at corner of a grid cell]
    E --> F[DM drags to opposite corner - live rectangle preview]
    F --> G[DM mouseup]
    G --> H[Calculate: cellPx = avg of width and height]
    H --> I[Calculate: offsetX = startX mod cellPx]
    I --> J[Calculate: offsetY = startY mod cellPx]
    J --> K[Preview grid with computed values]
    K --> L{Happy?}
    L -->|Yes| M[DM clicks Apply]
    M --> N[PATCH /maps/:mapId with gridCellPx, gridOffsetX, gridOffsetY]
    L -->|No| O[DM clicks Reset and tries again]
```

**New Component:** [`GridCalibrationOverlay.ts`](apps/client/src/components/map/GridCalibrationOverlay.ts)

- PixiJS Graphics container rendered at zIndex 20 during calibration mode
- Handles mouse events: `pointerdown`, `pointermove`, `pointerup`
- Renders a translucent rectangle during drag
- On completion, computes values and calls `onCalibrate({ cellPx, offsetX, offsetY })`

**Algorithm:**
```typescript
function computeGridFromRect(startX: number, startY: number, endX: number, endY: number) {
  const width = Math.abs(endX - startX);
  const height = Math.abs(endY - startY);
  
  // For square grids, average width and height
  const cellPx = Math.round((width + height) / 2);
  
  // Offset = position of top-left corner modulo cell size
  const minX = Math.min(startX, endX);
  const minY = Math.min(startY, endY);
  const offsetX = ((minX % cellPx) + cellPx) % cellPx;
  const offsetY = ((minY % cellPx) + cellPx) % cellPx;
  
  return { cellPx, offsetX, offsetY };
}
```

### 4.5 Player HUD Overlay

**New Component:** [`PlayerHUD.tsx`](apps/client/src/components/session/PlayerHUD.tsx)

A compact, always-visible overlay for players showing:

1. **Character Portrait/Name** — from character data
2. **HP Bar** — current/max with visual bar
3. **Spell Slots by Level** — clickable dots: ● = available, ○ = used
4. **Class Resources** — Ki points, Sorcery points, etc.
5. **Conditions** — icons for active status effects

**Data Flow:**
- Character data comes from `useSelectedCharacter(characterId)` already in MapPage
- Spell slots come from the character depth API response
- Clicking a spell slot emits a mutation to consume it

**Layout:**
```
┌─────────────────────────────┐
│ [Avatar] Gandalf the Grey  │
│ ████████░░ HP 32/40        │
├─────────────────────────────┤
│ Spell Slots:               │
│ 1st: ●●●○  2nd: ●●○        │
│ 3rd: ●○○   4th: ●          │
├─────────────────────────────┤
│ Arcane Recovery: ●●        │
│ [Conditions: Blessed]      │
└─────────────────────────────┘
```

### 4.6 Spell Slot Consumption

**New Endpoint:** `PATCH /api/v1/characters/:characterId/spell-slots/:level`

```typescript
// Request body
{ action: 'use' | 'restore' }

// Response
{ slotLevel: number, total: number, used: number }
```

**Server Logic in [`characters-depth.service.ts`](apps/server/src/modules/characters/characters-depth.service.ts):**

```typescript
async function updateSpellSlot(characterId: string, level: number, action: 'use' | 'restore') {
  const db = getDb();
  
  const [slot] = await db
    .select()
    .from(characterSpellSlots)
    .where(and(
      eq(characterSpellSlots.characterId, characterId),
      eq(characterSpellSlots.slotLevel, level)
    ));
  
  if (!slot) throw new NotFoundError('Spell slot level not found');
  
  let newUsed = slot.used;
  if (action === 'use') {
    if (slot.used >= slot.total) throw new BadRequestError('No slots available');
    newUsed = slot.used + 1;
  } else {
    if (slot.used <= 0) throw new BadRequestError('No slots to restore');
    newUsed = slot.used - 1;
  }
  
  const [updated] = await db
    .update(characterSpellSlots)
    .set({ used: newUsed })
    .where(and(
      eq(characterSpellSlots.characterId, characterId),
      eq(characterSpellSlots.slotLevel, level)
    ))
    .returning();
  
  return updated;
}
```

**Client Hook in [`useCharacters.ts`](apps/client/src/hooks/useCharacters.ts):**

```typescript
export function useConsumeSpellSlot(characterId: string) {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async ({ level, action }: { level: number; action: 'use' | 'restore' }) => {
      const res = await apiFetch(`/characters/${characterId}/spell-slots/${level}`, {
        method: 'PATCH',
        body: { action },
      });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['characters', characterId, 'full'] });
    },
  });
}
```

### 4.7 3D Dice Implementation

**Owlbear Rodeo Approach:**
According to the Owlbear Rodeo docs, they use a WebGL-based 3D dice system. The dice are rendered in a dedicated canvas layer that overlays the map, with physics simulation for realistic rolling.

**Options:**

1. **@3d-dice/dice-box** — MIT licensed, WebGL dice library
2. **dice-roller-3d** — Another open-source option
3. **Custom Three.js implementation** — More control but more work

**Recommended:** Use `@3d-dice/dice-box` as its the most mature and closest to Owlbear's visual style.

**Integration Architecture:**

```mermaid
flowchart LR
    A[User clicks roll in DiceFloatingPanel] --> B[Emit dice:roll to server]
    B --> C[Server evaluates and broadcasts]
    C --> D[Client receives dice:roll result]
    D --> E[Render 3D dice animation with results]
    E --> F[Dice settle - show final values]
    F --> G[Add to chat/roll history]
```

**New Component:** [`DiceTray3D.tsx`](apps/client/src/components/session/DiceTray3D.tsx)

```typescript
import DiceBox from '@3d-dice/dice-box';

interface DiceTray3DProps {
  onRollComplete?: (result: DiceRollResult) => void;
  visible?: boolean;
}

// The dice tray renders in a floating overlay above the map
// When a roll result arrives from the server, it animates the dice
// to land on the server-determined values (deterministic animation)
```

**Server-Authoritative Dice:**
- Client emits `dice:roll` with expression
- Server rolls and broadcasts the result
- Client receives result and plays 3D animation with predetermined outcomes
- This prevents cheating while maintaining visual appeal

### 4.8 Chat Integration Fix

**Current State:** Chat wiring exists but may not be functional.

**Verification Points:**

1. [`MapPage.tsx:979-984`](apps/client/src/pages/MapPage.tsx:979) passes `onSendMessage={handleSendChatMessage}` and `onRoll={handleChatRoll}` to `ChatPanel`
2. [`ChatPanel.tsx:224-227`](apps/client/src/components/session/ChatPanel.tsx:224) calls `onSendMessage(content)` when provided
3. [`useMapSocket.ts:239-250`](apps/client/src/hooks/useMapSocket.ts:239) emits `chat:message` socket event

**Potential Issue:** The chat message type mapping. Server uses `ChatMessageType` enum while client uses different type strings.

**Fix:** Ensure consistent type mapping in [`handleChatMessage`](apps/client/src/pages/MapPage.tsx:484-503):

```typescript
// Server types: 'text' | 'emote' | 'whisper' | 'system' | 'dice_roll'
// Client types: 'ooc' | 'ic' | 'system' | 'roll'

const typeMap: Record<string, SessionChatMessage['type']> = {
  'text': 'ooc',
  'emote': 'ic',
  'whisper': 'ooc',
  'system': 'system',
  'dice_roll': 'roll',
};
```

---

## 5 Realtime/State Synchronization Model

### 5.1 Socket Event Flow

```mermaid
sequenceDiagram
    participant DM as DM Client
    participant Server as Server
    participant P1 as Player 1
    participant P2 as Player 2
    
    Note over DM,P2: Campaign Room Events
    
    DM->>Server: map:change {campaignId, mapId}
    Server->>Server: Persist activeMapId
    Server-->>DM: map:change broadcast
    Server-->>P1: map:change broadcast
    Server-->>P2: map:change broadcast
    
    Note over DM,P2: All clients update activeMapId state
    Note over DM,P2: MapPageInner re-renders with new mapId
    
    DM->>Server: map:join {mapId: newMapId}
    P1->>Server: map:join {mapId: newMapId}
    P2->>Server: map:join {mapId: newMapId}
    
    Server-->>DM: map:state {tokens, fog, walls, ...}
    Server-->>P1: map:state {tokens, fog, walls, ...}
    Server-->>P2: map:state {tokens, fog, walls, ...}
```

### 5.2 State Sources

| State | Source of Truth | Sync Method |
|-------|-----------------|-------------|
| Active Map ID | Server `campaigns.activeMapId` | `map:change` socket event |
| Token positions | Server `map_tokens` | `map:state` + `token:move` |
| Token properties | Server `map_tokens` | `map:state` + `token:update` |
| Chat messages | Server (in-memory, not persisted) | `chat:message` socket event |
| Dice rolls | Server | `dice:roll` socket event |
| Grid settings | Server `maps` | `map:state` + HTTP PATCH |
| Spell slots | Server `character_spell_slots` | HTTP PATCH + React Query invalidation |
| Character data | Server | HTTP GET + React Query caching |

### 5.3 Reconnection Handling

When a client reconnects:

1. Socket.io automatically reconnects
2. `useMapSocket` `on('connect')` handler fires
3. Client emits `campaign:join` and `map:join`
4. Server responds with `map:state` containing full current state
5. Client replaces `rtTokens` entirely — this is the hydration path

---

## 6 Phased Implementation Plan

### Phase 1: Critical Fixes

**Goal:** Fix broken core functionality before adding new features.

- [ ] Fix map switching for all players — update `MapPageResolver` sync logic
- [ ] Fix back arrow navigation — replace `<Link>` with `useNavigate()` + state reset
- [ ] Verify chat/roll integration — test end-to-end message flow
- [ ] Fix any type mismatches in chat message handling

**Acceptance Criteria:**
- DM changes map → all connected players see the new map within 1 second
- Clicking back arrow → CampaignPage loads fresh without stale state
- Sending a chat message → appears on all clients
- Rolling dice → result appears on all clients

### Phase 2: Floating Panel System

**Goal:** Transform from fixed sidebar layout to floating overlays.

- [ ] Create `useDockState` hook for exclusive panel management
- [ ] Create `BottomDock.tsx` component with icon buttons
- [ ] Create `TopLeftCluster.tsx` replacing `SessionTopBar`
- [ ] Create wrapper floating panel components:
  - [ ] `PlayersFloatingPanel.tsx`
  - [ ] `ChatFloatingPanel.tsx`
  - [ ] `DiceFloatingPanel.tsx`
  - [ ] `CharacterSheetPanel.tsx`
  - [ ] `MapSwitcherPanel.tsx` (DM)
  - [ ] `TokenAssetPanel.tsx` (DM)
  - [ ] `GridSettingsPanel.tsx` (DM)
- [ ] Rewrite `MapPage.tsx` layout to full-viewport canvas + floating panels
- [ ] Implement panel dismiss behavior (click-outside, Escape)

**Acceptance Criteria:**
- Map canvas fills entire viewport
- All panels float over the canvas
- Only one dock panel open at a time
- Click outside dismisses panel
- Escape key dismisses panel

### Phase 3: Paint-to-Calibrate Grid

**Goal:** Add alternative grid calibration method.

- [ ] Create `GridCalibrationOverlay.ts` PixiJS component
- [ ] Add calibration mode state to `DmGridPanel.tsx`
- [ ] Implement rectangle drag interaction
- [ ] Compute cellPx and offset from rectangle
- [ ] Preview grid with computed values
- [ ] Apply button persists to server

**Acceptance Criteria:**
- DM enters calibration mode from grid panel
- DM drags a rectangle on the map
- Grid preview updates to match the drawn cell
- Apply saves to server and updates all clients

### Phase 4: Player HUD Overlay

**Goal:** Give players a dedicated character status display.

- [ ] Create `PlayerHUD.tsx` component
- [ ] Display character name, portrait, HP bar
- [ ] Display spell slots by level with visual dots
- [ ] Display class resources (ki, sorcery points, etc.)
- [ ] Display active conditions
- [ ] Make spell slot dots clickable

**Acceptance Criteria:**
- Player HUD visible for players only
- HP bar shows current/max
- Spell slots show available vs used
- HUD updates when character data changes

### Phase 5: Spell Slot Consumption

**Goal:** Allow players to consume spell slots from the HUD.

- [ ] Add `PATCH /characters/:id/spell-slots/:level` endpoint
- [ ] Add `useConsumeSpellSlot` mutation hook
- [ ] Wire PlayerHUD spell dots to call mutation
- [ ] Optimistic update for immediate feedback
- [ ] Server validation (cant use more than total)

**Acceptance Criteria:**
- Clicking available slot dot → slot becomes used
- Slot shows as used immediately (optimistic)
- Server validates and persists
- React Query invalidates character data

### Phase 6: 3D Dice

**Goal:** Add visually appealing 3D dice rolling.

- [ ] Install `@3d-dice/dice-box` package
- [ ] Create `DiceTray3D.tsx` component
- [ ] Integrate with existing dice roll socket events
- [ ] Play animation when roll result received
- [ ] Display final values clearly
- [ ] Fall back to 2D display if WebGL unavailable

**Acceptance Criteria:**
- 3D dice render in floating overlay
- Dice animate to server-determined values
- Roll result visible to all players
- Graceful degradation on unsupported devices

### Phase 7: Polish & Testing

**Goal:** Edge cases, performance, and user experience refinements.

- [ ] Test with multiple concurrent players
- [ ] Test reconnection scenarios
- [ ] Test on mobile/tablet (responsive layout)
- [ ] Performance profiling (PixiJS rendering)
- [ ] Accessibility review (keyboard navigation)
- [ ] Error handling and user feedback

---

## 7 Risk Areas

| Risk | Mitigation |
|------|------------|
| **WebGL compatibility** | Feature-detect WebGL for 3D dice; fall back to 2D |
| **Performance with many tokens** | Use PixiJS culling, limit visible tokens, virtualization |
| **State sync race conditions** | Server-authoritative model, idempotent handlers |
| **Mobile touch interactions** | Test touch events, larger hit targets for floating panels |
| **Bundle size increase** | Lazy-load 3D dice library, code-split floating panels |

---

## 8 Acceptance Criteria Summary

### Must Have (Phase 1-2)
- [ ] Map switching works in real-time for all players
- [ ] Back navigation works correctly
- [ ] Chat and dice rolls function properly
- [ ] Panels float over the map canvas

### Should Have (Phase 3-5)
- [ ] Paint-to-calibrate grid works
- [ ] Player HUD shows character status
- [ ] Spell slots are consumable

### Nice to Have (Phase 6)
- [ ] 3D dice animation

---

## 9 File Changes Summary

### New Files

| File | Purpose |
|------|---------|
| `apps/client/src/hooks/useDockState.ts` | Dock panel state management |
| `apps/client/src/components/session/BottomDock.tsx` | Bottom dock bar |
| `apps/client/src/components/session/TopLeftCluster.tsx` | Top-left icon group |
| `apps/client/src/components/session/PlayersFloatingPanel.tsx` | Party/initiative overlay |
| `apps/client/src/components/session/ChatFloatingPanel.tsx` | Chat overlay |
| `apps/client/src/components/session/DiceFloatingPanel.tsx` | Dice roller overlay |
| `apps/client/src/components/session/CharacterSheetPanel.tsx` | Character sheet overlay |
| `apps/client/src/components/session/MapSwitcherPanel.tsx` | DM map selection overlay |
| `apps/client/src/components/session/TokenAssetPanel.tsx` | DM token spawning overlay |
| `apps/client/src/components/session/GridSettingsPanel.tsx` | DM grid alignment overlay |
| `apps/client/src/components/session/PlayerHUD.tsx` | Player status overlay |
| `apps/client/src/components/session/DiceTray3D.tsx` | 3D dice rendering |
| `apps/client/src/components/map/GridCalibrationOverlay.ts` | Paint-to-calibrate PixiJS overlay |

### Modified Files

| File | Changes |
|------|---------|
| [`apps/client/src/pages/MapPage.tsx`](apps/client/src/pages/MapPage.tsx) | Full layout rewrite for floating panels |
| [`apps/client/src/components/session/SessionTopBar.tsx`](apps/client/src/components/session/SessionTopBar.tsx) | Replace with TopLeftCluster |
| [`apps/client/src/components/session/DmGridPanel.tsx`](apps/client/src/components/session/DmGridPanel.tsx) | Add paint-to-calibrate mode |
| [`apps/client/src/hooks/useCharacters.ts`](apps/client/src/hooks/useCharacters.ts) | Add `useConsumeSpellSlot` hook |
| [`apps/server/src/modules/characters/characters-depth.routes.ts`](apps/server/src/modules/characters/characters-depth.routes.ts) | Add spell slot PATCH endpoint |
| [`apps/server/src/modules/characters/characters-depth.service.ts`](apps/server/src/modules/characters/characters-depth.service.ts) | Add spell slot update logic |
| `package.json` (client) | Add `@3d-dice/dice-box` dependency |

---

## 10 Recommended First Implementation Phase

**Start with Phase 1: Critical Fixes**

This phase requires the least new code while fixing the most impactful bugs. The map switching and back navigation fixes are essential for basic functionality, and the chat/roll verification ensures the realtime system works before building more features on top of it.

Estimated scope: 4 files modified, 0 new files, ~100 lines of code changes.

Once Phase 1 is verified working, proceed to Phase 2 (Floating Panel System) which is the largest architectural change but sets the foundation for all remaining phases.
