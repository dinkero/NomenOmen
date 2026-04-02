# Token-Centric Selection/Control & Chatbot-Style Chat Widget

> **Status:** Draft  
> **Supersedes/Extends:** [`session-gameplay-system-redesign.md`](session-gameplay-system-redesign.md) — specifically token selection logic and chat panel behavior  
> **Created:** 2026-04-02

---

## 1 Executive Summary

This specification extends the session-gameplay redesign with two focused subsystems:

1. **Token-Centric Selection/Control Model** — clarifies who can place, control, and interact with tokens; adds controller assignment for "play using" scenarios
2. **Chatbot-Style Chat Widget** — transforms the chat panel from a floating overlay to a collapsible bottom-right widget with unread badge

**New User Requirements:**

| # | Requirement |
|---|-------------|
| R1 | DM must be able to place a player's token even if that player is offline, as long as they are a campaign member with assigned character data |
| R2 | Once a player joins a campaign, DM can place that player's token with all character content/data |
| R3 | Clicking a token should always load that token's character/content into the UI |
| R4 | DM should be able to "play using" a player token or assign control permissions to others |
| R5 | Players switch back to their own character by pressing their own token |
| R6 | Chat should behave like a bottom-right chatbot widget with open/close behavior and unread message count badge when messages arrive while closed |

---

## 2 Gap Analysis Against Current Implementation

### 2.1 Token Placement — Current vs Required

| Aspect | Current State | Required State | Gap |
|--------|---------------|----------------|-----|
| Offline player token placement | DM CAN already place tokens for offline players via [`DmTokenPanel`](../apps/client/src/components/session/DmTokenPanel.tsx:82-96) as long as `characterId` exists | Same | ✅ No gap — requirement already met |
| Token-character linkage | Token has `characterId` FK to characters table | Same | ✅ No gap |
| Player online status check | DM UI shows all campaign members regardless of online status | Same | ✅ No gap |

### 2.2 Token Click → Character Load — Current vs Required

| Aspect | Current State | Required State | Gap |
|--------|---------------|----------------|-----|
| DM clicks token | `handleTokenSelect` sets `selectedTokenId`, `DmTokenEditPanel` shows | Should also load character sheet if token has `characterId` | ⚠️ Gap: token click doesn't auto-open character sheet |
| Player clicks own token | Player's sheet is auto-loaded based on `playerToken?.characterId` | Same | ✅ No gap |
| Player clicks other token | No action — other tokens not selectable | Should show that token's character info in read-only mode | ⚠️ Gap: players cannot inspect other characters via token click |

### 2.3 Token Control Assignment — Current vs Required

| Aspect | Current State | Required State | Gap |
|--------|---------------|----------------|-----|
| DM plays as player token | DM can move any token but cannot "become" that character in UI | DM should be able to activate "play using" mode for any token | ❌ Gap: no controller assignment concept |
| Permission delegation | Not implemented | DM assigns control of a token to another user temporarily | ❌ Gap: no `controllerId` field |
| Player switches to own character | Not implemented | Player clicks own token to switch focus back | ⚠️ Gap: partial — clicking own token doesn't explicitly switch "active character" context |

### 2.4 Chat Widget — Current vs Required

| Aspect | Current State | Required State | Gap |
|--------|---------------|----------------|-----|
| Chat positioning | Floating panel via `FloatingPanel` wrapper, draggable, dismissible | Fixed bottom-right corner widget, non-draggable | ❌ Gap: different UX paradigm |
| Open/close toggle | Panel opens from dock button, click-outside dismisses | Toggle button in bottom-right, click to expand/collapse | ❌ Gap: different interaction model |
| Unread badge | Not implemented | Show unread count badge when chat is closed and new messages arrive | ❌ Gap: no unread tracking state |
| Chat persistence | Messages stored in-memory in MapPage state | Same | ✅ No gap |

---

## 3 Token-Centric Selection/Control Model

### 3.1 Data Model Changes

#### 3.1.1 New Column: `controllerId` on `map_tokens`

```sql
-- Migration: 0006_token_controller.sql
ALTER TABLE map_tokens
ADD COLUMN controller_id UUID REFERENCES users(id) ON DELETE SET NULL;

COMMENT ON COLUMN map_tokens.controller_id IS 
  'User who currently has movement/action control of this token. NULL = owner only (character owner for PC tokens, DM for NPCs).';
```

**TypeScript Schema Update:**

```typescript
// apps/server/src/db/schema/map-tokens.ts
export const mapTokens = pgTable('map_tokens', {
  // ... existing fields ...
  
  /** Optional: user who has been granted control of this token. */
  controllerId: uuid('controller_id').references(() => users.id, {
    onDelete: 'set null',
  }),
});
```

