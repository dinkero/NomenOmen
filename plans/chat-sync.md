# Reliable Session Chat Synchronization Plan

> Scope: chat text messages and dice rolls within a campaign session.
> Goal: every connected client sees an identical, ordered message log with no duplicates and no lost messages.

---

## 1. Current Architecture Summary

```mermaid
sequenceDiagram
    participant CW as ChatWidget
    participant MP as MapPage
    participant SS as useSessionSocket
    participant Store as sessionStore
    participant Srv as Server
    participant Other as Other Clients

    CW->>CW: optimistic local msg added to localMessages state
    CW->>MP: onSendMessage callback with content string
    MP->>SS: emitChatMessage with content and type
    SS->>Srv: socket.emit chat:message
    Srv->>Srv: uuid + timestamp + username from JWT
    Srv->>Store: io.to campaignRoom emit chat:message
    Srv->>Other: io.to campaignRoom emit chat:message
    Store->>CW: messages prop from sessionStore.chatMessages
    CW->>CW: dedup merges server echo, drops local copy
```

### Key files

| Layer | File | Role |
|-------|------|------|
| UI | [`ChatWidget.tsx`](../apps/client/src/components/session/ChatWidget.tsx) | Renders messages, creates optimistic local copies, calls parent callbacks |
| Wiring | [`MapPage.tsx`](../apps/client/src/pages/MapPage.tsx:422) | Bridges ChatWidget callbacks to socket emit helpers |
| Socket | [`useSessionSocket.ts`](../apps/client/src/hooks/useSessionSocket.ts:280) | Listens for `chat:message` / `dice:roll`, writes to store |
| Store | [`sessionStore.ts`](../apps/client/src/stores/sessionStore.ts:374) | Canonical `chatMessages` array with idempotent `addChatMessage` |
| UI Store | [`chatWidgetStore.ts`](../apps/client/src/stores/chatWidgetStore.ts) | Tracks open/closed and unread count |
| Server | [`realtime.handlers.ts`](../apps/server/src/modules/realtime/realtime.handlers.ts:906) | Validates, stamps, broadcasts `chat:message` / `dice:roll` |

---

## 2. Identified Sync Problems

### 2.1 Fragile Optimistic Dedup (Critical)

[`ChatWidget.tsx:266-278`](../apps/client/src/components/session/ChatWidget.tsx:266) de-duplicates optimistic local messages against server echoes using a heuristic: match on `author|content` key within a 10-second window.

**Failure modes:**
- **Duplicate display**: If the user sends the same text twice within 10 seconds, both optimistic copies match the same server echo key, and the second server echo appears as a third copy.
- **Ghost messages**: If the server echo takes >10 seconds (slow network), the dedup window expires and both the optimistic and server copies appear.
- **No dedup for rolls**: Dice rolls use `onRoll` which does NOT add an optimistic local copy (the `handleRoll` callback delegates to `onRoll` without pushing to `localMessages`), so rolls have no local duplication risk — but also no optimistic display for the sender, creating a perceived latency gap.

### 2.2 Sender Identity Mismatch Risk (Moderate)

- [`ChatWidget.tsx:51`](../apps/client/src/components/session/ChatWidget.tsx:51) compares `msg.author` against `currentUser` (passed as the `username` string from authStore via MapPage).
- [`useSessionSocket.ts:297`](../apps/client/src/hooks/useSessionSocket.ts:297) maps `message.username` from the server broadcast to `author`.
- The server stamps `username` from `socket.data.username` (JWT-decoded at [`realtime.server.ts:79`](../apps/server/src/modules/realtime/realtime.server.ts:79)).
- **Risk**: If the JWT username and the authStore username ever diverge (e.g. stale token after username change), the sender cannot identify their own messages. This is low-probability but should be defended against.

### 2.3 Store Lifecycle / Reset Gaps (Moderate)

- [`sessionStore.reset()`](../apps/client/src/stores/sessionStore.ts:392) clears `chatMessages` to `[]`. This is called on session page unmount.
- [`clearMapState()`](../apps/client/src/stores/sessionStore.ts:383) does NOT clear `chatMessages` — correct, because chat is campaign-scoped.
- **Gap**: On reconnection after a disconnect, `joinRooms()` re-joins the campaign room but there is no server-side chat history replay. Messages sent by other clients during the disconnect are permanently lost for this client.
- **Gap**: `chatWidgetStore` is never reset — `unreadCount` can carry over across campaign sessions if the user navigates away and back without a full page reload.

