# Gameplay HUD Overlay — Implementation Plan

## 1. Problem Statement

The current session UI offers a full [`RightPanel`](apps/client/src/components/session/RightPanel.tsx) floating overlay that shows a character's Sheet / Inventory / Spells tabs. However, those tabs are either abbreviated summaries (Sheet tab) or **stubs** (Inventory and Spells tabs are placeholder text). There is no compact, always-visible, gameplay-oriented HUD that lets the player (or DM inspecting a character) see at-a-glance combat stats, equipped gear, and prepared spells **without opening a heavyweight panel**.

### Goal

Add a **Gameplay HUD** — a compact overlay anchored to the bottom-left of the map viewport — that surfaces the most gameplay-critical data for the *active character* during map play. It must coexist with the existing floating panels and require **no new server endpoints**.

---

## 2. Current Architecture Summary

### Data flow — character selection

```mermaid
flowchart TD
    A[MapPageCore] -->|campaignQuery| B[campaign.players]
    B -->|myPlayer.characterId| C[myCharacterId]
    C -->|default for players| D[activeCharacterId state]
    E[Token click / Party row click] --> D
    D -->|useSelectedCharacter| F[CharacterDetailResponse]
    F -->|character, abilityScores, classes| G[RightPanel]
```

Key files:

| Concern | File | Notes |
|---------|------|-------|
| Character selection state | [`MapPage.tsx`](apps/client/src/pages/MapPage.tsx:692) | `activeCharacterId` local state |
| Basic character fetch | [`useSessionData.ts`](apps/client/src/hooks/useSessionData.ts:146) → [`useCharacters.ts`](apps/client/src/hooks/useCharacters.ts:37) | `useCharacter(id)` → `CharacterDetailResponse` — character + abilityScores + classes |
| Full character fetch | [`useCharacters.ts`](apps/client/src/hooks/useCharacters.ts:84) | `useFullCharacter(id)` → `CharacterFullDetailResponse` — adds skills, spells, spellSlots, resources, items, attacks, proficiencies, currencies, features |
| Floating panel host | [`FloatingPanel.tsx`](apps/client/src/components/session/FloatingPanel.tsx) | Draggable, dismissible container |
| Overlay panel toggle | [`MapPage.tsx`](apps/client/src/pages/MapPage.tsx:637) | `openPanels: Set<OverlayPanelId>` + `SessionDock` buttons |
| Existing sheet overlay | [`RightPanel.tsx`](apps/client/src/components/session/RightPanel.tsx) | Uses `CharacterDetailResponse` only — **does not** load full depth data |

### Critical observation

The [`RightPanel`](apps/client/src/components/session/RightPanel.tsx:756) currently calls `useSelectedCharacter(activeCharacterId)` which returns `CharacterDetailResponse` — this is the **basic** response containing only `character`, `abilityScores`, and `classes`. It does **not** have spells, items, attacks, spell slots, or resources.

The HUD will need `useFullCharacter(activeCharacterId)` to access spells, equipped items, attacks, spell slots, and resources. This call is already implemented in [`useCharacters.ts`](apps/client/src/hooks/useCharacters.ts:84) and hits `GET /characters/:id/full`.

---

## 3. HUD Scope

### What the HUD shows — compact, non-editable, gameplay-read view

| Section | Data source | Content |
|---------|-------------|---------|
| **Identity strip** | `Character` | Portrait/initial, name, race, primary class + level |
| **Vitals bar** | `Character` | HP current/max + temp HP bar, AC shield, Speed |
| **Ability mods** | `CharacterAbilityScores` | 6 compact mod badges — STR +2, DEX +3, etc. |
| **Attacks quick-list** | `CharacterAttack[]` | Name, to-hit, damage dice — max ~4 visible, scrollable |
| **Spell slots** | `CharacterSpellSlot[]` | Pip/bubble display per level — filled vs remaining |
| **Prepared spells** | `CharacterSpell[]` filtered + `SrdSpell` map | Name, level, concentration tag — grouped by level, scrollable |
| **Equipped items** | `CharacterItem[]` filtered `equipped === true` | Name, attuned badge |
| **Resources** | `CharacterResource[]` | Name, current/max pips — e.g., Ki 3/5, Rage 2/3 |

### What the HUD does NOT do

- No editing of any values — read-only overlay
- No spell casting actions — those belong in the full CharacterSheet
- No inventory management — no equip/unequip
- No dice rolling integration — chat widget handles that
- No HP modification — DM token edit panel or future combat tracker handles that

---

## 4. Role Behavior

