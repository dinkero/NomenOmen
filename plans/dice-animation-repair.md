# Dice Animation/Result Flow — Repair Spec

> **Status:** Implementation handoff  
> **Scope:** Fix the dice roll lifecycle so that only one animation plays, only the roller sees it, and the server broadcasts the roller's final result to all players.

---

## 1. Required Target Behavior

1. **Single animation** — When a player rolls dice, exactly one 3D dice animation plays. No triple-roll or re-trigger.
2. **Roller-only animation** — Only the rolling player's client shows the 3D overlay. All other players never see any 3D animation.
3. **Roller notifies server after animation** — When the roller's animation completes, the roller's client sends a new `dice:result` event to the server containing the final result.
4. **Server broadcasts to everyone** — The server receives `dice:result` and broadcasts the authoritative chat message to all players in the campaign room, so every player's chat shows the same result.
5. **Chat consistency** — The chat message every player sees must match the dice result the roller actually saw in the banner.

---

## 2. Current Architecture and Root-Cause Analysis

### 2.1 Current Flow Diagram

```mermaid
sequenceDiagram
    participant R as Roller Client
    participant S as Server
    participant O as Other Clients

    R->>S: dice:roll - expression e.g. 1d20+5
    S->>S: rollDice on server - generates result
    S->>R: dice:roll broadcast - message + roll + animationSeed
    S->>O: dice:roll broadcast - message + roll + animationSeed
    R->>R: handleDiceRoll: setPending + resolve with server result
    R->>R: Dice3DOverlay settled effect: plays dice-box animation
    R->>R: onRollComplete: setAnimationComplete=true
    R->>R: deferred chat flush: adds message to sessionStore
    O->>O: handleDiceRoll: adds chat message immediately
```

### 2.2 Identified Problems

| # | Problem | Root Cause | Location |
|---|---------|------------|----------|
| 1 | **Triple animation** | The `settled` effect in `Dice3DOverlay` depends on `[phase, resolvedRoll, isEnabled, ensureInitialized, setRolling]`. When `resolve()` fires and the store updates both `resolvedRoll` AND `phase` to `settled`, React may batch these or not, potentially causing multiple effect triggers. The `rollingInProgressRef` guard helps but has edge cases where it gets reset prematurely - e.g. via the `phase === 'idle'` cleanup or the effect cleanup function. | [`Dice3DOverlay.tsx:293-363`](apps/client/src/components/dice3d/Dice3DOverlay.tsx:293) |
| 2 | **Server rolls, not client** | The server generates the dice result in `rollDice()` and broadcasts it to everyone simultaneously. The roller's animation is purely cosmetic - the physics face-up values are ignored. This means the result the roller _sees_ on the dice may differ from the number in the banner/chat. | [`realtime.handlers.ts:1047`](apps/server/src/modules/realtime/realtime.handlers.ts:1047) |
| 3 | **Spectators get result before roller** | Spectators receive the chat message immediately when `dice:roll` arrives. The roller sees the same result but delayed until animation completes. This is backwards from the desired flow where the roller should be the source of truth. | [`useSessionSocket.ts:429-432`](apps/client/src/hooks/useSessionSocket.ts:429) |
| 4 | **No roller→server result report** | There is no event for the roller to tell the server the animation is done and what result to broadcast. The server just broadcasts to everyone at once. | N/A - missing feature |

### 2.3 Architectural Mismatch Summary

The **current** architecture is: _Server rolls dice → broadcasts result to everyone simultaneously → roller plays cosmetic animation that doesn't match the result._

The **required** architecture is: _Roller requests roll → roller plays animation locally → roller reports result to server → server broadcasts that result to everyone else._

---

## 3. Target Flow

