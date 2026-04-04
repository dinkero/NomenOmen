# HUD Inventory & Currency Expansion + Legacy Sheet Removal — Implementation Plan

## Context & Current State

### Existing HUD Architecture

The compact gameplay HUD ([`GameplayHud.tsx`](apps/client/src/components/session/GameplayHud.tsx:983)) is a top-right overlay with two states:

| State | Trigger | Shows |
|-------|---------|-------|
| **Micro-bar** | Default / collapse click | Portrait + HP + AC inline |
| **Expanded** | Click micro-bar | Identity, vitals, ability mods, equipped items, attacks, spell slots, resources, prepared spells, rest actions |

The HUD receives its data from [`MapPage.tsx`](apps/client/src/pages/MapPage.tsx:1247) which calls [`useFullCharacter()`](apps/client/src/hooks/useCharacters.ts:84) returning a [`CharacterFullDetailResponse`](packages/shared/src/types/character-depth.ts:234) that includes **both** `items: CharacterItem[]` and `currencies: CharacterCurrencies`.

### Legacy Session-Side Character Sheet (RightPanel)

[`RightPanel.tsx`](apps/client/src/components/session/RightPanel.tsx) is a floating, draggable overlay toggled via the `📜 Sheet` button in [`SessionDock.tsx`](apps/client/src/components/session/SessionDock.tsx:38). It provides three tabs:

| Tab | Status | Content |
|-----|--------|---------|
| **Sheet** | Functional | Identity, key stats grid — HP, AC, Speed, Init, Prof, Temp HP — HP bar, ability scores, notes |
| **Inventory** | **Stub** | Placeholder text — "coming in a later milestone" |
| **Spells** | **Stub** | Placeholder text — "coming in a later milestone" |

**Critical observation:** The RightPanel uses only the basic [`CharacterDetailResponse`](packages/shared/src/types/character-depth.ts) — `character`, `abilityScores`, `classes` — and does **not** access the full depth data. The GameplayHud already receives and renders a strict superset of everything the RightPanel shows.

### Overlap Analysis: HUD vs RightPanel

| Feature | RightPanel Sheet Tab | GameplayHud Expanded | HUD is superset? |
|---------|---------------------|---------------------|-------------------|
| Portrait / Name / Race / Class | ✅ | ✅ Identity strip | ✅ |
| HP current/max + bar | ✅ HP bar + stat box | ✅ Vitals bar | ✅ |
| Temp HP | ✅ Stat box | ✅ Vitals bar | ✅ |
| AC | ✅ Stat box | ✅ Shield badge | ✅ |
| Speed | ✅ Stat box | ✅ Speed badge | ✅ |
| Initiative bonus | ✅ Stat box | ❌ Not shown | Gap — minor |
| Proficiency bonus | ✅ Stat box | ❌ Not shown | Gap — minor |
| Ability scores — full values | ✅ Full score + mod | ✅ Modifier badges only | Partial — HUD shows mods, not raw scores |
| Character notes | ✅ | ❌ | Gap — minor |
| Attacks | ❌ | ✅ Quick-list | N/A |
| Spell slots | ❌ | ✅ Interactive pips | N/A |
| Prepared spells + cast | ❌ | ✅ Cast buttons | N/A |
| Equipped items | ❌ | ✅ Equipped list | N/A |
| Resources | ❌ | ✅ Interactive pips | N/A |
| Rest actions | ❌ | ✅ Short/Long rest | N/A |
| Inventory — all items | **Stub** | ❌ — equipped only | Both missing |
| Spells — full list | **Stub** | ✅ prepared spells | Partial |
| Currencies | ❌ | ❌ | Both missing |

### Conclusion

The RightPanel is **functionally redundant**. The only data it shows that the HUD does not are: initiative bonus, proficiency bonus, raw ability score values, and character notes — all minor additions. Its two remaining tab stubs — Inventory and Spells — are exactly what this plan delivers inside the HUD. There is no reason to maintain both systems.

