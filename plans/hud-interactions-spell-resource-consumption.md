# HUD Interactive Actions: Spell-Slot & Resource Consumption

**Author:** Architect Mode  
**Status:** Draft  
**Created:** 2026-04-03  
**Scope:** Interactive gameplay actions from the compact HUD overlay, focusing on spell-slot consumption and class resource tracking.

---

## Executive Summary

The [`GameplayHud.tsx`](../apps/client/src/components/session/GameplayHud.tsx:1) component currently renders spell-slot pips and resource trackers as **read-only** displays. This plan extends the HUD to support **clickable consumption actions** — allowing players to expend spell slots and class resources directly from the HUD during gameplay without navigating away from the map view.

### Key Decisions

| Aspect | Decision | Rationale |
|--------|----------|-----------|
| **Update Strategy** | Optimistic + Server Authoritative | Instant feedback; server corrects errors |
| **Broadcast Scope** | Campaign-room socket event | DM and party see resource changes in real-time |
| **API Pattern** | Reuse existing REST endpoints | No new routes; hooks already exist |
| **Data Freshness** | TanStack Query invalidation + socket sync | Combines HTTP mutations with realtime updates |

---

## Current State Analysis

### Data Flow

```
┌──────────────────────────────────────────────────────────────────────────────┐
│  MapPage.tsx                                                                  │
│  ┌─────────────────────┐                                                      │
│  │ useFullCharacter(id)│─────▶ GET /characters/:id/full                      │
│  └─────────────────────┘                                                      │
│           │                                                                   │
│           ▼                                                                   │
│  ┌─────────────────────────────────────────────────────────────────────────┐ │
│  │ GameplayHud (props)                                                      │ │
│  │  • character         ─ core stats                                        │ │
│  │  • spellSlots[]      ─ { slotLevel, total, used }                       │ │
│  │  • resources[]       ─ { id, name, current, max, recharge }             │ │
│  │  • spells[]          ─ prepared/known list                               │ │
│  │  • srdSpellMap       ─ lookup for spell metadata                        │ │
│  └─────────────────────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────────────┘
```

### Existing API Endpoints

| Endpoint | Method | Purpose | Hook |
|----------|--------|---------|------|
| [`/characters/:id/cast-spell/:spellId`](../apps/server/src/modules/characters/characters-depth.routes.ts:126) | POST | Consume slot when casting | [`useCastSpell`](../apps/client/src/hooks/useCharacters.ts:140) |
| [`/characters/:id/spell-slots`](../apps/server/src/modules/characters/characters-depth.routes.ts:154) | PATCH | Direct slot manipulation | [`useUpdateSpellSlot`](../apps/client/src/hooks/useCharacters.ts:153) |
| [`/characters/:id/resources/:resourceId`](../apps/server/src/modules/characters/characters-depth.service.ts:660) | PATCH | Update resource current | [`useUpdateResource`](../apps/client/src/hooks/useCharacters.ts:212) |
| [`/characters/:id/short-rest`](../apps/client/src/services/character.service.ts:441) | POST | Recover short-rest resources | [`useShortRest`](../apps/client/src/hooks/useCharacters.ts:353) |
| [`/characters/:id/long-rest`](../apps/client/src/services/character.service.ts:451) | POST | Full recovery | [`useLongRest`](../apps/client/src/hooks/useCharacters.ts:365) |

### Current Gaps

1. **No click handlers** — HUD sub-components are purely presentational
2. **No optimistic updates** — mutations wait for server round-trip before UI updates
3. **No realtime broadcast** — other session participants don't see resource changes
4. **No socket events** — [`WS_EVENTS`](../packages/shared/src/types/realtime.ts:63) lacks character-mutation events
5. **No error feedback** — failed mutations silently invalidate query without user notification

---

## Proposed Architecture

### Interaction Model

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         HUD Click Interaction Flow                          │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  User clicks spell-slot pip or resource pip                                 │
│         │                                                                   │
│         ▼                                                                   │
│  ┌──────────────────────┐                                                   │
│  │ Optimistic Update    │ ◀── immediate visual feedback                    │
│  │ via setQueryData     │                                                   │
│  └──────────────────────┘                                                   │
│         │                                                                   │
│         ▼                                                                   │
│  ┌──────────────────────┐     ┌──────────────────────────────────────────┐ │
│  │ HTTP Mutation        │────▶│ Server                                    │ │
│  │ PATCH /spell-slots   │     │  1. Validate ownership                   │ │
│  │ or PATCH /resources  │     │  2. Update DB                            │ │
│  └──────────────────────┘     │  3. Broadcast character:update via socket│ │
│                               └──────────────────────────────────────────┘ │
│         │                                                                   │
│         ▼                                                                   │
│  ┌──────────────────────┐     ┌──────────────────────────────────────────┐ │
│  │ On Success           │     │ Socket Broadcast                          │ │
│  │ invalidateQueries    │     │ character:update { characterId, changes } │ │
│  └──────────────────────┘     └──────────────────────────────────────────┘ │
│                                          │                                  │
│                                          ▼                                  │
│                               ┌──────────────────────────────────────────┐ │
│                               │ Other Clients                             │ │
│                               │ receive socket event                     │ │
│                               │ → invalidateQueries for that characterId │ │
│                               └──────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Socket Event Design