```mermaid
sequenceDiagram
    participant R as Roller Client
    participant S as Server
    participant O as Other Clients

    R->>S: dice:roll - expression
    S->>S: rollDice - generates authoritative result
    S->>R: dice:roll_ack - roll result sent ONLY to roller
    Note over R: Store enters pending→settled
    R->>R: Dice3DOverlay plays single animation
    R->>R: Banner shows server-authoritative total
    R->>R: onRollComplete fires
    R->>S: dice:result - messageId confirming completion
    S->>S: Build chat message from stored roll
    S->>R: dice:roll_chat - chat message to roller
    S->>O: dice:roll_chat - chat message to spectators
    Note over R,O: All players see same result in chat
```

### 3.1 Key Design Decisions

- **Server still rolls the dice** — The server remains the source of randomness. This prevents cheating. The roller sees the server result in the banner, not the physics face-up values. This is the existing correct behavior.
- **Two-phase broadcast** — Phase 1: server sends result only to the roller's socket. Phase 2: after the roller confirms animation complete, server broadcasts the chat message to everyone.
- **Timeout safety** — If the roller never sends `dice:result` within N seconds, the server auto-broadcasts anyway so the game isn't stuck.

---

## 4. Event Contract Changes

### 4.1 New/Modified Events

#### `dice:roll` — Client → Server — UNCHANGED
```typescript
// Payload unchanged
interface DiceRollPayload {
  campaignId: string;
  mapId: string | null;
  expression: string;
}
```

#### `dice:roll_ack` — Server → Client — NEW
Sent **only to the roller's socket**, not broadcast to the room.

```typescript
interface DiceRollAckPayload {
  /** Server-generated message ID for later correlation */
  messageId: string;
  /** The authoritative roll result */
  roll: DiceRollResult;
  /** The roller's username from JWT */
  rollerUsername: string;
  /** Campaign context for the pending result */
  campaignId: string;
  /** Animation seed for reproducible trajectory - reserved for future use */
  animationSeed: number;
}
```

#### `dice:result` — Client → Server — NEW
Sent by the roller's client after animation completes.

```typescript
interface DiceResultPayload {
  /** The messageId from the dice:roll_ack — server correlates this to the pending roll */
  messageId: string;
  /** Campaign context */
  campaignId: string;
}
```

#### `dice:roll_chat` — Server → Client — NEW
Broadcast to the **entire campaign room** after the roller confirms or timeout fires.

```typescript
// This is exactly the existing DiceRollBroadcast shape
interface DiceRollChatBroadcast {
  message: ChatMessage;
  roll: DiceRollResult;
}
```

#### `dice:roll` — Server → Client — REMOVED
The current `dice:roll` broadcast to the entire room is replaced by the two-phase `dice:roll_ack` + `dice:roll_chat` pair.

### 4.2 WS_EVENTS Additions

```typescript
// Add to packages/shared/src/types/realtime.ts WS_EVENTS:
DICE_ROLL_ACK: 'dice:roll_ack',
DICE_RESULT: 'dice:result',
DICE_ROLL_CHAT: 'dice:roll_chat',
```

### 4.3 Zod Schema Additions

Add to [`packages/shared/src/schemas/realtime.ts`](packages/shared/src/schemas) or wherever `diceRollPayloadSchema` lives:

```typescript
export const diceResultPayloadSchema = z.object({
  messageId: z.string().uuid(),
  campaignId: z.string().uuid(),
});
```

---

## 5. Server Changes

**File:** [`apps/server/src/modules/realtime/realtime.handlers.ts`](apps/server/src/modules/realtime/realtime.handlers.ts)

### 5.1 Pending-Roll Store

Add an in-memory map to hold pending rolls awaiting confirmation:

```typescript
// At module scope or in a separate file
const pendingRolls = new Map<string, {
  message: ChatMessage;
  roll: DiceRollResult;
  campaignId: string;
  timer: ReturnType<typeof setTimeout>;
}>();

const DICE_RESULT_TIMEOUT_MS = 15_000; // 15s safety timeout
```

### 5.2 Modified `dice:roll` Handler

