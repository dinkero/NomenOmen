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
import { useDice3DStore } from '../../stores/dice3dStore';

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

function MessageBubble({ msg }: { msg: ChatMessage }) {
  const isSystem = msg.type === 'system';
  const isRoll = msg.type === 'roll';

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
    return (
      <div className="rounded-md border border-amber-700/40 bg-amber-900/20 px-3 py-2">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-semibold text-amber-400">{msg.author}</span>
          <span className="text-[10px] text-[var(--color-text-muted)]">{formatTime(msg.timestamp)}</span>
        </div>
        <div className="mt-0.5 text-xs text-[var(--color-text)]">
          🎲 <span className="font-mono font-semibold">{notation}</span>
        </div>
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
            <span className="text-[10px] text-[var(--color-text-muted)]">
              {modifier > 0 ? `+${modifier}` : modifier}
            </span>
          )}
          <span className="ml-1 text-sm font-bold text-amber-400">= {total}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex gap-2 py-0.5">
      <span className="shrink-0 text-[10px] font-semibold text-[var(--color-primary)]">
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
  onSendMessage?: (content: string) => void;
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
  const [localMessages, setLocalMessages] = useState<ChatMessage[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const dice3dEnabled = useDice3DStore((s) => s.isEnabled);
  const setPendingRoll = useDice3DStore((s) => s.setPending);

  // Merge external + local messages
  const allMessages = [...messages, ...localMessages].sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime(),
  );

  // Filter by active tab.
  // Chat tab now includes roll results so players can see dice rolls inline with chat.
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

    if (onSendMessage) {
      onSendMessage(content);
    } else {
      const msg: ChatMessage = {
        id: `local-${Date.now()}`,
        author: currentUser,
        timestamp: new Date().toISOString(),
        content,
        type: 'ooc',
      };
      setLocalMessages((prev) => [...prev, msg]);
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
        // Server-managed mode: delegate; result arrives via the `messages` prop.
        // Also signal the 3D dice overlay to start tumbling (if enabled).
        if (dice3dEnabled) {
          setPendingRoll(notation);
        }
        onRoll(msg);
      } else {
        setLocalMessages((prev) => [...prev, msg]);
        setActiveTab('rolls');
      }
    },
    [currentUser, onRoll, dice3dEnabled, setPendingRoll],
  );

  // Auto-open the widget (switch to chat tab) when a new roll arrives
  // so the player sees their result inline without manually opening the widget.
  // Rolls now appear directly in the "Chat & Rolls" (chat) tab.
  const prevRollCountRef = useRef(0);
  useEffect(() => {
    const rollCount = allMessages.filter((m) => m.type === 'roll').length;
    if (rollCount > prevRollCountRef.current) {
      // Stay on current tab — rolls are visible in both 'chat' and 'rolls' tabs
      // so there's no need to force-switch away from chat.
      if (activeTab === 'combat') {
        setActiveTab('chat'); // Switch away from combat-only log if needed
      }
    }
    prevRollCountRef.current = rollCount;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allMessages.filter((m) => m.type === 'roll').length]);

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
              <MessageBubble key={msg.id} msg={msg} />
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
  /** Called when the user sends a text message. */
  onSendMessage?: (content: string) => void;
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