#### 3.1.2 Control Resolution Logic

```typescript
// packages/shared/src/utils/token-control.ts

/**
 * Determines if a user can control (move/act with) a given token.
 *
 * Control hierarchy:
 * 1. DM can always control any token
 * 2. If token.controllerId matches userId, user can control
 * 3. If token.characterId links to a character owned by userId, user can control
 * 4. Otherwise, no control
 */
export function canControlToken(
  token: { characterId?: string | null; controllerId?: string | null },
  userId: string,
  isDm: boolean,
  characterOwnerMap: Record<string, string>, // characterId → ownerUserId
): boolean {
  if (isDm) return true;
  if (token.controllerId === userId) return true;
  if (token.characterId && characterOwnerMap[token.characterId] === userId) return true;
  return false;
}
```

### 3.2 UI Behavior Rules

#### 3.2.1 Token Click Behavior

```mermaid
flowchart TD
    A[User clicks token] --> B{Is token visible to user?}
    B -->|No| Z[No action]
    B -->|Yes| C{User is DM?}
    
    C -->|Yes| D[Select token for editing]
    D --> E{Token has characterId?}
    E -->|Yes| F[Load character sheet in side panel]
    E -->|No| G[Show token property editor only]
    
    C -->|No - Player| H{Is it players own token?}
    H -->|Yes| I[Set as active character context]
    I --> J[Load own character sheet]
    
    H -->|No| K{Token is visible?}
    K -->|Yes| L[Load character sheet read-only]
    K -->|No| Z
```

#### 3.2.2 DM "Play Using" Mode

The DM can temporarily assume the UI perspective of a player character:

1. **Activation:** DM right-clicks a player token → context menu → "Play Using"
2. **Effect:** 
   - UI switches to show that character's sheet as the "active character"
   - All rolls and actions are attributed to that character
   - Chat messages show as that character's name
3. **Deactivation:** DM clicks their own avatar/indicator OR right-clicks → "Stop Playing As"

**State Management:**

```typescript
// apps/client/src/stores/sessionStore.ts (new or extend existing)

interface SessionState {
  /** The character the user is currently "playing as". 
   *  - For players: their assigned character ID
   *  - For DM: null by default, or a character ID if "play using" mode
   */
  activeCharacterId: string | null;
  
  /** Set active character (DM can set any, player only their own) */
  setActiveCharacter: (characterId: string | null) => void;
}
```

#### 3.2.3 Controller Assignment UI

DM can assign control of any token to another connected user:

1. **Access:** DM selects token → token edit panel → "Controller" dropdown
2. **Options:**
   - "Owner Only" (default) — only character owner or DM can move
   - List of connected campaign members — select to assign control
3. **Persistence:** Stored in `map_tokens.controllerId`
4. **Realtime:** Socket event `token:update` broadcasts controller changes

### 3.3 Permission Matrix

| User Role | Token Type | Own Character | Assigned Controller | Can Move | Can See | Can Edit Properties |
|-----------|------------|---------------|---------------------|----------|---------|---------------------|
| DM | Any | N/A | N/A | ✅ | ✅ | ✅ |
| Player | PC Token | Yes | - | ✅ | ✅ | Limited (HP) |
| Player | PC Token | No | Yes | ✅ | ✅ | No |
| Player | PC Token | No | No | ❌ | ✅ (if visible) | No |
| Player | NPC Token | N/A | Yes | ✅ | ✅ | No |
| Player | NPC Token | N/A | No | ❌ | ✅ (if visible) | No |

### 3.4 Server-Side Validation

```typescript
// apps/server/src/modules/realtime/realtime.handlers.ts

// In handleTokenMove:
async function handleTokenMove(socket: AuthenticatedSocket, data: TokenMoveData) {
  const { tokenId, x, y } = data;
  const userId = socket.data.userId;
  const isDm = socket.data.role === 'dm';
  
  // Fetch token
  const token = await getToken(tokenId);
  if (!token) return socket.emit('error', { message: 'Token not found' });
  
  // Permission check
  const characterOwnerMap = await getCharacterOwnerMap(token.mapId);
  if (!canControlToken(token, userId, isDm, characterOwnerMap)) {
    return socket.emit('error', { message: 'Not authorized to move this token' });
  }
  
  // Proceed with move...
}
```

---

## 4 Chatbot-Style Chat Widget

### 4.1 Visual Design

