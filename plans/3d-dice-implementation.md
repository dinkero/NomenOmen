# 3D Dice Implementation Plan

> **Goal:** Add Owlbear-Rodeo-style 3D dice rolling to NomenOmen sessions — dice
> physically tumble on a shared overlay, land on the server-authoritative result,
> and the final total flows into the existing chat/roll log.

---

## 1. Current Architecture Snapshot

### 1.1 Server-side dice flow

```
Client                          Server                         All Clients
───────                         ──────                         ───────────
emit dice:roll ───────────────▶ realtime.handlers.ts
  { campaignId, mapId,           │  validate via diceRollPayloadSchema
    expression }                 │  rollDice(expression) → DiceRollResult
                                 │  build ChatMessage { diceRoll: result }
                                 │
                                 └──▶ io.to(campaignRoom).emit(dice:roll)
                                       { message, roll }
                                                               ──────────▶
                                                               handleDiceRoll()
                                                               → addChatMessage()
```

Key files in the existing flow:

| Layer | File | Role |
|-------|------|------|
| Server roller | [`dice.ts`](apps/server/src/modules/realtime/dice.ts:15) | `rollDice()` — parse NdM±K, generate random results |
| Server handler | [`realtime.handlers.ts`](apps/server/src/modules/realtime/realtime.handlers.ts:946) | `dice:roll` event — calls `rollDice`, broadcasts `DiceRollBroadcast` |
| Shared types | [`realtime.ts`](packages/shared/src/types/realtime.ts:41) | `DiceRollResult`, `DieGroup`, `DiceRollBroadcast` |
| Client hook | [`useSessionSocket.ts`](apps/client/src/hooks/useSessionSocket.ts:272) | `handleDiceRoll` → converts to `SessionChatMessage`, writes `sessionStore` |
| Client store | [`sessionStore.ts`](apps/client/src/stores/sessionStore.ts:374) | `addChatMessage()` — idempotent append |
| Chat UI | [`ChatWidget.tsx`](apps/client/src/components/session/ChatWidget.tsx:104) | `DiceRoller` component — local-only `rollDice()`, `onRoll` prop delegates |
| Page glue | [`MapPage.tsx`](apps/client/src/pages/MapPage.tsx:335) | Wires `emitDiceRoll`, passes `chatMessages` + `onRoll` to `ChatWidget` |

### 1.2 What the ChatWidget does today

- `DiceRoller` builds `NdM±K` notation, calls local `rollDice()` for instant feedback
- If `onRoll` prop exists: delegates to parent → `emitDiceRoll(notation)` → server rolls
- Server response arrives via socket `dice:roll` → `handleDiceRoll` → `sessionStore.addChatMessage`
- `ChatWidget` re-renders from the `messages` prop reading `sessionStore.chatMessages`
- The local client-side `rollDice()` in `ChatWidget.tsx` is effectively dead code when
  connected — server result always wins

### 1.3 SessionChatMessage roll shape

```ts
rollDetails: {
  notation: string;   // "2d6+3"
  rolls: number[];    // [4, 2]
  total: number;      // 9
  modifier: number;   // 3
}
```

---

## 2. Target UX — Owlbear-like 3D Dice

### 2.1 User story

1. Player clicks a die button in the `DiceRoller` or types `/roll 2d20+5` in chat.
2. A translucent fullscreen overlay appears above the map canvas.
3. 3D dice physically tumble across the overlay — visible to **all connected players**.
4. Dice land showing the **server-authoritative face values**.
5. A summary banner fades in: `🎲 Gandalf rolled 2d20+5 → [17, 4] +5 = 22`.
6. After ~2 seconds the overlay auto-dismisses; the result is already in the Rolls tab.
7. If the user has 3D dice **disabled** in settings, they only see the chat bubble.

### 2.2 Key UX decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Overlay placement | Fixed fullscreen `<div>` layered above map, below modals/chat | Matches Owlbear; dice feel spatial |
| Dice visible to all? | Yes — server broadcasts a `dice:roll_start` + `dice:roll_result` pair | Social / fun factor |
| Animation duration | ~1.5 s tumble + 0.5 s settle | Fast enough to not block play |
| Click to dismiss | Optional early dismiss via click or Esc | Power users want speed |
| Mobile | Smaller overlay; fewer physics iterations | Perf-friendly |
| Sound | Optional click-clack SFX, muted by default | Accessible default |

### 2.3 Multiplayer animation sync