Instead of broadcasting `dice:roll` to the entire campaign room:

1. Call `rollDice(expression)` as before.
2. Build the `ChatMessage` as before.
3. Store the pending roll in `pendingRolls` keyed by `message.id`.
4. Set a timeout — if `dice:result` never arrives, auto-flush.
5. Emit `dice:roll_ack` **only to the roller's socket** — `socket.emit()`, not `io.to(room).emit()`.

### 5.3 New `dice:result` Handler

```typescript
socket.on(EV.DICE_RESULT, (payload) => {
  guard(socket, async () => {
    const data = diceResultPayloadSchema.parse(payload);
    await assertCampaignMember(userId, data.campaignId);

    const pending = pendingRolls.get(data.messageId);
    if (!pending) return; // Already flushed by timeout or duplicate

    clearTimeout(pending.timer);
    pendingRolls.delete(data.messageId);

    // Broadcast the chat message to everyone in the campaign room
    io.to(campaignRoom(data.campaignId)).emit(EV.DICE_ROLL_CHAT, {
      message: pending.message,
      roll: pending.roll,
    });
  });
});
```

### 5.4 Timeout Auto-Flush

```typescript
const timer = setTimeout(() => {
  const pending = pendingRolls.get(messageId);
  if (!pending) return;
  pendingRolls.delete(messageId);

  io.to(campaignRoom(pending.campaignId)).emit(EV.DICE_ROLL_CHAT, {
    message: pending.message,
    roll: pending.roll,
  });
}, DICE_RESULT_TIMEOUT_MS);
```

---

## 6. Client Store Changes

**File:** [`apps/client/src/stores/dice3dStore.ts`](apps/client/src/stores/dice3dStore.ts)

### 6.1 Changes Summary

| Change | Details |
|--------|---------|
| Add `pendingMessageId` field | Stores the `messageId` from `dice:roll_ack` so the client can send it back in `dice:result` |
| Simplify `resolve()` | No longer takes a deferred chat message — chat is handled by the server broadcast after confirmation |
| Remove `deferredChatMessage` field | No longer needed — the server broadcasts to everyone after confirmation |
| Keep `resolvedRoll` and `animationComplete` | These still gate the banner display |
| Add `markConfirmed()` action | Called after emitting `dice:result` to the server |

### 6.2 Updated State Shape

```typescript
interface Dice3DState {
  isEnabled: boolean;
  phase: AnimationPhase; // 'idle' | 'pending' | 'rolling' | 'settled'
  pendingNotation: string | null;
  resolvedRoll: Dice3DRollResult | null;
  pendingMessageId: string | null;  // NEW
  animationComplete: boolean;
  // REMOVED: deferredChatMessage

  setEnabled(enabled: boolean): void;
  setPending(notation: string): void;
  setRolling(): void;
  resolve(roll: Dice3DRollResult, messageId: string): void; // CHANGED signature
  resolveFromPhysics(physicsGroups: PhysicsRollGroup[]): void;
  setAnimationComplete(): void;
  dismiss(): void;
}
```

---

## 7. Client Socket Changes

**File:** [`apps/client/src/hooks/useSessionSocket.ts`](apps/client/src/hooks/useSessionSocket.ts)

### 7.1 Replace `handleDiceRoll` with Two Handlers

#### `handleDiceRollAck` — roller receives private ack

```typescript
const handleDiceRollAck = (payload: DiceRollAckPayload) => {
  const dice3dState = useDice3DStore.getState();

  if (dice3dState.isEnabled) {
    // Enter pending→settled, store the server result for the banner
    const resolvePayload = {
      expression: payload.roll.expression,
      dice: payload.roll.dice,
      modifier: payload.roll.modifier,
      total: payload.roll.total,
      rollerName: payload.rollerUsername,
    };

    dice3dState.setPending(payload.roll.expression);
    dice3dState.resolve(resolvePayload, payload.messageId);
    // Dice3DOverlay settled effect will play the animation
    // onRollComplete → animationComplete → trigger dice:result emit
  } else {
    // 3D disabled: immediately confirm to server
    socket.emit('dice:result', {
      messageId: payload.messageId,
      campaignId: payload.campaignId,
    });
  }
};
```