Add a new `character:update` event for realtime sync:

```typescript
// packages/shared/src/types/realtime.ts

export const WS_EVENTS = {
  // ... existing events
  
  /** Broadcast when a character's consumable state changes */
  CHARACTER_UPDATE: 'character:update',
} as const;

export interface CharacterUpdatePayload {
  campaignId: string;
  characterId: string;
  /** Partial character state that changed */
  changes: {
    spellSlots?: CharacterSpellSlot[];
    resources?: CharacterResource[];
    hitPointsCurrent?: number;
    hitPointsTemp?: number;
  };
  /** Actor who triggered the change - for conflict detection */
  actorUserId: string;
}
```

### Component Hierarchy

```
GameplayHud
├── SpellSlotsDisplay (becomes interactive)
│   └── SpellSlotPip (new) — clickable pip component
├── ResourceTracker (becomes interactive)
│   └── ResourcePip (new) — clickable pip component
├── PreparedSpellsList (future: add cast button)
│   └── SpellRow (new) — with optional cast action
└── (existing read-only components unchanged)
```

---

## Implementation Plan

### Phase 1: Client-Side Clickable Pips (No Server Changes)

**Goal:** Enable click-to-consume with optimistic updates using existing REST APIs.

#### 1.1 Create Interactive Pip Components

```typescript
// New file: apps/client/src/components/session/hud/SpellSlotPip.tsx

interface SpellSlotPipProps {
  slotLevel: number;
  index: number;
  filled: boolean;
  disabled?: boolean;
  onConsume: () => void;
  onRestore: () => void;
}

// Pip renders as filled/empty circle
// Left-click: consume (if filled)
// Right-click or Shift+click: restore (if empty, for corrections)
```

#### 1.2 Add Mutation Handlers to GameplayHud

```typescript
// GameplayHud.tsx additions

interface GameplayHudProps {
  // ... existing props
  
  /** Callback when spell slot is consumed/restored */
  onSpellSlotChange?: (slotLevel: number, newUsed: number) => void;
  
  /** Callback when resource is consumed/restored */
  onResourceChange?: (resourceId: string, newCurrent: number) => void;
}
```

#### 1.3 Wire Up in MapPage

```typescript
// MapPage.tsx

const updateSpellSlotMutation = useUpdateSpellSlot(activeCharacterId ?? '');
const updateResourceMutation = useUpdateResource(activeCharacterId ?? '');

const handleSpellSlotChange = useCallback((slotLevel: number, newUsed: number) => {
  if (!activeCharacterId) return;
  
  // Optimistic update
  queryClient.setQueryData(
    ['characters', activeCharacterId, 'full'],
    (old: CharacterFullDetailResponse | undefined) => {
      if (!old) return old;
      return {
        ...old,
        spellSlots: old.spellSlots.map(s => 
          s.slotLevel === slotLevel ? { ...s, used: newUsed } : s
        ),
      };
    }
  );
  
  // Server mutation
  updateSpellSlotMutation.mutate(
    { slotLevel, used: newUsed },
    {
      onError: () => {
        // Revert on error
        queryClient.invalidateQueries(['characters', activeCharacterId, 'full']);
        toast.error('Failed to update spell slot');
      },
    }
  );
}, [activeCharacterId, updateSpellSlotMutation, queryClient]);
```

#### 1.4 Deliverables

- [ ] `SpellSlotPip` component with click handlers
- [ ] `ResourcePip` component with click handlers  
- [ ] Updated `SpellSlotsDisplay` using interactive pips
- [ ] Updated `ResourceTracker` using interactive pips
- [ ] `GameplayHud` props extended with callbacks
- [ ] `MapPage` wiring with optimistic updates
- [ ] Toast feedback for errors

---

### Phase 2: Server-Side Socket Broadcast

**Goal:** Notify other campaign participants when character state changes.

#### 2.1 Add Socket Event Type

