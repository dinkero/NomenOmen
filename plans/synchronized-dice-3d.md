# Synchronized Multiplayer 3D Dice Experience

## Status: PLAN — no code changes

---

## 1. Current Architecture & Gap Analysis

### What exists today

```
Roller client                Server                  Spectator client
─────────────                ──────                  ────────────────
ChatWidget.handleRoll()
  ├─ setPending(notation)      ←── (local only)
  ├─ emitDiceRoll(expr)  ──►  dice:roll handler
  │                            ├─ rollDice(expr)
  │                            ├─ build ChatMessage
  │                            └─ broadcast ──────►  handleDiceRoll()
  │                                                    ├─ addChatMessage
  │                                                    └─ resolve() → settled
  ▼
Dice3DOverlay
  ├─ phase: pending → rolling
  │  (generic tumble, random values)
  └─ phase: settled
     (clear + re-roll with @values)
```

**Key files:**

| File | Role |
|------|------|
| [`dice3dStore.ts`](apps/client/src/stores/dice3dStore.ts) | Zustand state machine: idle → pending → rolling → settled → idle |
| [`Dice3DOverlay.tsx`](apps/client/src/components/dice3d/Dice3DOverlay.tsx:146) | Full-screen overlay, lazy-loads `@3d-dice/dice-box`, renders canvas |
| [`dice3d.config.ts`](apps/client/src/components/dice3d/dice3d.config.ts) | Scale / gravity / timing constants |
| [`useSessionSocket.ts`](apps/client/src/hooks/useSessionSocket.ts:366) | `handleDiceRoll` — receives broadcast, calls `resolve()` |
| [`ChatWidget.tsx`](apps/client/src/components/session/ChatWidget.tsx:390) | `handleRoll` — calls `setPending()` for local roller |
| [`dice.ts`](apps/server/src/modules/realtime/dice.ts:15) | Server-side `rollDice()` — produces `DiceRollResult` |
| [`realtime.handlers.ts`](apps/server/src/modules/realtime/realtime.handlers.ts:1040) | Server dice:roll handler — broadcast to campaign room |
| [`realtime.ts`](packages/shared/src/types/realtime.ts:48) | Shared `DiceRollResult`, `DieGroup`, `DiceRollBroadcast` types |

### Gaps preventing synchronized playback

| # | Gap | Impact |
|---|-----|--------|
| 1 | **Roller vs. spectator divergence** — The roller sees a random tumble animation then a re-roll with `@values`. Spectators skip animation entirely and jump straight to `settled` with only a result banner. | Spectators never see dice actually roll — they see a banner overlay but no 3D motion. |
| 2 | **No shared animation seed** — Each client generates its own physics simulation with random initial forces. Even if both clients used `@value` notation, the throw trajectory / spin would differ. | No visual consistency across clients. |
| 3 | **Result banner appears immediately on settled** — The `ResultBanner` renders as soon as `phase === 'settled'`, but the dice-box `roll()` with `@values` is still animating at that point. | Users see the total before dice visually stop, breaking immersion. |
| 4 | **No `onRollComplete` callback wired** — `dice-box` exposes `onRollComplete` but it is never used. | No reliable signal for when the physics simulation has actually finished. |
| 5 | **Chat message appears before dice settle** — `addChatMessage` is called in `handleDiceRoll` immediately, before any animation starts. | Roll result visible in chat log while dice are still mid-air. |

---

## 2. Synchronization Strategy

### Design principle: Deterministic replay from server-authoritative seed

Rather than trying to synchronize real-time physics across clients — which would require streaming positions at 60 fps over WebSocket — we use **deterministic predetermined-value rolls** so every client plays the same `dice-box` animation from the same notation.

```mermaid
sequenceDiagram
    participant R as Roller Client
    participant S as Server
    participant Sp as Spectator Client

    R->>S: dice:roll - expression: 2d20+5
    S->>S: rollDice - produces results [17, 4], total 26
    S->>S: generate animationSeed: random uint32
    S-->>R: dice:roll broadcast with roll + animationSeed
    S-->>Sp: dice:roll broadcast with roll + animationSeed

    Note over R,Sp: Both clients receive identical payload simultaneously

    R->>R: setPending with @value notation
    Sp->>Sp: setPending with @value notation

    R->>R: dice-box.roll with @values - start animation
    Sp->>Sp: dice-box.roll with @values - start animation

    Note over R,Sp: Both use onRollComplete callback

    R->>R: onRollComplete fires - show ResultBanner
    Sp->>Sp: onRollComplete fires - show ResultBanner
```

### Why not stream physics state?

- `dice-box` runs in a Web Worker with Ammo.js WASM; there is no API to inject frame-by-frame positions.
- Streaming 60 fps rigid-body transforms for N dice over WebSocket adds latency and bandwidth cost.
- The `@value` predetermined syntax already ensures dice **land on the correct faces**. The throw trajectory differs per client but the **result is identical and visually correct**.
- User request is that dice are _large and centered_ with the _result matching the visible landed faces_ — this is achieved by `@value` notation + `onRollComplete` gating.