#### `handleDiceRollChat` — everyone receives chat broadcast

```typescript
const handleDiceRollChat = (payload: DiceRollChatBroadcast) => {
  const { message, roll } = payload;
  const rolls = roll.dice.flatMap((g) => g.results);

  const msg: SessionChatMessage = {
    id: message.id,
    author: message.username,
    timestamp: message.createdAt,
    content: message.content,
    type: 'roll',
    rollDetails: {
      notation: roll.expression,
      rolls,
      total: roll.total,
      modifier: roll.modifier,
    },
  };

  useSessionStore.getState().addChatMessage(msg);
};
```

### 7.2 Replace Deferred Chat Flush with dice:result Emit

Remove the existing `useDice3DStore.subscribe` effect that flushes `deferredChatMessage`. Replace with:

```typescript
useEffect(() => {
  const unsub = useDice3DStore.subscribe((state, prevState) => {
    if (state.animationComplete && !prevState.animationComplete && state.pendingMessageId) {
      // Animation finished — notify server to broadcast to everyone
      const socket = socketRef.current;
      if (socket?.connected) {
        socket.emit('dice:result', {
          messageId: state.pendingMessageId,
          campaignId: campaignIdRef.current,
        });
      }
    }
  });
  return unsub;
}, []);
```

### 7.3 Event Registration

```typescript
// Remove:
socket.on('dice:roll', handleDiceRoll);
// Add:
socket.on('dice:roll_ack', handleDiceRollAck);
socket.on('dice:roll_chat', handleDiceRollChat);
```

---

## 8. Overlay Changes

**File:** [`apps/client/src/components/dice3d/Dice3DOverlay.tsx`](apps/client/src/components/dice3d/Dice3DOverlay.tsx)

### 8.1 Fix Triple-Animation Bug

The `settled` effect at [line 293](apps/client/src/components/dice3d/Dice3DOverlay.tsx:293) fires on `[phase, resolvedRoll, isEnabled, ensureInitialized, setRolling]`. The fix:

1. **Remove `resolvedRoll` from the dependency array** — the effect should trigger only on `phase` transitioning to `settled`, not on every resolvedRoll reference change.
2. **Use a `resolvedRollRef`** — read resolvedRoll from a ref inside the effect so it doesn't need to be a dependency.
3. **Strengthen the `rollingInProgressRef` guard** — only reset it in the dismiss path, not in the `phase === 'idle'` effect.

```typescript
const resolvedRollRef = useRef(resolvedRoll);
useEffect(() => { resolvedRollRef.current = resolvedRoll; }, [resolvedRoll]);

useEffect(() => {
  if (phase !== 'settled' || !isEnabled) return;
  const roll = resolvedRollRef.current;
  if (!roll) return;

  if (rollingInProgressRef.current) return;
  rollingInProgressRef.current = true;

  // ... rest of animation logic unchanged
}, [phase, isEnabled, ensureInitialized, setRolling]);
```

### 8.2 No Other Overlay Changes Required

The banner display logic, dismiss timer, and keyboard handler remain unchanged. The overlay already correctly shows the server-authoritative result from `resolvedRoll`.

---

## 9. Shared Package Changes

**File:** [`packages/shared/src/types/realtime.ts`](packages/shared/src/types/realtime.ts)

1. Add `DiceRollAckPayload`, `DiceResultPayload`, and `DiceRollChatBroadcast` interfaces.
2. Add `DICE_ROLL_ACK`, `DICE_RESULT`, `DICE_ROLL_CHAT` to `WS_EVENTS`.
3. Add these events to `ServerToClientEvents` and `ClientToServerEvents` type maps.
4. Add `diceResultPayloadSchema` Zod schema.