```typescript
// packages/shared/src/types/realtime.ts

// Add to WS_EVENTS
CHARACTER_UPDATE: 'character:update',

// Add interface
export interface CharacterUpdatePayload {
  campaignId: string;
  characterId: string;
  changes: Partial<CharacterFullDetailResponse>;
  actorUserId: string;
  timestamp: string;
}

// Add to ServerToClientEvents
[WS_EVENTS.CHARACTER_UPDATE]: (payload: CharacterUpdatePayload) => void;
```

#### 2.2 Broadcast from Server Routes

```typescript
// apps/server/src/modules/characters/characters-depth.routes.ts

// In updateSpellSlot handler, after DB update:
const { io } = await import('../realtime/realtime.server.js');
const campaignId = await getCampaignIdForCharacter(characterId);
if (campaignId) {
  io.to(`campaign:${campaignId}`).emit(WS_EVENTS.CHARACTER_UPDATE, {
    campaignId,
    characterId,
    changes: { spellSlots: [result] },
    actorUserId: userId,
    timestamp: new Date().toISOString(),
  });
}
```

#### 2.3 Client Socket Handler

```typescript
// apps/client/src/hooks/useSessionSocket.ts

// In socket event handlers:
socket.on(WS_EVENTS.CHARACTER_UPDATE, (payload: CharacterUpdatePayload) => {
  // Skip if we originated this change - optimistic update already applied
  if (payload.actorUserId === userId) return;
  
  // Invalidate query for this character to fetch fresh data
  queryClient.invalidateQueries(['characters', payload.characterId, 'full']);
});
```

#### 2.4 Deliverables

- [ ] `CHARACTER_UPDATE` event constant and payload type
- [ ] Server broadcast logic in spell-slot/resource routes
- [ ] Client socket handler in `useSessionSocket`
- [ ] Query invalidation on socket event

---

### Phase 3: Cast Spell from Prepared List

**Goal:** Allow clicking a prepared spell to cast it (consuming appropriate slot).

#### 3.1 Spell Casting UI

```typescript
// Add cast button to PreparedSpellsList

interface PreparedSpellRowProps {
  spell: CharacterSpell;
  srdSpell: SrdSpell | undefined;
  availableSlots: CharacterSpellSlot[];
  onCast: (spellId: string, slotLevel: number) => void;
}

// For leveled spells, show slot-level picker if multiple options
// For cantrips, just trigger with slotLevel=0
```

#### 3.2 Slot Selection Modal

When casting a leveled spell that could use multiple slot levels:

```typescript
interface SlotSelectionModalProps {
  spell: SrdSpell;
  availableSlots: CharacterSpellSlot[];
  onSelect: (slotLevel: number) => void;
  onCancel: () => void;
}
```

#### 3.3 Deliverables

- [ ] `SpellRow` component with cast action
- [ ] `SlotSelectionModal` for upcasting
- [ ] `useCastSpell` hook integration
- [ ] Cantrip instant-cast (no slot consumption)
- [ ] Higher-level slot selection UX

---

### Phase 4: Rest Actions from HUD

**Goal:** Quick access to short/long rest from the HUD.

#### 4.1 Rest Button Group

Add a collapsible rest section to the HUD:

```typescript
function RestActions({ characterId, onRest }: { characterId: string; onRest: () => void }) {
  const shortRest = useShortRest(characterId);
  const longRest = useLongRest(characterId);
  
  return (
    <div className="flex gap-2">
      <button 
        onClick={() => shortRest.mutate(undefined, { onSuccess: onRest })}
        disabled={shortRest.isPending}
      >
        Short Rest
      </button>
      <button 
        onClick={() => longRest.mutate(undefined, { onSuccess: onRest })}
        disabled={longRest.isPending}
      >
        Long Rest
      </button>
    </div>
  );
}
```

#### 4.2 Confirmation Dialog

Rest actions are significant — require confirmation:

```typescript
interface RestConfirmDialogProps {
  type: 'short' | 'long';
  character: Character;
  onConfirm: () => void;
  onCancel: () => void;
}

// Show what will be recovered:
// - Short rest: short_rest resources, hit dice spending option
// - Long rest: all HP, all slots, all resources (per recharge type)
```

#### 4.3 Deliverables

- [ ] `RestActions` component
- [ ] `RestConfirmDialog` with recovery preview
- [ ] Hit dice spending UI for short rest
- [ ] Socket broadcast for rest completion

---

### Phase 5: DM Override Capabilities

**Goal:** Allow DM to adjust any character's resources from the HUD.

#### 5.1 DM Permission Check

When `isDm=true`, enable editing of viewed character:

```typescript
// GameplayHud receives isDm prop already
// When isDm && activeCharacterId !== myCharacterId:
//   Show edit controls for spell slots and resources
```

#### 5.2 Direct Value Input

DM can set exact values, not just increment/decrement:

```typescript
interface DmResourceEditorProps {
  resource: CharacterResource;
  onChange: (newCurrent: number) => void;
}

// Renders as editable number input
// Validates against max
```