### Key Gap: Currencies Not Wired

`currencies` is present in the [`CharacterFullDetailResponse`](packages/shared/src/types/character-depth.ts:242) but is **not** passed as a prop to `GameplayHud` and is never rendered in the HUD. The HUD only shows equipped items via the read-only [`EquippedItemsList`](apps/client/src/components/session/GameplayHud.tsx:781) sub-component.

### Data Shapes

**[`CharacterItem`](packages/shared/src/types/character-depth.ts:107)**
```
id, characterId, itemId?, customName?, quantity, equipped, attuned, notes?
```

**[`CharacterCurrencies`](packages/shared/src/types/character-depth.ts:76)**
```
characterId, copper, silver, electrum, gold, platinum
```

**[`AddItemInput`](packages/shared/src/types/character-depth.ts:306)** — `itemId?, customName?, quantity?, equipped?, attuned?, notes?`
**[`UpdateItemInput`](packages/shared/src/types/character-depth.ts:315)** — `customName?, quantity?, equipped?, attuned?, notes?`
**[`UpdateCurrenciesInput`](packages/shared/src/types/character-depth.ts:86)** — `Partial<Record<CurrencyType, number>>`

### Existing Mutation Infrastructure — Fully Built

| Concern | Service | Hook | Server Route |
|---------|---------|------|--------------|
| Add item | [`addItem()`](apps/client/src/services/character.service.ts:383) | [`useAddItem()`](apps/client/src/hooks/useCharacters.ts:294) | `POST /:id/items` |
| Update item | [`updateItem()`](apps/client/src/services/character.service.ts:393) | [`useUpdateItem()`](apps/client/src/hooks/useCharacters.ts:305) | `PATCH /:id/items/:itemId` |
| Delete item | [`deleteItem()`](apps/client/src/services/character.service.ts:404) | [`useDeleteItem()`](apps/client/src/hooks/useCharacters.ts:316) | `DELETE /:id/items/:itemId` |
| Update currencies | [`updateCurrencies()`](apps/client/src/services/character.service.ts:330) | [`useUpdateCurrencies()`](apps/client/src/hooks/useCharacters.ts:241) | `PATCH /:id/currencies` |
| SRD item lookup | [`listItems()`](apps/client/src/services/srd.service.ts:59) | [`useSrdItems()`](apps/client/src/hooks/useSrd.ts:28) | `GET /srd/items` |

**No new server endpoints or DB migrations are needed.** The entire item/currency CRUD stack is already implemented end-to-end.

---

## 1. HUD Interaction & Expansion Behavior

### 1.1 New HUD State: Inventory Panel

Add a third view mode to the HUD alongside micro-bar and expanded:

```
micro-bar  ←→  expanded (current)  ←→  inventory-panel (new)
```

The inventory panel is triggered by an **Inventory button** rendered inside the expanded HUD, between the equipment section and combat section. Clicking it replaces the HUD body content with the full inventory view. A back/close button returns to the standard expanded view.

```mermaid
stateDiagram-v2
    [*] --> MicroBar
    MicroBar --> Expanded: click micro-bar
    Expanded --> MicroBar: click collapse
    Expanded --> InventoryPanel: click Inventory button
    InventoryPanel --> Expanded: click Back
    InventoryPanel --> MicroBar: click collapse
```

### 1.2 Inventory Panel Layout

The inventory panel reuses the same 320px-wide container and max-height scroll area. Contents:

1. **Currency row** — inline display of all 5 denominations with edit-in-place capability
2. **Full item list** — all items, not just equipped; scrollable; shows equipped/attuned badges
3. **Add Item form** — collapsible inline form: SRD item search autocomplete OR custom name + quantity
4. **Per-item actions** — equip/unequip toggle, quantity edit, delete button

### 1.3 DM vs Player Behavior