```
                                                    ┌─────────────────────┐
                                                    │ 💬 Chat         ─ × │
                                                    ├─────────────────────┤
                                                    │ [OOC] [IC] [Rolls]  │
                                                    ├─────────────────────┤
                                                    │                     │
                                                    │  Alice: Hello!      │
                                                    │  Bob: Hi there      │
                                                    │  🎲 Alice rolled    │
                                                    │     1d20+5 = 18     │
                                                    │                     │
                                                    ├─────────────────────┤
                                                    │ [Message...] [Send] │
                                                    └─────────────────────┘
                                                                          
  Collapsed state (bottom-right corner):            ┌──────────────────┐
                                                    │   💬 Chat   (3)  │
                                                    └──────────────────┘
```

### 4.2 State Management

```typescript
// apps/client/src/stores/chatWidgetStore.ts

import { create } from 'zustand';

interface ChatWidgetState {
  /** Whether the chat widget is expanded */
  isOpen: boolean;
  /** Count of unread messages (messages received while closed) */
  unreadCount: number;
  /** ID of the last message seen (for calculating unread) */
  lastSeenMessageId: string | null;
  
  /** Toggle widget open/closed */
  toggle: () => void;
  /** Open widget */
  open: () => void;
  /** Close widget */
  close: () => void;
  /** Mark all messages as read (reset unread count) */
  markAsRead: () => void;
  /** Increment unread count (called when message arrives while closed) */
  incrementUnread: () => void;
  /** Set last seen message ID */
  setLastSeen: (messageId: string) => void;
}

export const useChatWidgetStore = create<ChatWidgetState>((set) => ({
  isOpen: false,
  unreadCount: 0,
  lastSeenMessageId: null,
  
  toggle: () => set((s) => {
    if (!s.isOpen) {
      // Opening: reset unread
      return { isOpen: true, unreadCount: 0 };
    }
    return { isOpen: false };
  }),
  open: () => set({ isOpen: true, unreadCount: 0 }),
  close: () => set({ isOpen: false }),
  markAsRead: () => set({ unreadCount: 0 }),
  incrementUnread: () => set((s) => ({ unreadCount: s.unreadCount + 1 })),
  setLastSeen: (messageId) => set({ lastSeenMessageId: messageId }),
}));
```

### 4.3 Component Structure

```typescript
// apps/client/src/components/session/ChatWidget.tsx

interface ChatWidgetProps {
  messages: SessionChatMessage[];
  onSendMessage: (content: string) => void;
  onRoll?: (notation: string) => void;
}

/**
 * Bottom-right chatbot-style widget.
 *
 * Collapsed: small button showing "💬 Chat" with unread badge
 * Expanded: full chat panel with tabs, message list, and input
 */
export function ChatWidget({ messages, onSendMessage, onRoll }: ChatWidgetProps) {
  const { isOpen, unreadCount, toggle, markAsRead } = useChatWidgetStore();
  
  // When a new message arrives while closed, increment unread
  const prevMessageCount = useRef(messages.length);
  useEffect(() => {
    if (!isOpen && messages.length > prevMessageCount.current) {
      const newCount = messages.length - prevMessageCount.current;
      for (let i = 0; i < newCount; i++) {
        useChatWidgetStore.getState().incrementUnread();
      }
    }
    prevMessageCount.current = messages.length;
  }, [messages.length, isOpen]);
  
  // When opened, mark as read
  useEffect(() => {
    if (isOpen) markAsRead();
  }, [isOpen, markAsRead]);
  
  return (
    <div className="fixed bottom-4 right-4 z-30">
      {isOpen ? (
        <ChatWidgetExpanded
          messages={messages}
          onSendMessage={onSendMessage}
          onRoll={onRoll}
          onClose={toggle}
        />
      ) : (
        <ChatWidgetCollapsed
          unreadCount={unreadCount}
          onClick={toggle}
        />
      )}
    </div>
  );
}
```

### 4.4 Collapsed State

```typescript
function ChatWidgetCollapsed({ unreadCount, onClick }: { unreadCount: number; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="relative flex items-center gap-2 rounded-lg bg-[var(--color-surface)] px-4 py-2 shadow-lg border border-[var(--color-border)] hover:bg-[var(--color-surface-alt)] transition"
    >
      <span className="text-lg">💬</span>
      <span className="text-sm font-medium">Chat</span>
      {unreadCount > 0 && (
        <span className="absolute -top-2 -right-2 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white">
          {unreadCount > 99 ? '99+' : unreadCount}
        </span>
      )}
    </button>
  );
}
```

### 4.5 Expanded State