| Aspect | Player | DM |
|--------|--------|----|
| **Visibility** | Always visible when the player has an assigned character | Only visible when the DM has selected a character via token click or party row |
| **Auto-open** | On session join, auto-renders for the players own character | Closed by default; opens when `activeCharacterId` is set |
| **Character source** | Own character — `myCharacterId` | Any character — driven by `activeCharacterId` |
| **Label** | My HUD | Inspecting: {name} |
| **Dismissible** | Collapsible to a micro-bar — portrait + HP only | Fully closable — returns to no-selection state |
| **Dock integration** | New dock button or auto-visible | Shares the sheet dock toggle or is part of the selection flow |

---

## 5. Layout & Position

```
┌─────────────────────── SessionTopBar ────────────────────────────┐
│                                                                   │
│   ┌──────────────┐                                                │
│   │ PartyPanel   │          Map Canvas                            │
│   │ (floating)   │                                                │
│   └──────────────┘                                                │
│                                                                   │
│  ┌─────────────────────────────────┐                              │
│  │  GAMEPLAY HUD                   │        ┌──────────────────┐  │
│  │  [portrait] Name  HP ███░░ AC   │        │ RightPanel       │  │
│  │  STR+2 DEX+3 CON+1 INT+0 ...   │        │ (full sheet)     │  │
│  │  ──────────────────────────     │        └──────────────────┘  │
│  │  Attacks: Longsword +5 1d8+3   │                              │
│  │  Slots: ●●○ ●○○ ○○             │                ChatWidget ↘  │
│  │  Resources: Ki 3/5  Rage 2/3   │                              │
│  └─────────────────────────────────┘                              │
│               ─── SessionDock ───                                 │
└───────────────────────────────────────────────────────────────────┘
```

- **Position**: bottom-left, above the SessionDock, with a small margin
- **Width**: ~320px fixed, responsive down to ~280px on small viewports
- **Height**: auto with max-height constraint; internal sections scroll
- **Z-index**: z-20 — same layer as DM overlays, below floating panels at z-30
- **Collapsible**: click the header to collapse to a micro-bar showing only portrait + HP + AC

---

## 6. Interaction Model

1. **Player joins session** → `myCharacterId` resolves → HUD auto-renders in collapsed micro-bar state
2. **Player clicks HUD micro-bar** → expands to full compact view
3. **Player clicks own token** → HUD stays on own character, no change
4. **Player clicks another character token** → HUD switches to show that character; own character accessible via party panel click
5. **DM clicks character token** → HUD appears showing that characters data
6. **DM deselects** → HUD stays showing last-selected character until explicitly closed
7. **Spell name hover** → tooltip with spell description from SrdSpell data
8. **Attack row hover** → tooltip with full attack details — type, reach/range, damage type

---

## 7. Data Dependencies & Hook Strategy

```mermaid
flowchart LR
    A[activeCharacterId] --> B[useFullCharacter - id]
    B --> C{CharacterFullDetailResponse}
    C --> D[character]
    C --> E[abilityScores]
    C --> F[classes]
    C --> G[attacks]
    C --> H[spells + spellSlots]
    C --> I[items - filter equipped]
    C --> J[resources]
    H --> K[useSrdSpellMap - spellIds]
    K --> L[SrdSpell lookup for names and tooltips]
```

### Hook calls needed in MapPage or HUD component

| Hook | Already exists? | Query key | Notes |
|------|----------------|-----------|-------|
| `useFullCharacter(activeCharacterId)` | ✅ [`useCharacters.ts:84`](apps/client/src/hooks/useCharacters.ts:84) | `['characters', id, 'full']` | Single HTTP call, cached by TanStack Query |
| SRD spell lookup | ✅ Partial — [`useSrd.ts`](apps/client/src/hooks/useSrd.ts) exists | `['srd-spells', ...]` | May need a batch/map helper to resolve spell names from `CharacterSpell.spellId` |

### Migration from `useSelectedCharacter` to `useFullCharacter`

The existing [`MapPage.tsx:756`](apps/client/src/pages/MapPage.tsx:756) calls `useSelectedCharacter(activeCharacterId)` which returns basic data. The HUD needs the full response. Two options:

1. **Replace** `useSelectedCharacter` with `useFullCharacter` in MapPage — the `CharacterFullDetailResponse` is a superset, so RightPanel still gets `character`, `abilityScores`, `classes`
2. **Call both** — `useSelectedCharacter` for RightPanel, `useFullCharacter` for HUD — wastes a request for the basic subset

**Recommendation**: Option 1 — upgrade to `useFullCharacter` in MapPage. Pass the full data down to both RightPanel and the HUD. This is a backward-compatible change since `CharacterFullDetailResponse` extends `CharacterDetailResponse` fields.

---

## 8. Component Architecture