### 2.4 Room Membership Timing (Low)

- [`emitChatMessage`](../apps/client/src/hooks/useSessionSocket.ts:568) sends `campaignId` from a ref, not from confirmed room membership. If the socket is connected but `campaign:join` hasn't completed yet, the server rejects the message via `assertCampaignMember`, and the client has no feedback — the message is silently lost.

### 2.5 No Server-Side Persistence (Architectural)

- Chat messages are not persisted to the database. The server constructs a `ChatMessage` object in-memory and broadcasts it. There is no chat history table, no replay on reconnect, and no way for a late-joining client to see messages sent before they connected.

---

## 3. Target Behavior Specification

### 3.1 Message Flow — Text

1. User types and hits Send.
2. ChatWidget creates an optimistic `SessionChatMessage` with a `pendingId` (e.g., `pending-<uuid>`) and adds it to component-local `localMessages`.
3. ChatWidget calls `onSendMessage(content, pendingId)` — the pending ID is passed to the server.
4. Server creates authoritative message with server-generated `id`, stamps `username` and `createdAt`, includes the client-supplied `pendingId` in the broadcast payload.
5. Server broadcasts to the campaign room via `io.to()` — **including the sender**.
6. Client `handleChatMessage` in useSessionSocket writes to `sessionStore.addChatMessage`.
7. ChatWidget receives the updated `messages` prop. Dedup logic matches server echo by `pendingId` field (exact match, no time window) and drops the local copy.

### 3.2 Message Flow — Dice Roll

1. User clicks Roll in the DiceRoller.
2. ChatWidget calls `onRoll(msg)` — MapPage extracts the notation and calls `emitDiceRoll(expression)`.
3. Server evaluates the roll authoritatively, constructs a `ChatMessage` + `DiceRollBroadcast`, broadcasts via `io.to()`.
4. Client `handleDiceRoll` writes to sessionStore. No optimistic copy needed for rolls — the 3D overlay provides visual feedback during the round-trip.

### 3.3 Sender Identity

- **Canonical rule**: `msg.author` is always the server-supplied `username` from the JWT. The client never stamps the author on messages that enter the store.
- **Own-message detection**: Compare `msg.author === authStore.username`. Both derive from the same JWT `username` claim, so they are guaranteed consistent within a session.
- Optimistic local messages use `currentUser` (from authStore) as the temporary `author`, which matches after the server echo arrives.

### 3.4 Dedup / Reconciliation

- **Primary mechanism**: `pendingId` field on the server broadcast payload. The client stores a `Set<string>` of pending IDs. When a server echo arrives with a matching `pendingId`, the local copy is removed.
- **Fallback**: `addChatMessage` in sessionStore is already idempotent by `msg.id`. Since optimistic messages use `pending-*` IDs and server messages use UUIDs, there is no ID collision.
- **Timeout cleanup**: If no server echo arrives within 15 seconds, mark the optimistic message as failed (visual indicator) and remove it from `localMessages`.

### 3.5 Room Membership

- `emitChatMessage` should gate on a `campaignJoined` flag in sessionStore (set after `campaign:join` ack or after the first `presence:update` for this campaign).
- If not yet joined, queue the message and flush after join completes — or show a disabled input state.

### 3.6 Store Lifecycle

- `sessionStore.reset()` — already clears `chatMessages`. No change needed.
- `chatWidgetStore` — add a `reset()` action; call it alongside `sessionStore.reset()` on session unmount to zero out `unreadCount` and close the widget.
- On reconnect: if chat persistence is added, request a `chat:history` payload from the server after `campaign:join`. If not yet persisted, accept that messages during disconnect are lost and add a system message noting reconnection.

---

## 4. Implementation Slices

### Slice A — Reliable Dedup via `pendingId` (Recommended First)

**Files to change:**