Follows the existing pattern established by spell slots/resources:
- **Player** (`isOwnCharacter`): full read/write — can add/remove items, edit currencies
- **DM inspecting**: read-only view — sees inventory and currencies but no mutation controls
- Future phase: DM override for granting items/gold

---

## 2. Legacy Sheet Removal — What Gets Deleted

### 2.1 Components to Remove

| File | Reason |
|------|--------|
| [`RightPanel.tsx`](apps/client/src/components/session/RightPanel.tsx) | Entirely redundant — all content absorbed by HUD |
| [`FloatingPanel.tsx`](apps/client/src/components/session/FloatingPanel.tsx) | **Keep** — used by DM panels — `DmTokenPanel`, `DmGridPanel`, Map switcher |

### 2.2 Code Removal in MapPage

The following sections of [`MapPage.tsx`](apps/client/src/pages/MapPage.tsx) reference the legacy sheet flow and must be modified or removed:

| Location | What | Action |
|----------|------|--------|
| [Import block](apps/client/src/pages/MapPage.tsx:79) | `RightPanel` import | Remove |
| [openPanels state](apps/client/src/pages/MapPage.tsx:697) | `'sheet'` in `OverlayPanelId` | Remove `'sheet'` from default set and handling |
| [Token click handler](apps/client/src/pages/MapPage.tsx:790) | `next.add('sheet')` — auto-opens sheet panel on DM token click | Remove — HUD already auto-shows when `activeCharacterId` is set |
| [Player token click](apps/client/src/pages/MapPage.tsx:805) | `next.add('sheet')` — auto-opens sheet panel on player clicking other character token | Remove — same reason |
| [RightPanel render block](apps/client/src/pages/MapPage.tsx:1151) | `openPanels.has('sheet') && <RightPanel ...>` | Delete entire block |

### 2.3 SessionDock Cleanup

In [`SessionDock.tsx`](apps/client/src/components/session/SessionDock.tsx:38), remove the `📜 Sheet` dock button:

```diff
const DOCK_BUTTONS: DockButton[] = [
  { id: 'party',    icon: '👥', label: 'Party',      dmOnly: false },
- { id: 'sheet',    icon: '📜', label: 'Sheet',      dmOnly: false },
  { id: 'maps',     icon: '🗺',  label: 'Maps',       dmOnly: true  },
  { id: 'tokens',   icon: '🎭', label: 'Tokens',     dmOnly: true  },
  { id: 'grid',     icon: '⊞',  label: 'Grid',       dmOnly: true  },
];
```

### 2.4 Type Cleanup

In [`types.ts`](apps/client/src/components/session/types.ts):

| Type | Action |
|------|--------|
| [`RightPanelTab`](apps/client/src/components/session/types.ts:92) | Delete entirely — no longer used |
| [`OverlayPanelId`](apps/client/src/components/session/types.ts:97) | Remove `'sheet'` variant |

### 2.5 Barrel Export Cleanup

In [`index.ts`](apps/client/src/components/session/index.ts:7):

```diff
- export { RightPanel } from './RightPanel';
```

Remove `RightPanelTab` from the type exports.

### 2.6 Minor HUD Additions to Fully Replace RightPanel

Before deleting RightPanel, ensure the HUD covers its unique content:

| RightPanel-only feature | Where to add in HUD | Priority |
|------------------------|---------------------|----------|
| Initiative bonus stat | Add to vitals bar or ability badges section | Should-have |
| Proficiency bonus stat | Add to vitals bar or identity strip | Should-have |
| Raw ability score values | Add to ability mod badges — show score on hover or as secondary text | Nice-to-have |
| Character notes display | Add as collapsible section at bottom of expanded HUD | Nice-to-have |

---

## 3. Required Client Changes — HUD Inventory Expansion

### 3.1 Props: [`GameplayHudProps`](apps/client/src/components/session/GameplayHud.tsx:43)

Add to the existing interface:

```typescript
currencies?: CharacterCurrencies;
onCurrencyChange?: (input: UpdateCurrenciesInput) => void;
onAddItem?: (input: AddItemInput) => void;
onUpdateItem?: (itemId: string, input: UpdateItemInput) => void;
onDeleteItem?: (itemId: string) => void;
```

### 3.2 MapPage Wiring: [`MapPage.tsx`](apps/client/src/pages/MapPage.tsx:820)

New hooks to instantiate alongside existing mutations:

```typescript
const addItemMutation = useAddItem(activeCharacterId ?? '');
const updateItemMutation = useUpdateItem(activeCharacterId ?? '');
const deleteItemMutation = useDeleteItem(activeCharacterId ?? '');
const updateCurrenciesMutation = useUpdateCurrencies(activeCharacterId ?? '');
```

New handler functions following the existing optimistic pattern, then pass as props:

```
currencies={characterData?.currencies}
onCurrencyChange={isOwnCharacter ? handleCurrencyChange : undefined}
onAddItem={isOwnCharacter ? handleAddItem : undefined}
onUpdateItem={isOwnCharacter ? handleUpdateItem : undefined}
onDeleteItem={isOwnCharacter ? handleDeleteItem : undefined}
```

### 3.3 New Sub-Components in [`GameplayHud.tsx`](apps/client/src/components/session/GameplayHud.tsx)

| Component | Purpose |
|-----------|---------|
| `CurrencyDisplay` | Read-only row showing cp/sp/ep/gp/pp with icons or abbreviations |
| `CurrencyEditor` | Inline editable version with number inputs |
| `FullItemList` | Scrollable list of ALL items with action buttons |
| `AddItemForm` | Collapsible form for adding a custom item |
| `InventoryPanel` | Container component managing the inventory view state |

### 3.4 No New Hooks or Services Required

All mutation hooks exist in [`useCharacters.ts`](apps/client/src/hooks/useCharacters.ts:294):
- [`useAddItem()`](apps/client/src/hooks/useCharacters.ts:294)
- [`useUpdateItem()`](apps/client/src/hooks/useCharacters.ts:305)
- [`useDeleteItem()`](apps/client/src/hooks/useCharacters.ts:316)
- [`useUpdateCurrencies()`](apps/client/src/hooks/useCharacters.ts:241)

All invalidate the `['characters', characterId, 'full']` query key on success — consistent with the existing pattern.

---

## 4. Optimistic vs Authoritative Behavior

The codebase uses a consistent **optimistic-update-with-revert** pattern established by the existing HUD interactions. The inventory expansion should follow it exactly.

### Pattern — as implemented for spell slots in [`MapPage.tsx`](apps/client/src/pages/MapPage.tsx:854):

```mermaid
sequenceDiagram
    participant UI as HUD Component
    participant Cache as TanStack Query Cache
    participant API as Server API

    UI->>Cache: patchCharacterCache - optimistic update
    UI->>API: mutation.mutate - fire and forget
    Note over UI,Cache: UI reflects change instantly
    alt Success
        API-->>Cache: invalidateQueries triggers refetch
        Note over Cache: Refetch confirms/aligns with optimistic data
    else Error
        API-->>Cache: onError - invalidateQueries
        Note over Cache: Refetch reverts to server truth
    end
```

### Specific Behaviors Per Action

| Action | Optimistic Update | Server Mutation | Revert Strategy |
|--------|-------------------|-----------------|-----------------|
| **Edit currency** | Patch `currencies` in cache | `PATCH /:id/currencies` | Invalidate on error |
| **Toggle equip** | Patch item `equipped` in cache items array | `PATCH /:id/items/:itemId` | Invalidate on error |
| **Edit quantity** | Patch item `quantity` in cache items array | `PATCH /:id/items/:itemId` | Invalidate on error |
| **Add item** | Append to cache items with temp ID | `POST /:id/items` | Invalidate on error; replace temp ID on success |
| **Delete item** | Filter out of cache items array | `DELETE /:id/items/:itemId` | Invalidate on error to restore |