All clients receive the same `DiceRollResult` (individual die values). The 3D library
is configured to animate to those **predetermined values** — no randomness in the
animation itself. This means every client shows the same final face, but the tumble
path differs per client (acceptable — Owlbear does the same).

---

## 3. Server-Authoritative Model — Preserving Integrity

### 3.1 Current: single event

```
Client → dice:roll { expression } → Server → dice:roll { message, roll }
```

### 3.2 Proposed: two-phase optional extension

To enable the 3D animation to start while waiting for the result, we introduce an
**optional** `dice:roll_start` broadcast, but this is purely cosmetic — the
server result is still the single source of truth.

```mermaid
sequenceDiagram
    participant C as Rolling Client
    participant S as Server
    participant A as All Clients

    C->>S: dice:roll { campaignId, mapId, expression }
    S->>S: rollDice - expression
    S->>A: dice:roll { message, roll }
    Note over A: Clients that support 3D dice<br/>read roll.dice[].results and<br/>animate to those face values
    Note over A: Clients without 3D dice<br/>show chat bubble immediately
```

**No new server event is strictly needed.** The existing `dice:roll` broadcast
already contains `roll.dice[].results` with per-die values. The 3D engine can
start a generic tumble animation optimistically when the user clicks Roll, then
snap/settle to the authoritative face values when the `dice:roll` response arrives.

If latency is consistently low enough, the single-event approach is sufficient.
A future enhancement could add a `dice:roll_start` event for the roller's identity
so other clients can show a "rolling..." indicator, but this is **Phase 3** polish.

### 3.3 Latency handling

| Scenario | Behavior |
|----------|----------|
| Response < 300 ms | Dice tumble, then land naturally |
| Response 300-1000 ms | Dice tumble longer in a loop; snap to result on arrival |
| Response > 1 s / timeout | Show chat result only; skip 3D animation |
| Offline / disconnected | DiceRoller falls back to local `rollDice()` with no 3D |

---

## 4. Library / Dependency Choice

### 4.1 Comparison

| Library | Bundle size | D&D dice | Predetermined results | Three.js req | Maintenance |
|---------|-------------|----------|----------------------|--------------|-------------|
| **@3d-dice/dice-box** | ~150 KB + assets | d4,d6,d8,d10,d12,d20,d100 | ✅ `.roll('2d20@17,4')` | Bundled via Offscreen Worker | Active, MIT |
| dice-box-threejs | ~300 KB | Standard set | Partial | Yes, manual | Stale |
| Custom Three.js + Cannon.js | Variable | Custom | Full control | Yes | DIY |
| RPG Dice Roller + CSS 3D | Tiny | Standard | Easy | No WebGL | Limited visual |

### 4.2 Recommendation: `@3d-dice/dice-box`

**Why:**
- Purpose-built for VTT dice — supports all D&D die types including d100 as percentile pair.
- **Predetermined results**: pass target values and the physics simulation lands on them.
  This is the critical feature for server-authoritative rolling.
- Runs physics in a **Web Worker** via OffscreenCanvas — zero main-thread jank.
- ~150 KB gzipped including assets; comparable to what Owlbear uses internally.
- Active maintenance; MIT license; used by multiple VTT projects.
- Theming support: die color, material, text color — future user customization.
- No dependency on an external Three.js install — it bundles its own renderer in the worker.

### 4.3 Alternative considered

If `@3d-dice/dice-box` proves problematic at integration time, the fallback is
`@3d-dice/dice-ui` which wraps dice-box with a simpler React-friendly API, or
a pure CSS 3D transform approach for a lighter first pass.

---

## 5. Integration Points

### 5.1 New files to create

```
apps/client/src/
├── components/
│   └── dice3d/
│       ├── Dice3DOverlay.tsx      # React wrapper — fullscreen overlay with canvas
│       ├── Dice3DProvider.tsx      # Context provider — init dice-box, expose roll()
│       ├── useDice3D.ts           # Hook — exposes triggerRoll(result), isRolling
│       └── dice3d.config.ts       # Theme/config constants
├── stores/
│   └── dice3dStore.ts             # Zustand — animation queue, isRolling, pendingRoll
```

### 5.2 Modifications to existing files