### Acceptable trade-off

Trajectories will differ slightly between clients — the dice will tumble differently but **land on the same faces and show the same result at completion**. This is the standard approach used by Roll20, Foundry VTT, and other VTTs.

---

## 3. Data Model Changes

### 3a. Broadcast payload extension

The existing [`DiceRollBroadcast`](packages/shared/src/types/realtime.ts:285) needs one new optional field:

```typescript
export interface DiceRollBroadcast {
  message: ChatMessage;
  roll: DiceRollResult;
  /** Opaque seed for future deterministic replay. Reserved, not yet consumed. */
  animationSeed?: number;
}
```

The `animationSeed` is reserved for Phase 3 if we want identical throw trajectories. For Phase 1-2 it is included in the payload but not consumed by clients.

### 3b. Store state additions

[`dice3dStore.ts`](apps/client/src/stores/dice3dStore.ts) needs:

```typescript
interface Dice3DState {
  // ... existing fields ...

  /** True once dice-box onRollComplete fires after the settled roll */
  animationComplete: boolean;

  /** Deferred chat message to add after animation completes */
  deferredChatMessage: SessionChatMessage | null;

  // New actions
  setAnimationComplete(): void;
  setDeferredChat(msg: SessionChatMessage | null): void;
}
```

### 3c. No database changes required

All synchronization data is ephemeral and transmitted via WebSocket only. No schema migrations needed.

---

## 4. Detailed Implementation Plan

### Phase 1 — Unified animation for all clients, result gated on completion

**Goal:** Every client in the campaign room plays a 3D dice animation with `@value` faces, and the result banner + chat message only appear after the dice visually land.

#### 4.1 Wire up `onRollComplete` in Dice3DOverlay

**File:** [`Dice3DOverlay.tsx`](apps/client/src/components/dice3d/Dice3DOverlay.tsx:194)

- In [`ensureInitialized()`](apps/client/src/components/dice3d/Dice3DOverlay.tsx:194), after `await instance.init()`, set:
  ```
  instance.onRollComplete = () => {
    useDice3DStore.getState().setAnimationComplete();
  };
  ```
- This callback fires when all dice have settled in the physics simulation.

#### 4.2 Spectators enter pending → rolling → settled like the roller

**File:** [`useSessionSocket.ts`](apps/client/src/hooks/useSessionSocket.ts:366)

Current spectator path jumps from idle → settled. Change to:

1. When `dice3dState.phase === 'idle'`, call `setPending(notation)` first
2. Store the resolve payload in a new `pendingResolve` field
3. The overlay effect sees pending → starts the `@value` roll → fires `setRolling()`
4. Once `onRollComplete` fires, transition to settled

This means spectators see the full throw animation just like the roller.

#### 4.3 Defer result display until animation completes

**File:** [`Dice3DOverlay.tsx`](apps/client/src/components/dice3d/Dice3DOverlay.tsx:274)

- Do NOT show `ResultBanner` when `phase === 'settled'` alone
- Show `ResultBanner` only when `phase === 'settled' && animationComplete === true`
- The auto-dismiss timer starts from `animationComplete` becoming true, not from `phase` entering settled

#### 4.4 Defer chat message insertion

**File:** [`useSessionSocket.ts`](apps/client/src/hooks/useSessionSocket.ts:383)

- When 3D dice are enabled, store the chat message in `deferredChatMessage` instead of calling `addChatMessage` immediately
- Subscribe to `animationComplete` — when it becomes true, flush the deferred message via `addChatMessage`
- If dice are disabled or WebGL unavailable, add the message immediately as today

#### 4.5 Remove the double-roll pattern for the local roller

**File:** [`Dice3DOverlay.tsx`](apps/client/src/components/dice3d/Dice3DOverlay.tsx:232)

Currently the roller sees:
1. `pending` → generic tumble with random values
2. `settled` → clear + re-roll with `@values`

Change to:
1. `pending` → show overlay with rolling indicator but do NOT start a dice-box roll yet
2. When `resolvedRoll` arrives → do a single `dice-box.roll()` with `@value` notation
3. `onRollComplete` → show banner

This eliminates the visual "snap" of dice clearing and re-rolling.

#### 4.6 Timeout / safety fallback

If `onRollComplete` never fires within `DICE_ROLL_TIMEOUT_MS`:
- Force `setAnimationComplete(true)`
- Flush deferred chat message
- Show banner and start dismiss timer

### Phase 2 — UX polish and large centered dice

**Goal:** Dice are prominently displayed, centered, and impossible to miss.

#### 4.7 Increase dice scale and adjust physics

**File:** [`dice3d.config.ts`](apps/client/src/components/dice3d/dice3d.config.ts:19)