#### 5.3 Deliverables

- [ ] DM edit mode toggle/indicator
- [ ] Direct value input components
- [ ] Batch update support (multiple changes at once)
- [ ] Audit logging consideration

---

## Data Model Considerations

### Optimistic Update Shape

```typescript
type OptimisticSpellSlotUpdate = {
  slotLevel: number;
  previousUsed: number;
  newUsed: number;
  timestamp: number;
};

type OptimisticResourceUpdate = {
  resourceId: string;
  previousCurrent: number;
  newCurrent: number;
  timestamp: number;
};
```

### Conflict Resolution

When the server rejects an update (e.g., no slots remaining):

1. **Revert UI** — restore previous value via `invalidateQueries`
2. **Show error** — toast notification explaining failure
3. **Log conflict** — for debugging race conditions

### Stale Data Detection

If optimistic update is based on stale data:

```typescript
// Server response includes expected previous value
interface SpellSlotUpdateResult {
  slotLevel: number;
  used: number;
  previousUsed: number; // What server thought the value was
}

// If client's previousUsed !== server's previousUsed, show warning
```

---

## UI/UX Specifications

### Spell Slot Pips

| State | Appearance | Interaction |
|-------|------------|-------------|
| Available (filled) | Solid primary color | Left-click to consume |
| Used (empty) | Hollow/border only | Shift+click to restore |
| Pending | Pulsing animation | Disabled |
| Error | Red border flash | Auto-revert |

### Resource Pips  

| State | Appearance | Interaction |
|-------|------------|-------------|
| Available | Solid amber | Left-click to consume |
| Depleted | Hollow | Shift+click to restore |
| Recharges on short rest | Blue indicator dot | Tooltip shows recharge |
| Recharges on long rest | Purple indicator dot | Tooltip shows recharge |

### Accessibility

- Keyboard navigation: Tab to pip, Enter/Space to toggle
- Screen reader: "Level 3 spell slot, 2 of 4 remaining, press Enter to consume"
- Focus ring visible on interactive elements
- Minimum touch target: 24x24px

---

## Testing Strategy

### Unit Tests

```typescript
// SpellSlotPip.test.tsx
describe('SpellSlotPip', () => {
  it('calls onConsume when filled pip is clicked', () => {});
  it('calls onRestore when empty pip is shift-clicked', () => {});
  it('shows pending state during mutation', () => {});
  it('is accessible via keyboard', () => {});
});
```

### Integration Tests

```typescript
// GameplayHud.integration.test.tsx
describe('GameplayHud spell slot interactions', () => {
  it('updates UI optimistically on click', () => {});
  it('reverts on server error', () => {});
  it('receives socket updates from other clients', () => {});
});
```

### E2E Tests

```typescript
// hud-interactions.spec.ts
describe('HUD spell slot consumption', () => {
  it('player consumes slot and DM sees update', () => {});
  it('DM adjusts player resource', () => {});
  it('short rest recovers appropriate resources', () => {});
});
```

---

## Rollout Plan

### Phase 1 Rollout (Client-Side Only)

1. Feature flag: `ENABLE_HUD_INTERACTIONS=false` by default
2. Internal testing for 1 week
3. Enable for beta users
4. Monitor error rates and user feedback
5. GA release

### Phase 2 Rollout (Socket Broadcast)

1. Deploy server changes (backward compatible)
2. Deploy client with socket handler
3. Monitor socket event volume
4. Adjust broadcast throttling if needed

---

## Open Questions

1. **Should consumed slots auto-trigger dice roll for the spell's effects?**
   - Recommendation: Not in Phase 1; add as optional future enhancement

2. **How to handle Warlock pact slots vs regular slots?**
   - Current: Warlock slots recover on short rest via existing logic
   - HUD should visually distinguish pact slots (different color/indicator)

3. **Should resource consumption post to chat log?**
   - Recommendation: Optional setting; default off to reduce noise

4. **Multi-class spell slot complexity?**
   - Current server logic already handles multi-class slot calculation
   - HUD displays unified pool; no per-class breakdown needed

---

## Recommended First Implementation Slice

**Start with Phase 1.1–1.4: Client-side clickable spell-slot pips.**

This delivers immediate value with:
- No server changes required
- Leverages existing `useUpdateSpellSlot` hook
- Optimistic updates provide instant feedback
- Foundation for all subsequent phases

**Estimated scope:** 3-4 focused implementation PRs:
1. `SpellSlotPip` and `ResourcePip` components
2. Updated `SpellSlotsDisplay` and `ResourceTracker`
3. `MapPage` mutation wiring with optimistic updates
4. Error handling and toast feedback