```typescript
function ChatWidgetExpanded({
  messages,
  onSendMessage,
  onRoll,
  onClose,
}: {
  messages: SessionChatMessage[];
  onSendMessage: (content: string) => void;
  onRoll?: (notation: string) => void;
  onClose: () => void;
}) {
  const [activeTab, setActiveTab] = useState<ChatTab>('all');
  const [input, setInput] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  
  // Auto-scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);
  
  const handleSend = () => {
    const trimmed = input.trim();
    if (!trimmed) return;
    
    // Check for dice notation
    if (trimmed.match(/^\d+d\d+/i) && onRoll) {
      onRoll(trimmed);
    } else {
      onSendMessage(trimmed);
    }
    setInput('');
  };
  
  const filteredMessages = messages.filter((m) => {
    if (activeTab === 'all') return true;
    if (activeTab === 'ooc') return m.type === 'ooc';
    if (activeTab === 'ic') return m.type === 'ic';
    if (activeTab === 'rolls') return m.type === 'roll';
    return true;
  });
  
  return (
    <div className="w-80 h-96 flex flex-col rounded-lg bg-[var(--color-surface)] shadow-xl border border-[var(--color-border)] overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-[var(--color-border)] bg-[var(--color-surface-alt)]">
        <span className="text-sm font-semibold">💬 Chat</span>
        <div className="flex gap-1">
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-[var(--color-border)]"
            title="Minimize"
          >
            ─
          </button>
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-[var(--color-border)]"
            title="Close"
          >
            ×
          </button>
        </div>
      </div>
      
      {/* Tabs */}
      <div className="flex border-b border-[var(--color-border)]">
        {(['all', 'ooc', 'ic', 'rolls'] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`flex-1 py-1.5 text-xs font-medium transition ${
              activeTab === tab
                ? 'text-[var(--color-primary)] border-b-2 border-[var(--color-primary)]'
                : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
            }`}
          >
            {tab === 'all' ? 'All' : tab === 'ooc' ? 'OOC' : tab === 'ic' ? 'IC' : 'Rolls'}
          </button>
        ))}
      </div>
      
      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {filteredMessages.map((msg) => (
          <MessageBubble key={msg.id} msg={msg} />
        ))}
        <div ref={messagesEndRef} />
      </div>
      
      {/* Input */}
      <div className="flex gap-2 p-2 border-t border-[var(--color-border)]">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleSend()}
          placeholder="Message or dice (2d6+3)..."
          className="flex-1 rounded border border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-1 text-sm outline-none focus:border-[var(--color-primary)]"
        />
        <button
          onClick={handleSend}
          className="rounded bg-[var(--color-primary)] px-3 py-1 text-sm font-medium text-white hover:opacity-90"
        >
          Send
        </button>
      </div>
    </div>
  );
}
```

### 4.6 Integration with MapPage

Replace the current floating ChatPanel with the new ChatWidget:

```typescript
// apps/client/src/pages/MapPage.tsx

// Remove ChatPanel from floating panels section
// Add ChatWidget at the end of the component, outside other panel logic

return (
  <div className="relative h-screen w-screen overflow-hidden">
    <MapCanvas ... />
    
    {/* ... other overlays ... */}
    
    {/* Chat Widget — bottom-right corner, always present */}
    <ChatWidget
      messages={chatMessages}
      onSendMessage={handleSendChatMessage}
      onRoll={handleChatRoll}
    />
  </div>
);
```

---

## 5 Implementation Phases

### Phase A: Token Controller Assignment (Data Model)

- [ ] Create migration `0006_token_controller.sql` adding `controller_id` column
- [ ] Update [`map-tokens.ts`](../apps/server/src/db/schema/map-tokens.ts) schema
- [ ] Update shared types to include `controllerId`
- [ ] Add `canControlToken` utility function
- [ ] Update server-side token move validation

**Acceptance Criteria:**
- Database column exists
- DM can assign controller via API
- Only authorized users can move assigned tokens

### Phase B: Token Click → Character Sheet Loading

- [ ] Modify [`handleTokenSelect`](../apps/client/src/pages/MapPage.tsx:702) to also set `selectedPartyMemberId` when token has `characterId`
- [ ] DM token click opens both edit panel AND loads character sheet
- [ ] Player token click on visible other tokens shows read-only character sheet
- [ ] Add "read-only" mode to character sheet component

**Acceptance Criteria:**
- Clicking any token with a character loads that character's sheet
- Players see read-only sheets for other characters
- DM sees editable sheets

### Phase C: DM "Play Using" Mode

- [ ] Add `activeCharacterId` to session state/store
- [ ] Add context menu on tokens (right-click) with "Play Using" option
- [ ] Implement UI indicator showing current "playing as" state
- [ ] Update chat message attribution to use active character name
- [ ] Add "Stop Playing As" action to return to default DM state