| File | Change |
|------|--------|
| [`ChatWidget.tsx`](../apps/client/src/components/session/ChatWidget.tsx:307) | Generate `pendingId` as `crypto.randomUUID()`. Pass it to `onSendMessage`. Remove time-window dedup; filter localMessages by checking if any server message carries the same `pendingId`. Add 15s timeout to mark failed. |
| [`types.ts`](../apps/client/src/components/session/types.ts:57) | Add optional `pendingId?: string` to `SessionChatMessage`. |
| [`MapPage.tsx`](../apps/client/src/pages/MapPage.tsx:422) | Update `handleSendChatMessage` to accept and forward `pendingId`. |
| [`useSessionSocket.ts`](../apps/client/src/hooks/useSessionSocket.ts:568) | Update `emitChatMessage` signature to accept `pendingId`. Include it in the socket payload. Map it from `handleChatMessage` broadcast into the `SessionChatMessage`. |
| [`realtime.handlers.ts`](../apps/server/src/modules/realtime/realtime.handlers.ts:906) | Accept optional `pendingId` in `chatMessagePayloadSchema`. Include it in the broadcast `ChatMessage`. |
| Shared types (`@nomenomen/shared`) | Add `pendingId?: string` to `ChatMessagePayload` and `ChatMessage` types. |

### Slice B — chatWidgetStore Reset

| File | Change |
|------|--------|
| [`chatWidgetStore.ts`](../apps/client/src/stores/chatWidgetStore.ts) | Add `reset()` action that sets `isOpen: false, unreadCount: 0`. |
| [`MapPage.tsx`](../apps/client/src/pages/MapPage.tsx) | Call `useChatWidgetStore.getState().reset()` in the cleanup effect alongside `sessionStore.reset()`. |

### Slice C — Reconnect Resilience

| File | Change |
|------|--------|
| [`useSessionSocket.ts`](../apps/client/src/hooks/useSessionSocket.ts:189) | In `handleConnect` / `joinRooms`, inject a system message into `chatMessages`: "Reconnected to session". |
| [`sessionStore.ts`](../apps/client/src/stores/sessionStore.ts) | Add a `campaignJoined` boolean flag. Set true after first `presence:update` for this campaign. Reset on `reset()` and `clearMapState()` where appropriate. |
| [`useSessionSocket.ts`](../apps/client/src/hooks/useSessionSocket.ts:568) | Gate `emitChatMessage` on `campaignJoined` or queue messages. |

### Slice D — Server-Side Chat Persistence (Future)

- Add a `chat_messages` table (campaign_id, map_id, user_id, username, type, content, dice_roll jsonb, pending_id, created_at).
- Persist each message in `chat:message` and `dice:roll` handlers before broadcasting.
- Add a `chat:history` event: on `campaign:join`, server sends last N messages.
- Client `handleChatHistory` hydrates sessionStore, deduplicating against any already-present messages.

---

## 5. Verification Steps

| # | Scenario | Expected | How to verify |
|---|----------|----------|---------------|
| 1 | User A sends a text message | A sees it immediately as optimistic; server echo replaces it. B and C see it once. | Open 3 browser tabs in the same campaign. Send from tab A, confirm single appearance in all tabs. |
| 2 | User sends the same text twice quickly | Both messages appear as separate entries in all clients | Send "hello" twice within 1 second. Verify 2 messages in store, no merge. |
| 3 | Slow network: server echo delayed >5s | Optimistic message stays visible with pending state; on echo it becomes confirmed. If >15s, shows failed. | Throttle network in DevTools, send a message, observe pending state then resolution. |
| 4 | User B sends while User A has widget closed | A sees unread badge increment; opening widget shows the message | Close widget in tab A, send from B, verify badge in A, open and verify message. |
| 5 | Disconnect and reconnect | System message "Reconnected" appears; messages sent during disconnect by others are lost but no duplicates appear | Kill server briefly, restart, verify clean reconnect in client. |
| 6 | Navigate away from session and return | chatMessages and unreadCount are both reset; fresh session starts clean | Navigate to dashboard, return to session, verify empty chat. |
| 7 | Dice roll from User A | All clients see the roll result once; 3D overlay fires for all; no optimistic duplicate | Roll dice from A, verify single roll message in all tabs. |
| 8 | Whisper from A to B | A and B each see exactly one copy; C sees nothing | Send a whisper, verify visibility. |

---

## 6. Dependency Order

```mermaid
graph LR
    A[Slice A: pendingId dedup] --> C[Slice C: Reconnect resilience]
    B[Slice B: chatWidgetStore reset] --> C
    C --> D[Slice D: Server persistence - future]
```

**Recommended implementation order**: B → A → C → D

Slice B is trivial and removes a stale-state bug immediately. Slice A is the core reliability fix. Slice C adds polish. Slice D is a larger effort deferred to a future milestone.
