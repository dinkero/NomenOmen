// ---------------------------------------------------------------------------
// ChatPanel — bottom panel: chat / combat log / roll history + dice roller
// Milestones 3-4
// ---------------------------------------------------------------------------

import { useState, useRef, useEffect, useCallback } from 'react';
import type { ChatTab, SessionChatMessage as ChatMessage } from './types';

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

// ── Dice roller ────────────────────────────────────────────────────────────────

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
    <div className="flex items-center gap-2 border-t border-[var(--color-border)] bg-[var(--color-surface-alt)] px-3 py-1.5">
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

// ── Main component ────────────────────────────────────────────────────────────

interface ChatPanelProps {
  messages?: ChatMessage[];
  currentUser?: string;
  /** Whether the panel is expanded or minimised. */
  defaultExpanded?: boolean;
  onSendMessage?: (content: string) => void;
  onRoll?: (msg: ChatMessage) => void;
}

const TAB_LABELS: Record<ChatTab, string> = {
  chat: 'Chat',
  combat: 'Combat Log',
  rolls: 'Roll History',
};

export function ChatPanel({
  messages = [],
  currentUser = 'You',
  defaultExpanded = true,
  onSendMessage,
  onRoll,
}: ChatPanelProps) {
  const [activeTab, setActiveTab] = useState<ChatTab>('chat');
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [draft, setDraft] = useState('');
  const [localMessages, setLocalMessages] = useState<ChatMessage[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Merge external + local messages
  const allMessages = [...messages, ...localMessages].sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime(),
  );

  // Filter by tab
  const visibleMessages = allMessages.filter((m) => {
    if (activeTab === 'chat') return m.type !== 'roll';
    if (activeTab === 'combat') return m.type === 'system';
    if (activeTab === 'rolls') return m.type === 'roll';
    return true;
  });

  // Auto-scroll to bottom
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [visibleMessages.length, expanded]);

  const handleSend = () => {
    const content = draft.trim();
    if (!content) return;

    if (onSendMessage) {
      // Server-managed mode: emit to server; authoritative echo will arrive via
      // the `messages` prop — no local optimistic state needed.
      onSendMessage(content);
    } else {
      // Standalone / offline mode: keep local state as source of truth.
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
      if (onRoll) {
        // Server-managed mode: delegate to parent; authoritative result will
        // arrive via the `messages` prop — auto-switch to rolls tab handled
        // when the server message lands via the effect below.
        const msg: ChatMessage = {
          id: `pending-roll-${Date.now()}`,
          author: currentUser,
          timestamp: new Date().toISOString(),
          content: `rolled ${notation} = ${total}`,
          type: 'roll',
          rollDetails: { notation, rolls, total, modifier },
        };
        onRoll(msg);
      } else {
        // Standalone / offline mode: keep local state as source of truth.
        const msg: ChatMessage = {
          id: `roll-${Date.now()}`,
          author: currentUser,
          timestamp: new Date().toISOString(),
          content: `rolled ${notation} = ${total}`,
          type: 'roll',
          rollDetails: { notation, rolls, total, modifier },
        };
        setLocalMessages((prev) => [...prev, msg]);
        // Auto-switch to rolls tab
        setActiveTab('rolls');
      }
    },
    [currentUser, onRoll],
  );

  // Auto-switch to rolls tab when a new server roll message arrives
  const prevRollCountRef = useRef(0);
  useEffect(() => {
    const rollCount = allMessages.filter((m) => m.type === 'roll').length;
    if (rollCount > prevRollCountRef.current) {
      setActiveTab('rolls');
    }
    prevRollCountRef.current = rollCount;
  // We intentionally depend on the count so this fires on new roll messages.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allMessages.filter((m) => m.type === 'roll').length]);

  if (!expanded) {
    return (
      <div
        className="flex h-8 shrink-0 cursor-pointer items-center justify-between border-t border-[var(--color-border)] bg-[var(--color-surface)] px-3"
        onClick={() => setExpanded(true)}
      >
        <span className="text-xs font-semibold text-[var(--color-text-muted)]">
          💬 Chat &amp; Dice
        </span>
        <span className="text-[10px] text-[var(--color-text-muted)]">▲ Expand</span>
      </div>
    );
  }

  return (
    <div className="flex h-52 shrink-0 flex-col border-t border-[var(--color-border)] bg-[var(--color-surface)]">
      {/* Tab bar + collapse */}
      <div className="flex h-8 shrink-0 items-center border-b border-[var(--color-border)]">
        <div className="flex flex-1">
          {(Object.keys(TAB_LABELS) as ChatTab[]).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-1 text-[10px] font-medium transition ${
                activeTab === tab
                  ? 'border-b-2 border-[var(--color-primary)] text-[var(--color-primary)]'
                  : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
              }`}
            >
              {TAB_LABELS[tab]}
            </button>
          ))}
        </div>
        <button
          onClick={() => setExpanded(false)}
          title="Collapse"
          className="mr-2 flex h-6 w-6 items-center justify-center rounded text-[var(--color-text-muted)] transition hover:bg-[var(--color-surface-alt)]"
        >
          ▼
        </button>
      </div>

      {/* Messages */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto px-3 py-1.5"
      >
        {visibleMessages.length === 0 ? (
          <p className="py-2 text-center text-[10px] text-[var(--color-text-muted)]">
            {activeTab === 'chat' && 'No messages yet. Say something!'}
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

      {/* Input row (only on Chat tab) */}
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