### New files

| File | Purpose |
|------|---------|
| `apps/client/src/components/session/GameplayHud.tsx` | Main HUD component — renders all sections |
| `apps/client/src/components/session/GameplayHudMicroBar.tsx` | Collapsed micro-bar — portrait + HP + AC inline |

### Modified files

| File | Change |
|------|--------|
| [`MapPage.tsx`](apps/client/src/pages/MapPage.tsx) | Replace `useSelectedCharacter` → `useFullCharacter`; render `<GameplayHud>` in the overlay layer; pass full data to both HUD and RightPanel |
| [`RightPanel.tsx`](apps/client/src/components/session/RightPanel.tsx) | Accept optional new props from full data — `items`, `spells`, `spellSlots`, `attacks` — to replace stub tabs with real data in a future phase |
| [`types.ts`](apps/client/src/components/session/types.ts) | Add `OverlayPanelId` value `'hud'` if dock integration is desired |
| [`SessionDock.tsx`](apps/client/src/components/session/SessionDock.tsx) | Optionally add a HUD toggle button |
| [`index.ts`](apps/client/src/components/session/index.ts) | Export new components |

### Component tree

```
MapPageCore
├── MapCanvas
├── SessionTopBar
├── GameplayHud                  ← NEW — always rendered for players
│   ├── GameplayHudMicroBar      ← collapsed state
│   └── GameplayHudExpanded      ← full compact view
│       ├── IdentityStrip
│       ├── VitalsBar
│       ├── AbilityModBadges
│       ├── AttacksList
│       ├── SpellSlotsDisplay
│       ├── PreparedSpellsList
│       ├── EquippedItemsList
│       └── ResourceTracker
├── PartyPanel
├── RightPanel
├── ChatWidget
└── SessionDock
```

---

## 9. Phased Implementation

### Phase A — Core HUD with vitals — **Recommended first slice**

**Scope**: Identity strip + vitals bar + ability mod badges. Uses `useFullCharacter` upgrade but only renders basic fields.

**Files touched**:
1. Create `GameplayHud.tsx` with identity strip, HP bar, AC, speed, ability mods
2. Create `GameplayHudMicroBar.tsx` with portrait + HP + AC collapsed view
3. Modify [`MapPage.tsx`](apps/client/src/pages/MapPage.tsx:756) — replace `useSelectedCharacter` → `useFullCharacter`; render `<GameplayHud>` in overlay layer
4. Update [`index.ts`](apps/client/src/components/session/index.ts) exports

**Risk**: Low — no new server calls beyond upgrading to the existing `/full` endpoint. RightPanel continues to work with the same data subset.

**Acceptance criteria**:
- Player sees a compact HUD at bottom-left showing name, HP bar, AC, speed, 6 ability mod badges
- HUD collapses to micro-bar on header click
- DM sees HUD when a character is selected
- Existing RightPanel and all other overlays continue to function

### Phase B — Combat section — attacks + spell slots + resources

**Scope**: Attacks quick-list, spell slot pips, resource trackers.

**Files touched**:
1. Extend `GameplayHud.tsx` with `AttacksList`, `SpellSlotsDisplay`, `ResourceTracker` sub-components
2. Possibly create SRD spell map helper if not already available for spell name resolution

### Phase C — Spells + equipped items

**Scope**: Prepared spells list grouped by level with tooltips; equipped items strip.

**Files touched**:
1. Extend `GameplayHud.tsx` with `PreparedSpellsList`, `EquippedItemsList`
2. Add tooltip component or hook for spell/item detail on hover
3. Integrate with [`useSrd.ts`](apps/client/src/hooks/useSrd.ts) for SRD spell detail lookup

### Phase D — RightPanel enhancement — replace stubs

**Scope**: Wire the full character data through to the existing RightPanel Inventory and Spells tabs, replacing the current placeholder text.

**Files touched**:
1. Modify [`RightPanel.tsx`](apps/client/src/components/session/RightPanel.tsx) — accept full data props, implement `InventoryTab` and `SpellsTab` with real content
2. Modify [`MapPage.tsx`](apps/client/src/pages/MapPage.tsx) — pass additional props to RightPanel

---

## 10. Open Questions

1. **Should the HUD be always-visible for players or toggled from the dock?** Recommendation: always-visible in micro-bar form, expandable. No dock button needed.
2. **Should the DM see a multi-character HUD or single inspected character?** Recommendation: single character — matches the existing `activeCharacterId` pattern. Multi-character would require a different data model.
3. **Should spell casting be possible from the HUD in a future phase?** Recommendation: defer to Phase C+ and wire through the existing `useCastSpell` mutation from the spells list.