### Add Item — Special Handling

Adding an item requires generating a temporary `id` for the optimistic entry since the real UUID comes from the server. On `onSuccess`, the mutation response includes the created [`CharacterItem`](packages/shared/src/types/character-depth.ts:107) with the server-generated ID. The simplest approach is to let the `invalidateQueries` refetch replace the temp entry rather than doing a manual cache swap.

### `isMutating` Flag

Extend the existing `isCharacterMutating` derivation in [`MapPage.tsx`](apps/client/src/pages/MapPage.tsx:976) to include the new mutations:

```typescript
const isCharacterMutating =
  updateSpellSlotMutation.isPending ||
  updateResourceMutation.isPending ||
  castSpellMutation.isPending ||
  shortRestMutation.isPending ||
  longRestMutation.isPending ||
  addItemMutation.isPending ||       // new
  updateItemMutation.isPending ||    // new
  deleteItemMutation.isPending ||    // new
  updateCurrenciesMutation.isPending; // new
```

---

## 5. Phased Implementation

The phases are ordered to avoid leaving both the legacy sheet and the new HUD inventory fighting for the same UX space.

### Phase 1 — HUD Inventory Panel (build new)

Build the inventory/currency panel inside the HUD **before** removing anything.

| Step | Detail |
|------|--------|
| 1a | Add `currencies` prop to `GameplayHudProps`; pass from MapPage |
| 1b | Build `CurrencyDisplay` read-only row + `CurrencyEditor` inline editable |
| 1c | Add HUD state for inventory panel view toggle |
| 1d | Build `FullItemList` — all items, equipped/attuned badges, quantity |
| 1e | Build equip/unequip toggle + quantity edit per item |
| 1f | Build `AddItemForm` — custom name + quantity inline form |
| 1g | Build `InventoryPanel` container composing CurrencyDisplay/Editor + FullItemList + AddItemForm |
| 1h | Add Inventory button to expanded HUD equipment section |
| 1i | Wire all mutation hooks in MapPage — `useAddItem`, `useUpdateItem`, `useDeleteItem`, `useUpdateCurrencies` |
| 1j | Implement optimistic handlers — `handleCurrencyChange`, `handleAddItem`, `handleUpdateItem`, `handleDeleteItem` |
| 1k | Extend `isCharacterMutating` to include new mutations |
| 1l | Pass all new props from MapPage to GameplayHud |
| 1m | Gate mutation callbacks behind `isOwnCharacter` |

**Verification:** Inventory button in HUD opens the panel; currencies display and edit; items CRUD works; DM sees read-only view.

### Phase 2 — HUD Completeness Gaps (fill gaps before removal)

Ensure the HUD covers every piece of data currently in the RightPanel Sheet tab.

| Step | Detail |
|------|--------|
| 2a | Add initiative bonus + proficiency bonus to the HUD vitals section |
| 2b | Show raw ability score values alongside modifier badges — e.g., hover tooltip or secondary text |
| 2c | Add character notes as collapsible section at bottom of expanded HUD — read-only |

**Verification:** Expanded HUD shows all data that the RightPanel Sheet tab shows, making the old panel fully redundant.

### Phase 3 — Legacy Sheet Removal (delete old)

Remove the RightPanel and all related wiring. This is a pure deletion step — no new features.