| File | Change |
|------|--------|
| [`ChatWidget.tsx`](apps/client/src/components/session/ChatWidget.tsx:109) | `handleRoll` also calls `dice3dStore.setPending(notation)` to start optimistic tumble |
| [`useSessionSocket.ts`](apps/client/src/hooks/useSessionSocket.ts:272) | `handleDiceRoll` additionally calls `dice3dStore.resolve(roll)` to land dice on result |
| [`MapPage.tsx`](apps/client/src/pages/MapPage.tsx:975) | Mount `<Dice3DOverlay />` as sibling to `<ChatWidget />` inside the fixed overlay area |
| [`sessionStore.ts`](apps/client/src/stores/sessionStore.ts:374) | No changes — chat messages still flow through `addChatMessage` as today |
| [`package.json`](apps/client/package.json:13) | Add `@3d-dice/dice-box` dependency |

### 5.3 Data flow with 3D dice

```mermaid
flowchart TD
    A[User clicks Roll 2d20+5] --> B[ChatWidget.handleRoll]
    B --> C[dice3dStore.setPending - notation: 2d20+5]
    B --> D[emitDiceRoll - 2d20+5]
    C --> E[Dice3DOverlay shows tumbling dice]
    D --> F[Server: rollDice - 2d20+5]
    F --> G[Server broadcasts dice:roll]
    G --> H[handleDiceRoll in useSessionSocket]
    H --> I[sessionStore.addChatMessage]
    H --> J[dice3dStore.resolve - roll with face values]
    J --> K[Dice3DOverlay lands dice on 17 and 4]
    K --> L[Result banner: 17 + 4 + 5 = 26]
    L --> M[Auto-dismiss after 2s]
    I --> N[ChatWidget Rolls tab shows result]
```

### 5.4 Dice3DOverlay component sketch

```
┌──────────────────────────────────────────────────────────┐
│                   MapPage viewport                        │
│                                                          │
│  ┌─────────────────────────────────────────────────────┐ │
│  │              Dice3DOverlay                           │ │
│  │         pointer-events: none                         │ │
│  │     position: fixed; inset: 0; z-index: 35          │ │
│  │                                                     │ │
│  │         ┌─────┐  ┌─────┐                            │ │
│  │         │ d20 │  │ d20 │  ← 3D dice on canvas       │ │
│  │         └─────┘  └─────┘                            │ │
│  │                                                     │ │
│  │     ┌──────────────────────────────────┐            │ │
│  │     │ 🎲 Gandalf rolled 2d20+5 = 26   │ ← banner   │ │
│  │     └──────────────────────────────────┘            │ │
│  └─────────────────────────────────────────────────────┘ │
│                                                          │
│  ┌──────────┐                                 ┌────────┐ │
│  │ PartyPanel│                                │ChatWidget│
│  └──────────┘                                 └────────┘ │
└──────────────────────────────────────────────────────────┘
```

Z-index layering:
- Map canvas: `z-index: 0`
- Dice3DOverlay: `z-index: 35` with `pointer-events: none` (except during active roll)
- ChatWidget: `z-index: 40`
- Modals/dialogs: `z-index: 50`

---

## 6. Phased Implementation

### Phase 1 — Core 3D Dice Overlay (MVP)

**Scope:** Single-player visible 3D dice that land on server results.

- [ ] Add `@3d-dice/dice-box` to client dependencies
- [ ] Create `dice3dStore.ts` — Zustand store with: `pending`, `result`, `isRolling`, `isEnabled`
- [ ] Create `Dice3DProvider.tsx` — initialize dice-box instance, handle canvas lifecycle
- [ ] Create `Dice3DOverlay.tsx` — fullscreen fixed overlay, renders dice-box canvas
- [ ] Create `useDice3D.ts` — hook exposing `triggerRoll()` and `resolveRoll()`
- [ ] Wire `ChatWidget.handleRoll` → `dice3dStore.setPending()` for optimistic tumble start
- [ ] Wire `useSessionSocket.handleDiceRoll` → `dice3dStore.resolve()` to land on server values
- [ ] Mount `<Dice3DOverlay />` in `MapPage.tsx`
- [ ] Add auto-dismiss timer (2s after landing) with result banner
- [ ] Add user preference toggle: enable/disable 3D dice (localStorage, default: enabled)

### Phase 2 — Multiplayer Visibility

**Scope:** All clients in the session see the same roll animation.

- [ ] On receiving `dice:roll` broadcast, all clients trigger the 3D animation (not just the roller)
- [ ] Show roller's name on the result banner: "Gandalf rolled 2d20+5"
- [ ] Queue multiple simultaneous rolls (if two players roll at once, animate sequentially)
- [ ] Ensure `dice3dStore` handles an animation queue with FIFO ordering
- [ ] Handle edge case: roll arrives while another animation is in progress

