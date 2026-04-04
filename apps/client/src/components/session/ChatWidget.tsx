// ---------------------------------------------------------------------------
// ChatWidget — bottom-right chatbot-style widget
//
// Behaviour:
//   • Collapsed: small launcher button in bottom-right corner with an unread
//     count badge when messages arrive while closed.
//   • Expanded: 320 × 420 px panel with tab bar, message list, text input,
//     and the dice roller.
//
// Unread tracking is managed by `useChatWidgetStore` (Zustand).
// The widget is self-contained; MapPage simply passes messages + callbacks.
// ---------------------------------------------------------------------------

import { useState, useRef, useEffect, useCallback } from 'react';
import type { ChatTab, SessionChatMessage as ChatMessage } from './types';
import { useChatWidgetStore } from '../../stores/chatWidgetStore';

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function rollDice(sides: number): number {
  return Math.floor(Math.random() * sides) + 1;
}

// ── Message bubble ────────────────────────────────────────────────────────────

/**
 * Renders a single chat message with correct sender identity.
 *
 * `currentUser` is the local user's username (from authStore via MapPage).
 * Messages whose `author` matches `currentUser` are highlighted in primary
 * colour so the player can tell apart their own messages from others'.
 */
function MessageBubble({ msg, currentUser }: { msg: ChatMessage; currentUser: string }) {
  const isSystem = msg.type === 'system';
  const isRoll = msg.type === 'roll';
  // Determine whether this message was sent by the current user.
  // Comparison uses the authoritative `msg.author` (server-supplied username)
  // against the local user's username from authStore.
  const isOwn = !!msg.author && msg.author === currentUser;

  if (isSystem) {
    return (
      <div className="flex justify-center py-0.5">
        <span className="rounded-full bg-[var(--color-surface-alt)] px-3 py-0.5 text-[10px] text-[var(--color-text-muted)]">
          {msg.content}
        </span>
      </div>
    );
  }

  if (isRoll && msg.rollDetails) {
    const { notation, rolls, total, modifier } = msg.rollDetails;
    const modStr = modifier > 0 ? `+${modifier}` : modifier < 0 ? `${modifier}` : '';
    // For single-die rolls show just the total prominently; for multi-die show breakdown.
    const hasMultipleDice = rolls.length > 1;
    return (
      <div className="rounded-md border border-amber-700/40 bg-amber-900/20 px-3 py-2">
        <div className="flex items-center justify-between">
          <span
            className={`text-[10px] font-semibold ${isOwn ? 'text-[var(--color-primary)]' : 'text-amber-400'}`}
          >
            {msg.author}
          </span>
          <span className="text-[10px] text-[var(--color-text-muted)]">{formatTime(msg.timestamp)}</span>
        </div>
        <div className="mt-0.5 flex items-baseline gap-2">
          <span className="text-[10px] text-[var(--color-text-muted)]">🎲 {notation}</span>
          <span className="font-mono text-base font-bold text-amber-400">
            {total}{modStr && <span className="text-[10px] text-amber-400/60">{modStr}</span>}
          </span>
        </div>
        {/* Individual die breakdown — only shown when rolling multiple dice */}
        {hasMultipleDice && (
          <div className="mt-0.5 flex flex-wrap items-center gap-1">
            {rolls.map((r: number, i: number) => (
              <span
                key={i}
                className="rounded bg-[var(--color-surface-alt)] px-1.5 py-0.5 font-mono text-[10px] text-amber-300"
              >
                {r}
              </span>
            ))}
            {modifier !== 0 && (
              <span className="text-[10px] text-[var(--color-text-muted)]">{modStr}</span>
            )}
            <span className="ml-1 text-[10px] text-amber-400/60">= {total - modifier}</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex gap-2 py-0.5">
      <span
        className={`shrink-0 text-[10px] font-semibold ${
          isOwn ? 'text-[var(--color-primary)]' : 'text-amber-400'
        }`}
      >
        {msg.author}
      </span>
      <span className="shrink-0 text-[10px] text-[var(--color-text-muted)]">
        {formatTime(msg.timestamp)}
      </span>
      <span className="text-xs text-[var(--color-text)]">{msg.content}</span>
    </div>
  );
}

// ── Dice roller ───────────────────────────────────────────────────────────────

const DICE_FACES = [4, 6, 8, 10, 12, 20, 100] as const;
type DiceFace = (typeof DICE_FACES)[number];

interface DiceRollerProps {
  onRoll: (notation: string, rolls: number[], total: number, modifier: number) => void;
}

function DiceRoller({ onRoll }: DiceRollerProps) {
  const [count, setCount] = useState(1);
  const [modifier, setModifier] = useState(0);
  const [selectedDie, setSelectedDie] = useState<DiceFace>(20);

  const handleRoll = useCallback(() => {
    const rolls: number[] = [];
    for (let i = 0; i < count; i++) {
      rolls.push(rollDice(selectedDie));
    }
    const sum = rolls.reduce((a, b) => a + b, 0);
    const total = sum + modifier;
    const notation = `${count}d${selectedDie}${modifier > 0 ? `+${modifier}` : modifier < 0 ? modifier : ''}`;
    onRoll(notation, rolls, total, modifier);
  }, [count, modifier, selectedDie, onRoll]);

  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-[var(--color-border)] bg-[var(--color-surface-alt)] px-3 py-1.5">
      {/* Count */}
      <div className="flex items-center gap-1">
        <button
          onClick={() => setCount((c) => Math.max(1, c - 1))}
          className="flex h-5 w-5 items-center justify-center rounded border border-[var(--color-border)] text-xs text-[var(--color-text-muted)] hover:bg-[var(--color-surface)]"
        >
          −
        </button>
        <span className="w-5 text-center text-xs font-semibold">{count}</span>
        <button
          onClick={() => setCount((c) => Math.min(20, c + 1))}
          className="flex h-5 w-5 items-center justify-center rounded border border-[var(--color-border)] text-xs text-[var(--color-text-muted)] hover:bg-[var(--color-surface)]"
        >
          +
        </button>
      </div>

      {/* Dice face buttons */}
      <div className="flex flex-wrap gap-1">
        {DICE_FACES.map((d) => (
          <button
            key={d}
            onClick={() => setSelectedDie(d)}
            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold transition ${
              selectedDie === d
                ? 'bg-[var(--color-primary)] text-white'
                : 'border border-[var(--color-border)] text-[var(--color-text-muted)] hover:border-[var(--color-primary)] hover:text-[var(--color-text)]'
            }`}
          >
            d{d}
          </button>
        ))}
      </div>

      {/* Modifier */}
      <div className="flex items-center gap-1">
        <span className="text-[10px] text-[var(--color-text-muted)]">mod</span>
        <input
          type="number"
          value={modifier}
          onChange={(e) => setModifier(parseInt(e.target.value, 10) || 0)}
          className="h-5 w-12 rounded border border-[var(--color-border)] bg-[var(--color-bg)] px-1 text-center text-[10px] outline-none focus:border-[var(--color-primary)]"
        />
      </div>

      {/* Roll button */}
      <button
        onClick={handleRoll}
        className="ml-auto flex items-center gap-1 rounded-md bg-[var(--color-primary)] px-3 py-1 text-xs font-semibold text-white transition hover:bg-[var(--color-primary-hover)]"
      >
        🎲 Roll {count}d{selectedDie}
        {modifier !== 0 && (modifier > 0 ? `+${modifier}` : modifier)}
      </button>
    </div>
  );
}

// ── Collapsed launcher ────────────────────────────────────────────────────────

function ChatWidgetCollapsed({
  unreadCount,
  onClick,
}: {
  unreadCount: number;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      aria-label={`Open chat${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
      className="relative flex items-center gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-2 shadow-lg transition hover:bg-[var(--color-surface-alt)]"
    >
      <span className="text-lg leading-none">💬</span>
      <span className="text-sm font-medium text-[var(--color-text)]">Chat</span>

      {unreadCount > 0 && (
        <span className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white shadow">
          {unreadCount > 99 ? '99+' : unreadCount}
        </span>
      )}
    </button>
  );
}

// ── Expanded panel ────────────────────────────────────────────────────────────

const TAB_LABELS: Record<ChatTab, string> = {
  chat: 'Chat & Rolls',
  combat: 'Combat',
  rolls: 'Rolls Only',
};

interface ExpandedProps {
  messages: ChatMessage[];
  currentUser: string;
  /** Called when the user sends a text message.  Receives content and the
   *  client-generated pendingId used for optimistic-message reconciliation. */
  onSendMessage?: (content: string, pendingId: string) => void;
  onRoll?: (msg: ChatMessage) => void;
  onClose: () => void;
}

function ChatWidgetExpanded({
  messages,
  currentUser,
  onSendMessage,
  onRoll,
  onClose,
}: ExpandedProps) {
  const [activeTab, setActiveTab] = useState<ChatTab>('chat');
  const [draft, setDraft] = useState('');
  // `localMessages`: optimistic messages created before the server echo arrives.
  // In server-managed mode (onSendMessage provided) the sender immediately sees their
  // message while the echo is in-flight.  When the echo arrives it goes into the
  // `messages` prop; the local copy is de-duped by exact `pendingId` match.
  const [localMessages, setLocalMessages] = useState<ChatMessage[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);
  // Track which message IDs have already had their "not sent" timeout applied,
  // so that re-runs of the timeout effect (triggered by localMessages.length
  // changing when a new message is sent) never re-arm a timer for an already-
  // failed message and never append " (not sent)" a second time.
  const timedOutIdsRef = useRef<Set<string>>(new Set());

  // ── Timeout cleanup for failed optimistic messages ─────────────────────────
  // If a server echo doesn't arrive within 15 s the optimistic copy is marked
  // failed (visual pending indicator removed, message stays but goes dim).
  const OPTIMISTIC_TIMEOUT_MS = 15_000;
  useEffect(() => {
    if (localMessages.length === 0) return;

    const now = Date.now();
    // Only arm timers for messages that have NOT already timed out.
    const pending = localMessages.filter((m) => !timedOutIdsRef.current.has(m.id));
    if (pending.length === 0) return;

    const timers = pending.map((m) => {
      const age = now - new Date(m.timestamp).getTime();
      const remaining = Math.max(0, OPTIMISTIC_TIMEOUT_MS - age);
      return window.setTimeout(() => {
        timedOutIdsRef.current.add(m.id);
        setLocalMessages((prev) =>
          prev.map((lm) =>
            lm.id === m.id ? { ...lm, content: `${lm.content} (not sent)` } : lm,
          ),
        );
      }, remaining);
    });

    return () => timers.forEach((t) => window.clearTimeout(t));
  // We intentionally only re-run when localMessages identity changes — not on
  // every render — so the timeouts are stable until the array changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [localMessages.length]);

  // ── Prune confirmed optimistic messages from local state ───────────────────
  // Once a server echo arrives with a matching `pendingId`, the optimistic
  // local copy is no longer needed.  We purge it from `localMessages` state so
  // the array doesn't grow unboundedly over the course of a session.
  const serverPendingIds = new Set(
    messages.flatMap((m) => (m.pendingId ? [m.pendingId] : [])),
  );
  useEffect(() => {
    if (localMessages.length === 0) return;

    const confirmedPendingIds = localMessages
      .flatMap((m) => (m.pendingId && serverPendingIds.has(m.pendingId) ? [m.pendingId] : []));

    if (confirmedPendingIds.length === 0) return;

    if (import.meta.env.DEV) {
      console.debug('[ChatWidget] pruning confirmed optimistic messages', {
        confirmedPendingIds,
        localPendingIds: localMessages.flatMap((m) => (m.pendingId ? [m.pendingId] : [])),
        serverPendingIds: Array.from(serverPendingIds),
      });
    }

    setLocalMessages((prev) =>
      prev.filter((m) => !m.pendingId || !serverPendingIds.has(m.pendingId)),
    );
  }, [localMessages, serverPendingIds]);

  // Merge external + local messages, de-duplicating optimistic entries.
  //
  // Primary dedup mechanism: `pendingId` exact match.
  // When a server message has the same `pendingId` as a local optimistic copy
  // the local copy is eclipsed.  This is deterministic — no time-window
  // heuristics, no author+content key matching — so identical consecutive
  // messages are handled correctly.
  //
  // Fallback: local messages whose `pendingId` is not present in any server
  // message are kept (they are still in-flight or the timeout hasn't expired).
  const pendingLocal = localMessages.filter(
    (m) => !m.pendingId || !serverPendingIds.has(m.pendingId),
  );
  const allMessages = [...messages, ...pendingLocal].sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime(),
  );

  // Filter by active tab.
  // Chat tab includes roll results so players can see dice rolls inline with chat.
  const visibleMessages = allMessages.filter((m) => {
    if (activeTab === 'chat') return m.type !== 'system'; // chat + rolls combined
    if (activeTab === 'combat') return m.type === 'system';
    if (activeTab === 'rolls') return m.type === 'roll';
    return true;
  });

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [visibleMessages.length]);

  const handleSend = () => {
    const content = draft.trim();
    if (!content) return;

    // Generate a stable correlation ID for this message.  This `pendingId` is
    // stored on the optimistic local copy AND sent to the server so it can be
    // echoed back.  When the echo arrives the dedup logic above finds the
    // matching local copy by pendingId and eclipses it — no heuristics needed.
    const pendingId = crypto.randomUUID();
    const optimisticId = `pending-${pendingId}`;
    const optimisticMsg: ChatMessage = {
      id: optimisticId,
      author: currentUser,
      timestamp: new Date().toISOString(),
      content,
      type: 'ooc',
      pendingId,
    };

    if (onSendMessage) {
      // Server-managed: add optimistic copy; server echo replaces it via pendingId dedup.
      setLocalMessages((prev) => [...prev, optimisticMsg]);
      onSendMessage(content, pendingId);
    } else {
      // Offline / demo mode: local only.
      setLocalMessages((prev) => [...prev, optimisticMsg]);
    }
    setDraft('');
  };

  const handleRoll = useCallback(
    (notation: string, rolls: number[], total: number, modifier: number) => {
      const msg: ChatMessage = {
        id: `pending-roll-${Date.now()}`,
        author: currentUser,
        timestamp: new Date().toISOString(),
        content: `rolled ${notation} = ${total}`,
        type: 'roll',
        rollDetails: { notation, rolls, total, modifier },
      };
      if (onRoll) {
        // Server-managed mode: delegate to the server.
        // Do NOT call setPendingRoll here — the dice:roll broadcast from the
        // server triggers the 3D animation on ALL clients (including the roller)
        // so animation timing is identical everywhere.
        onRoll(msg);
      } else {
        setLocalMessages((prev) => [...prev, msg]);
        setActiveTab('rolls');
      }
    },
    [currentUser, onRoll],
  );

  // Switch away from the combat-log tab when a new roll arrives so the player
  // can see their result in the combined Chat & Rolls tab.
  const rollCount = allMessages.filter((m) => m.type === 'roll').length;
  const prevRollCountRef = useRef(0);
  useEffect(() => {
    if (rollCount > prevRollCountRef.current) {
      if (activeTab === 'combat') {
        setActiveTab('chat');
      }
    }
    prevRollCountRef.current = rollCount;
  // activeTab is intentionally excluded: we only react to new rolls arriving,
  // not to the user manually switching tabs.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rollCount]);

  return (
    <div className="flex w-80 flex-col overflow-hidden rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] shadow-2xl">
      {/* Header */}
      <div className="flex shrink-0 items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-surface-alt)] px-3 py-2">
        <span className="text-sm font-semibold text-[var(--color-text)]">💬 Chat &amp; Dice</span>
        <button
          onClick={onClose}
          aria-label="Minimize chat"
          className="rounded p-0.5 text-lg leading-none text-[var(--color-text-muted)] hover:bg-[var(--color-border)] hover:text-[var(--color-text)]"
          title="Minimize"
        >
          ×
        </button>
      </div>

      {/* Tab bar */}
      <div className="flex shrink-0 border-b border-[var(--color-border)]">
        {(Object.keys(TAB_LABELS) as ChatTab[]).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`flex-1 py-1.5 text-[10px] font-medium transition ${
              activeTab === tab
                ? 'border-b-2 border-[var(--color-primary)] text-[var(--color-primary)]'
                : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
            }`}
          >
            {TAB_LABELS[tab]}
          </button>
        ))}
      </div>

      {/* Messages */}
      <div
        ref={scrollRef}
        className="h-48 overflow-y-auto px-3 py-1.5"
      >
        {visibleMessages.length === 0 ? (
          <p className="py-4 text-center text-[10px] text-[var(--color-text-muted)]">
            {activeTab === 'chat' && 'No messages or rolls yet.'}
            {activeTab === 'combat' && 'No combat log entries yet.'}
            {activeTab === 'rolls' && 'No dice rolls yet.'}
          </p>
        ) : (
          <div className="flex flex-col gap-0.5">
            {visibleMessages.map((msg) => (
              <MessageBubble key={msg.id} msg={msg} currentUser={currentUser} />
            ))}
          </div>
        )}
      </div>

      {/* Text input (Chat tab only) */}
      {activeTab === 'chat' && (
        <div className="flex shrink-0 items-center gap-2 border-t border-[var(--color-border)] px-3 py-1.5">
          <input
            type="text"
            placeholder="Type a message…"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
            className="flex-1 rounded border border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-1 text-xs outline-none placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-primary)]"
          />
          <button
            onClick={handleSend}
            className="rounded-md bg-[var(--color-primary)] px-3 py-1 text-xs font-semibold text-white transition hover:bg-[var(--color-primary-hover)]"
          >
            Send
          </button>
        </div>
      )}

      {/* Dice roller (always visible) */}
      <DiceRoller onRoll={handleRoll} />
    </div>
  );
}

// ── Public ChatWidget ─────────────────────────────────────────────────────────

export interface ChatWidgetProps {
  /** All session messages (from the server / parent state). */
  messages?: ChatMessage[];
  /** Current user's display name. */
  currentUser?: string;
  /**
   * Called when the user sends a text message.
   * Receives the message content and the client-generated `pendingId` for
   * optimistic-message reconciliation.
   */
  onSendMessage?: (content: string, pendingId: string) => void;
  /** Called when the user rolls dice (delegate to server). */
  onRoll?: (msg: ChatMessage) => void;
}

/**
 * Bottom-right chatbot-style widget.
 *
 * • Collapsed: shows a launcher button with an unread badge.
 * • Expanded: renders the full chat panel in a fixed-position popup.
 *
 * Mount once inside MapPage (always rendered), outside the openPanels guard so
 * it is independent from the dock toggle system.
 */
export function ChatWidget({
  messages = [],
  currentUser = 'You',
  onSendMessage,
  onRoll,
}: ChatWidgetProps) {
  const { isOpen, unreadCount, toggle, markAsRead, incrementUnread } = useChatWidgetStore();

  // Track the message count from the last render so we can detect new arrivals
  const prevMessageCountRef = useRef(messages.length);

  // When a new message arrives while the widget is closed, increment unread
  useEffect(() => {
    if (!isOpen && messages.length > prevMessageCountRef.current) {
      const delta = messages.length - prevMessageCountRef.current;
      for (let i = 0; i < delta; i++) {
        incrementUnread();
      }
    }
    prevMessageCountRef.current = messages.length;
  }, [messages.length, isOpen, incrementUnread]);

  // When the widget is opened, clear the unread count
  useEffect(() => {
    if (isOpen) {
      markAsRead();
    }
  }, [isOpen, markAsRead]);

  return (
    <div className="fixed bottom-14 right-4 z-40 flex flex-col items-end gap-2">
      {isOpen && (
        <ChatWidgetExpanded
          messages={messages}
          currentUser={currentUser}
          onSendMessage={onSendMessage}
          onRoll={onRoll}
          onClose={toggle}
        />
      )}

      <ChatWidgetCollapsed unreadCount={unreadCount} onClick={toggle} />
    </div>
  );
}