- Verify current `scale: 14` produces dice large enough on typical viewport sizes
- Tune `gravity`, `spinForce`, `throwForce` so dice settle quickly but dramatically
- Consider adding a subtle dark vignette around the viewport edges during animation to draw focus to center

#### 4.8 Animation entrance/exit polish

**File:** [`Dice3DOverlay.tsx`](apps/client/src/components/dice3d/Dice3DOverlay.tsx:336)

- When entering the roll, fade in the dark backdrop over ~200ms
- When `animationComplete`, display result with a spring animation
- Preserve current fade-out on dismiss

### Phase 3 — Deterministic throw trajectories (optional, future)

**Goal:** Every client sees the exact same throw arc, not just the same result.

This requires either:
- A) Patching `dice-box` to accept a PRNG seed for its physics simulation
- B) Recording throw trajectory on one client and replaying on others
- C) Using a custom deterministic PRNG seeded with `animationSeed` from server

**Not recommended for initial implementation** — the visual payoff is minimal since dice land on the same faces regardless, and the engineering cost is high.

---

## 5. Fallback Behavior Matrix

| Scenario | Behavior |
|----------|----------|
| WebGL unavailable | Skip 3D overlay entirely. Chat message added immediately. Result shown in chat widget only. |
| `prefers-reduced-motion` | Skip 3D overlay. Chat message added immediately. |
| 3D dice disabled by user toggle | Skip overlay. Immediate chat message. |
| `dice-box` init fails | `initError` shown in banner area. Chat message added immediately. |
| `onRollComplete` never fires | Timeout after `DICE_ROLL_TIMEOUT_MS` forces completion. Banner shown, chat message flushed. |
| Server never responds to dice:roll | Existing timeout in pending phase dismisses overlay after `DICE_ROLL_TIMEOUT_MS`. |
| Client joins mid-roll | If `dice:roll` broadcast arrives for a client already in idle with 3D enabled, it enters the full pending → rolling → settled flow. If the client was offline, they see the result in chat history on reconnect. |
| Multiple rapid rolls | Current behavior: new `setPending` while still in settled dismisses previous. Consider a small queue in Phase 2. |

---

## 6. Files to Modify — Summary

| File | Changes |
|------|---------|
| [`packages/shared/src/types/realtime.ts`](packages/shared/src/types/realtime.ts:285) | Add optional `animationSeed` to `DiceRollBroadcast` |
| [`apps/server/src/modules/realtime/realtime.handlers.ts`](apps/server/src/modules/realtime/realtime.handlers.ts:1040) | Include `animationSeed` in broadcast payload |
| [`apps/client/src/stores/dice3dStore.ts`](apps/client/src/stores/dice3dStore.ts) | Add `animationComplete`, `deferredChatMessage`, `pendingResolve` fields + actions |
| [`apps/client/src/components/dice3d/Dice3DOverlay.tsx`](apps/client/src/components/dice3d/Dice3DOverlay.tsx) | Wire `onRollComplete`, gate banner on animation complete, remove double-roll pattern |
| [`apps/client/src/hooks/useSessionSocket.ts`](apps/client/src/hooks/useSessionSocket.ts:366) | Spectator: setPending before resolve; defer chat message when 3D active |
| [`apps/client/src/components/dice3d/dice3d.config.ts`](apps/client/src/components/dice3d/dice3d.config.ts) | Tune scale/physics values if needed |

---

## 7. Implementation Order — Recommended First Slice

```
Phase 1.1  Wire onRollComplete callback
Phase 1.2  Add animationComplete + deferredChatMessage to store
Phase 1.3  Unify spectator path: setPending → roll with @values → settled
Phase 1.4  Gate ResultBanner on animationComplete
Phase 1.5  Defer addChatMessage until animationComplete
Phase 1.6  Remove double-roll for local roller
Phase 1.7  Timeout fallback for onRollComplete
Phase 1.8  Test: two browser tabs, same campaign, verify both see animation + result
```

**Recommended first implementation slice:** Steps 1.1 through 1.4. This is the minimal set that delivers synchronized 3D animation across clients with result gated on dice settling. Steps 1.5-1.7 can follow immediately after as a polish pass.

---

## 8. State Machine — Updated

```mermaid
stateDiagram-v2
    [*] --> idle
    idle --> pending : setPending - notation + resolvePayload
    pending --> rolling : dice-box.roll started
    rolling --> settled : server resolvePayload applied
    settled --> animDone : onRollComplete fires
    animDone --> idle : dismiss timer or user click
    
    note right of pending : Overlay visible, spinner shown
    note right of rolling : dice-box physics running with @values
    note right of settled : Dice settling in physics sim
    note right of animDone : Banner visible, chat message flushed
    
    rolling --> idle : timeout fallback
    settled --> idle : timeout fallback
```

Note: `animDone` is not a new store phase — it is the combination of `phase === 'settled' && animationComplete === true`. The actual store phases remain: `idle | pending | rolling | settled`.