---

## 10. Phased Implementation Plan

### Phase 1 — Fix Triple Animation — Overlay Only

**Goal:** Eliminate the triple-roll bug without changing the event protocol.  
**Files:** [`Dice3DOverlay.tsx`](apps/client/src/components/dice3d/Dice3DOverlay.tsx)  
**Changes:**
- Move `resolvedRoll` out of the settled effect dependency array, use a ref instead.
- Strengthen the `rollingInProgressRef` guard — only clear on dismiss, not on idle transition.
- Add a `hasAnimatedRef` keyed by `resolvedRoll?.expression + resolvedRoll?.total` to reject duplicate fires.

**Verification:** Roll dice multiple times; confirm exactly one animation per roll.

### Phase 2 — Two-Phase Protocol — Server + Shared

**Goal:** Server sends result privately to roller, waits for confirmation, then broadcasts chat.  
**Files:** [`realtime.handlers.ts`](apps/server/src/modules/realtime/realtime.handlers.ts), [`packages/shared/src/types/realtime.ts`](packages/shared/src/types/realtime.ts), shared schemas  
**Changes:**
- Add `dice:roll_ack`, `dice:result`, `dice:roll_chat` events.
- Modify `dice:roll` handler to send ack to roller only, store pending roll.
- Add `dice:result` handler to flush pending roll to campaign room.
- Add 15s timeout auto-flush safety net.
- Add Zod schema for `dice:result` payload.

**Verification:** Server logs show ack sent to single socket, then broadcast after result received or timeout.

### Phase 3 — Client Integration — Socket Hook + Store

**Goal:** Wire the new protocol into the client.  
**Files:** [`useSessionSocket.ts`](apps/client/src/hooks/useSessionSocket.ts), [`dice3dStore.ts`](apps/client/src/stores/dice3dStore.ts)  
**Changes:**
- Replace `handleDiceRoll` with `handleDiceRollAck` + `handleDiceRollChat`.
- Remove `deferredChatMessage` from store; add `pendingMessageId`.
- Change deferred-flush subscription to emit `dice:result` on animationComplete.
- Update `resolve()` signature to accept `messageId` instead of `deferredMsg`.

**Verification:** Two-player test — roller sees animation then banner; spectator sees chat message only after roller's animation completes; both see identical result values.

---

## 11. Files Modified Summary

| File | Phase | Change Type |
|------|-------|-------------|
| [`apps/client/src/components/dice3d/Dice3DOverlay.tsx`](apps/client/src/components/dice3d/Dice3DOverlay.tsx) | 1 | Fix settled effect deps, strengthen animation guard |
| [`packages/shared/src/types/realtime.ts`](packages/shared/src/types/realtime.ts) | 2 | Add 3 new event types, payload interfaces, WS_EVENTS entries |
| [`packages/shared/src/schemas/realtime.ts`](packages/shared/src/schemas) | 2 | Add `diceResultPayloadSchema` |
| [`apps/server/src/modules/realtime/realtime.handlers.ts`](apps/server/src/modules/realtime/realtime.handlers.ts) | 2 | Modify dice:roll handler, add dice:result handler, pending-roll store |
| [`apps/client/src/stores/dice3dStore.ts`](apps/client/src/stores/dice3dStore.ts) | 3 | Remove deferredChatMessage, add pendingMessageId, update resolve signature |
| [`apps/client/src/hooks/useSessionSocket.ts`](apps/client/src/hooks/useSessionSocket.ts) | 3 | Replace handleDiceRoll with two handlers, emit dice:result on animation complete |

---

## 12. Recommended First Slice

**Start with Phase 1** — the triple-animation fix is isolated to a single file, has zero protocol risk, and immediately improves UX. It can ship independently and be verified without any server changes. Phases 2 and 3 should be implemented together as they form a coupled protocol change.