### Phase 3 — Polish & Customization

**Scope:** Owlbear-level polish.

- [ ] Die color/material theming per user (stored in localStorage or user profile)
- [ ] Sound effects: tumble + landing sounds (muted by default; toggle in settings)
- [ ] Add `/roll` chat command parsing in the text input (e.g., `/roll 2d20+5`)
- [ ] Optional `dice:roll_start` server event so other clients show "X is rolling..." before results arrive
- [ ] Critical hit / fumble special effects (glow, shake) for natural 20 / natural 1 on d20
- [ ] Responsive: smaller dice on mobile viewports; skip 3D on `prefers-reduced-motion`
- [ ] Keyboard shortcut to quick-roll last notation (e.g., Ctrl+R)

### Phase 4 — Advanced Features

**Scope:** Beyond MVP, future iteration.

- [ ] Advantage / disadvantage rolls (roll 2d20, keep highest/lowest) with visual distinction
- [ ] Damage rolls from character sheet: click attack → auto-roll damage with 3D dice
- [ ] DM secret rolls (dice visible only to DM; other players see "DM rolled secretly")
- [ ] Dice roll history replay from chat log
- [ ] Custom dice skins / sets (premium feature potential)

---

## 7. Fallback Behavior

| Condition | Behavior |
|-----------|----------|
| 3D dice disabled in settings | Roll flows through server normally; only chat bubble shown |
| WebGL not available | Detect via `canvas.getContext('webgl2')`; fall back to 2D CSS animation or chat-only |
| OffscreenCanvas not supported | dice-box gracefully degrades to main-thread canvas; may be slightly janky |
| Socket disconnected | `DiceRoller.handleRoll` uses local `rollDice()`; no 3D animation; result stays local |
| Server response timeout > 2s | Cancel 3D animation; show result in chat only with "(delayed)" indicator |
| `prefers-reduced-motion` | Skip 3D animation entirely; show instant result in chat |

---

## 8. dice-box Integration Notes

### 8.1 Initialization

```ts
import DiceBox from '@3d-dice/dice-box';

const diceBox = new DiceBox('#dice-canvas', {
  assetPath: '/assets/dice-box/',  // copied to public/ at build time
  theme: 'default',
  scale: 6,
  gravity: 2,
  spinForce: 5,
  throwForce: 5,
});

await diceBox.init();
```

### 8.2 Rolling with predetermined values

```ts
// Server says: 2d20 rolled [17, 4], modifier +5, total 26
// dice-box syntax for predetermined results:
const result = await diceBox.roll('2d20@17,4');
// Dice tumble and land showing 17 and 4
```

### 8.3 Asset handling

dice-box requires static assets (3D models, textures) served from a public path.
These need to be either:
- Copied to `apps/client/public/assets/dice-box/` at install time (via a postinstall script)
- Or referenced from a CDN

Recommended: copy to public via a simple `postinstall` script or Vite plugin.

---

## 9. Risks & Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| dice-box bundle size inflates initial load | Slower first paint | Lazy-load dice-box module; only import when first roll triggers |
| Physics worker fails in some browsers | No 3D dice | Feature-detect; fall back to chat-only |
| Latency spikes cause animation mismatch | Dice tumble too long or snap abruptly | Looping tumble animation until result; smooth settle transition |
| Multiple rapid rolls queue up | Visual clutter | FIFO queue in dice3dStore; max queue depth of 3; drop older |
| dice-box API changes / breaks | Build failure | Pin exact version; wrap in adapter layer (`Dice3DProvider`) |

---

## 10. Recommended First Implementation Slice

**Start with Phase 1, specifically this minimal vertical slice:**

1. `pnpm add @3d-dice/dice-box` in `apps/client`
2. Create `dice3dStore.ts` with `pending` / `result` / `isRolling` / `isEnabled`
3. Create `Dice3DOverlay.tsx` — a fixed overlay that lazy-loads dice-box, renders canvas
4. Wire into `MapPage.tsx` as a sibling to `ChatWidget`
5. In `ChatWidget.handleRoll`: call `dice3dStore.setPending(notation)`
6. In `useSessionSocket.handleDiceRoll`: call `dice3dStore.resolve(roll)`
7. `Dice3DOverlay` watches store: on `pending` → start generic tumble; on `resolve` → land with `@` syntax

This gives a working end-to-end 3D dice experience for the rolling player in a single
coding session, with the server remaining fully authoritative.