**Acceptance Criteria:**
- DM can right-click token → Play Using
- UI shows which character DM is "playing as"
- Chat messages attributed to that character
- DM can exit mode

### Phase D: Chatbot-Style Chat Widget

- [ ] Create `useChatWidgetStore` for open/close/unread state
- [ ] Create `ChatWidgetCollapsed` component
- [ ] Create `ChatWidgetExpanded` component (refactor from existing `ChatPanel`)
- [ ] Add unread badge logic
- [ ] Replace `ChatPanel` with `ChatWidget` in `MapPage`
- [ ] Remove chat from floating panel system / dock buttons

**Acceptance Criteria:**
- Chat widget fixed to bottom-right corner
- Collapsed by default, click to expand
- Unread badge shows count when closed and messages arrive
- All existing chat functionality preserved

### Phase E: Controller Assignment UI

- [ ] Add "Controller" dropdown to `DmTokenEditPanel`
- [ ] Populate with connected campaign members
- [ ] Wire to token update mutation
- [ ] Broadcast `token:update` with new `controllerId`
- [ ] Update TokenLayer to reflect control permissions in cursor/interactions

**Acceptance Criteria:**
- DM can select controller from dropdown
- Selected user gains move permission for that token
- Visual feedback that token is "controlled by" another user

---

## 6 File Changes Summary

### New Files

| File | Purpose |
|------|---------|
| `apps/server/src/db/migrations/0006_token_controller.sql` | Add `controller_id` column |
| `apps/client/src/stores/chatWidgetStore.ts` | Chat widget open/close/unread state |
| `apps/client/src/components/session/ChatWidget.tsx` | Chatbot-style widget component |
| `packages/shared/src/utils/token-control.ts` | `canControlToken` permission logic |

### Modified Files

| File | Changes |
|------|---------|
| [`apps/server/src/db/schema/map-tokens.ts`](../apps/server/src/db/schema/map-tokens.ts) | Add `controllerId` column |
| [`apps/server/src/modules/realtime/realtime.handlers.ts`](../apps/server/src/modules/realtime/realtime.handlers.ts) | Add control permission validation |
| [`apps/client/src/pages/MapPage.tsx`](../apps/client/src/pages/MapPage.tsx) | Replace ChatPanel with ChatWidget, update token select logic |
| [`apps/client/src/components/session/DmTokenEditPanel.tsx`](../apps/client/src/components/session/DmTokenEditPanel.tsx) | Add controller assignment dropdown |
| [`apps/client/src/components/session/types.ts`](../apps/client/src/components/session/types.ts) | Add `controllerId` to token types |
| [`apps/client/src/components/map/TokenLayer.ts`](../apps/client/src/components/map/TokenLayer.ts) | Update control permission checks |
| [`apps/client/src/components/character/CharacterSheet.tsx`](../apps/client/src/components/character/CharacterSheet.tsx) | Add read-only mode support |

### Deleted Files

| File | Reason |
|------|--------|
| (none — `ChatPanel.tsx` will be refactored into `ChatWidget.tsx`) | |

---

## 7 Recommended First Implementation Slice

**Start with Phase D: Chatbot-Style Chat Widget**

This phase is self-contained, has no data model changes, and delivers immediate UX improvement. It can be implemented and tested independently of the token control features.

**Specific first tasks:**

1. Create `chatWidgetStore.ts` with open/close/unread state
2. Create `ChatWidget.tsx` with collapsed and expanded states
3. Move message rendering logic from `ChatPanel.tsx` to `ChatWidgetExpanded`
4. Update `MapPage.tsx` to use `ChatWidget` instead of dock-based `ChatPanel`
5. Test unread badge increments when closed and messages arrive
6. Test chat functionality is preserved (send message, receive message, dice rolls)

**Scope:** 3 new files, 1 major file modification, ~300 lines of code

After Phase D is complete, proceed to Phase A (data model) and Phase B (token click behavior) which form the foundation for the "play using" feature.

---

## 8 Relationship to Existing Plan

This specification **supersedes** the following sections of [`session-gameplay-system-redesign.md`](session-gameplay-system-redesign.md):

- **Section 3.3 Panel Behaviors** — Chat panel behavior is now defined differently (widget vs floating panel)
- **Section 4.8 Chat Integration Fix** — Chat UX is redesigned here

This specification **extends** the existing plan with:

- Token controller assignment (new data model concept)
- Token click → character sheet loading behavior rules
- DM "play using" mode
- Detailed chat widget implementation

All other aspects of `session-gameplay-system-redesign.md` remain valid and should be implemented according to that document's phasing, with the token/chat changes from this document integrated at the appropriate phases.