| Step | Detail |
|------|--------|
| 3a | Delete [`RightPanel.tsx`](apps/client/src/components/session/RightPanel.tsx) |
| 3b | Remove `RightPanel` import and render block from [`MapPage.tsx`](apps/client/src/pages/MapPage.tsx:1151) |
| 3c | Remove `'sheet'` from [`OverlayPanelId`](apps/client/src/components/session/types.ts:97) type |
| 3d | Delete [`RightPanelTab`](apps/client/src/components/session/types.ts:92) type |
| 3e | Remove `📜 Sheet` button from [`SessionDock.tsx`](apps/client/src/components/session/SessionDock.tsx:38) `DOCK_BUTTONS` array |
| 3f | Remove `RightPanel` and `RightPanelTab` exports from [`index.ts`](apps/client/src/components/session/index.ts:7) |
| 3g | Remove `next.add('sheet')` from token-click handler in [`MapPage.tsx`](apps/client/src/pages/MapPage.tsx:790) and player-click handler at [line 805](apps/client/src/pages/MapPage.tsx:805) |
| 3h | Clean up `openPanels` — remove any remaining `'sheet'` references in [`MapPage.tsx`](apps/client/src/pages/MapPage.tsx:697) |

**Verification:** `📜 Sheet` dock button is gone; no floating character sheet panel appears; HUD is the sole character management surface in the session view; DM panels — token, grid, maps — still work via `FloatingPanel`.

### Phase Dependency Diagram

```mermaid
flowchart LR
    P1[Phase 1: HUD Inventory Panel]
    P2[Phase 2: HUD Completeness Gaps]
    P3[Phase 3: Legacy Sheet Removal]

    P1 --> P2
    P2 --> P3

    style P1 fill:#1a3a2a,stroke:#4ade80,color:#fff
    style P2 fill:#1a2a3a,stroke:#60a5fa,color:#fff
    style P3 fill:#3a1a1a,stroke:#f87171,color:#fff
```

> **Phase 3 MUST NOT begin until Phase 2 is verified.** The old RightPanel is the fallback for any data the HUD does not yet surface.

---

## 6. Deferred — Later Slices

| Feature | Why Deferred |
|---------|-------------|
| SRD item autocomplete search | Requires building a reusable autocomplete over `useSrdItems()` — useful but adds complexity |
| Attunement toggle | Minor feature; can be added alongside SRD item details |
| Item detail popover | SRD item descriptions, weight, cost — needs SRD item map similar to `srdSpellMap` |
| DM granting items/gold | Needs auth changes for DM override on another players character |
| Drag-and-drop reordering | Pure UX polish |
| Encumbrance calculation | Needs weight data from SRD items |

---

## 7. Files Changed Summary

### New Files
*None* — all new code lives in existing files.

### Modified Files

| File | Phase | Changes |
|------|-------|---------|
| [`GameplayHud.tsx`](apps/client/src/components/session/GameplayHud.tsx) | 1, 2 | New props, new sub-components, inventory panel state, init/prof/notes additions |
| [`MapPage.tsx`](apps/client/src/pages/MapPage.tsx) | 1, 3 | New mutation hooks + handlers, pass new props, remove RightPanel render + sheet panel logic |
| [`SessionDock.tsx`](apps/client/src/components/session/SessionDock.tsx) | 3 | Remove `📜 Sheet` button |
| [`types.ts`](apps/client/src/components/session/types.ts) | 3 | Remove `RightPanelTab`, remove `'sheet'` from `OverlayPanelId` |
| [`index.ts`](apps/client/src/components/session/index.ts) | 3 | Remove `RightPanel` + `RightPanelTab` exports |

### Deleted Files

| File | Phase | Reason |
|------|-------|--------|
| [`RightPanel.tsx`](apps/client/src/components/session/RightPanel.tsx) | 3 | Fully replaced by HUD |

---

## Recommended First Implementation Slice

Start with **Phase 1, steps 1a–1c**: wire the `currencies` prop, build `CurrencyDisplay` as a read-only view, and add the HUD inventory panel state toggle. This lets you verify the data flow and new view-mode switching mechanism before adding any mutation complexity. Then proceed to `FullItemList` (1d–1e) and the mutation handlers (1i–1m). The currency editor and add-item form can follow immediately since all infrastructure is already in place.

Phase 2 is a small polish step. Phase 3 is a pure deletion that can be done in a single commit once Phase 2 is verified.
