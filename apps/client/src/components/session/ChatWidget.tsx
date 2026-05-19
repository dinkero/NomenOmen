// ---------------------------------------------------------------------------
// ChatWidget — bottom-right chatbot-style widget
//
// Behaviour:
//   • Collapsed: small launcher button in bottom-right corner with an unread
//     count badge when messages arrive while closed.
//   • Expanded: 340 × 480 px panel with tab bar, message list, text input,
//     and the multi-dice tray roller.
//
// Dice tray:
//   • Each die face (d4, d6, d8, d10, d12, d20, d100) has its own count (0–20).
//   • Left-click: increment count by 1.
//   • Right-click OR Ctrl+Left-click: decrement count by 1 (min 0).
//   • Multiple dice types can be combined in a single throw.
//   • Modifier input for flat bonus/penalty.
//   • "Clear" resets all counts to 0.
//   • Roll button disabled when no dice selected.
//
// Unread tracking is managed by `useChatWidgetStore` (Zustand).
// The widget is self-contained; MapPage simply passes messages + callbacks.
// ---------------------------------------------------------------------------

import React, { useState, useRef, useEffect, useCallback } from 'react';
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

function rollSingle(sides: number): number {
  return Math.floor(Math.random() * sides) + 1;
}

// ── Die face SVG icons ────────────────────────────────────────────────────────

const DIE_ICONS: Record<number, React.ReactNode> = {
  4: (
    <svg viewBox="0 0 24 24" fill="currentColor" className="chat-die-icon">
      <polygon points="12,2 22,20 2,20" />
    </svg>
  ),
  6: (
    <svg viewBox="0 0 24 24" fill="currentColor" className="chat-die-icon">
      <rect x="3" y="3" width="18" height="18" rx="2" />
    </svg>
  ),
  8: (
    <svg viewBox="0 0 24 24" fill="currentColor" className="chat-die-icon">
      <polygon points="12,2 22,9 18,20 6,20 2,9" />
    </svg>
  ),
  10: (
    <svg viewBox="0 0 24 24" fill="currentColor" className="chat-die-icon">
      <polygon points="12,2 22,8 20,20 4,20 2,8" />
    </svg>
  ),
  12: (
    <svg viewBox="0 0 24 24" fill="currentColor" className="chat-die-icon">
      <polygon points="12,2 20,6 22,15 16,22 8,22 2,15 4,6" />
    </svg>
  ),
  20: (
    <svg viewBox="0 0 24 24" fill="currentColor" className="chat-die-icon">
      <polygon points="12,1 22,7 22,17 12,23 2,17 2,7" />
    </svg>
  ),
  100: (
    <svg viewBox="0 0 24 24" fill="currentColor" className="chat-die-icon">
      <circle cx="12" cy="12" r="10" />
    </svg>
  ),
};

// ── Message bubble ────────────────────────────────────────────────────────────

function MessageBubble({ msg, currentUser }: { msg: ChatMessage; currentUser: string }) {
  const isSystem = msg.type === 'system';
  const isRoll = msg.type === 'roll';
  const isOwn = !!msg.author && msg.author === currentUser;

  if (isSystem) {
    return (
      <div className="chat-msg-system">
        <span className="chat-msg-system-pill">{msg.content}</span>
      </div>
    );
  }

  if (isRoll && msg.rollDetails) {
    const { notation, rolls, total, modifier, diceGroups } = msg.rollDetails;
    const modStr = modifier > 0 ? `+${modifier}` : modifier < 0 ? `${modifier}` : '';
    const hasMultipleDice = rolls.length > 1;
    const diceSum = total - modifier;

    // Check for advantage/disadvantage roll (has keptIndex)
    const advGroup = diceGroups?.find((g) => g.keptIndex !== undefined);
    const isAdvantageRoll = !!advGroup;

    return (
      <div className={`chat-msg-roll ${isOwn ? 'chat-msg-roll--own' : ''}`}>
        <div className="chat-msg-roll-header">
          <span className={`chat-msg-author ${isOwn ? 'chat-msg-author--own' : 'chat-msg-author--other'}`}>
            {msg.author}
          </span>
          <span className="chat-msg-time">{formatTime(msg.timestamp)}</span>
        </div>
        <div className="chat-msg-roll-body">
          <span className="chat-msg-roll-notation">{notation}</span>
          <span className="chat-msg-roll-total">
            {total}
            {modStr && <span className="chat-msg-roll-mod">{modStr}</span>}
          </span>
        </div>
        {/* Advantage/disadvantage breakdown: show both dice, strike-through the discarded one */}
        {isAdvantageRoll && advGroup && (
          <div className="chat-msg-roll-breakdown">
            {advGroup.results.map((r: number, i: number) => (
              <span
                key={i}
                className={`chat-msg-roll-die ${i !== advGroup.keptIndex ? 'chat-msg-roll-die--discarded' : ''}`}
                style={i !== advGroup.keptIndex ? { textDecoration: 'line-through', opacity: 0.5 } : undefined}
              >
                {r}
              </span>
            ))}
            {modifier !== 0 && (
              <span className="chat-msg-roll-modchip">{modStr}</span>
            )}
          </div>
        )}
        {/* Normal multi-dice breakdown (non-advantage rolls only) */}
        {!isAdvantageRoll && hasMultipleDice && (
          <div className="chat-msg-roll-breakdown">
            {rolls.map((r: number, i: number) => (
              <span key={i} className="chat-msg-roll-die">{r}</span>
            ))}
            {modifier !== 0 && (
              <span className="chat-msg-roll-modchip">{modStr}</span>
            )}
            <span className="chat-msg-roll-sum">= {diceSum}</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={`chat-msg-text ${isOwn ? 'chat-msg-text--own' : ''}`}>
      <span className={`chat-msg-author ${isOwn ? 'chat-msg-author--own' : 'chat-msg-author--other'}`}>
        {msg.author}
      </span>
      <span className="chat-msg-time">{formatTime(msg.timestamp)}</span>
      <span className="chat-msg-content">{msg.content}</span>
    </div>
  );
}

// ── Dice tray ─────────────────────────────────────────────────────────────────

const DICE_FACES = [4, 6, 8, 10, 12, 20, 100] as const;
type DiceFace = (typeof DICE_FACES)[number];
type DiceTray = Record<DiceFace, number>;

function emptyTray(): DiceTray {
  return { 4: 0, 6: 0, 8: 0, 10: 0, 12: 0, 20: 0, 100: 0 };
}

function buildNotation(tray: DiceTray, modifier: number): string {
  const parts = DICE_FACES
    .filter((d) => tray[d] > 0)
    .map((d) => `${tray[d]}d${d}`);
  if (parts.length === 0) return '';
  let notation = parts.join('+');
  if (modifier > 0) notation += `+${modifier}`;
  else if (modifier < 0) notation += `${modifier}`;
  return notation;
}

function hasDice(tray: DiceTray): boolean {
  return DICE_FACES.some((d) => tray[d] > 0);
}

interface DiceTrayProps {
  onRoll: (notation: string, rolls: number[], total: number, modifier: number) => void;
}

function DiceTrayRoller({ onRoll }: DiceTrayProps) {
  const [tray, setTray] = useState<DiceTray>(emptyTray);
  const [modifier, setModifier] = useState(0);

  const incrementDie = useCallback((die: DiceFace) => {
    setTray((prev) => ({ ...prev, [die]: Math.min(20, prev[die] + 1) }));
  }, []);

  const decrementDie = useCallback((die: DiceFace) => {
    setTray((prev) => ({ ...prev, [die]: Math.max(0, prev[die] - 1) }));
  }, []);

  const handleDieClick = useCallback(
    (die: DiceFace, e: React.MouseEvent) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey || e.button === 2) {
        decrementDie(die);
      } else {
        incrementDie(die);
      }
    },
    [incrementDie, decrementDie],
  );

  const handleContextMenu = useCallback(
    (die: DiceFace, e: React.MouseEvent) => {
      e.preventDefault();
      decrementDie(die);
    },
    [decrementDie],
  );

  const handleRoll = useCallback(() => {
    if (!hasDice(tray)) return;
    const rolls: number[] = [];
    for (const die of DICE_FACES) {
      for (let i = 0; i < tray[die]; i++) {
        rolls.push(rollSingle(die));
      }
    }
    const sum = rolls.reduce((a, b) => a + b, 0);
    const total = sum + modifier;
    const notation = buildNotation(tray, modifier);
    onRoll(notation, rolls, total, modifier);
  }, [tray, modifier, onRoll]);

  const handleClear = useCallback(() => {
    setTray(emptyTray());
    setModifier(0);
  }, []);

  const notation = buildNotation(tray, modifier);
  const canRoll = hasDice(tray);

  return (
    <div className="chat-tray">
      {/* Die buttons grid */}
      <div className="chat-tray-grid">
        {DICE_FACES.map((die) => {
          const count = tray[die];
          const isActive = count > 0;
          return (
            <button
              key={die}
              className={`chat-die-btn ${isActive ? 'chat-die-btn--active' : ''}`}
              onClick={(e) => handleDieClick(die, e)}
              onContextMenu={(e) => handleContextMenu(die, e)}
              title={`Left-click to add d${die} · Right-click / Ctrl+Click to remove`}
              aria-label={`d${die}: ${count} selected`}
            >
              <span className="chat-die-icon-wrap">{DIE_ICONS[die]}</span>
              <span className="chat-die-label">d{die}</span>
              {isActive && (
                <span className="chat-die-count">{count}</span>
              )}
            </button>
          );
        })}
      </div>

      {/* Notation preview + modifier + actions */}
      <div className="chat-tray-controls">
        {/* Notation preview */}
        <div className="chat-tray-notation">
          {canRoll ? (
            <span className="chat-tray-notation-text">{notation || '—'}</span>
          ) : (
            <span className="chat-tray-notation-empty">Click dice to add</span>
          )}
        </div>

        {/* Modifier input */}
        <div className="chat-tray-mod">
          <label className="chat-tray-mod-label" htmlFor="chat-modifier">
            mod
          </label>
          <input
            id="chat-modifier"
            type="number"
            value={modifier}
            onChange={(e) => setModifier(parseInt(e.target.value, 10) || 0)}
            className="chat-tray-mod-input"
          />
        </div>

        {/* Actions */}
        <div className="chat-tray-actions">
          <button
            onClick={handleClear}
            className="chat-tray-clear"
            disabled={!canRoll && modifier === 0}
            title="Clear all dice"
          >
            Clear
          </button>
          <button
            onClick={handleRoll}
            disabled={!canRoll}
            className={`chat-tray-roll ${canRoll ? 'chat-tray-roll--ready' : ''}`}
            title={canRoll ? `Roll ${notation}` : 'Select dice first'}
          >
            <svg viewBox="0 0 20 20" fill="currentColor" className="w-3.5 h-3.5">
              <path d="M10 2a8 8 0 100 16A8 8 0 0010 2zm0 14a6 6 0 110-12 6 6 0 010 12zm-1-9h2v4h-2zm0 5h2v2h-2z"/>
            </svg>
            Roll
          </button>
        </div>
      </div>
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
      className="chat-launcher"
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="w-5 h-5 text-[var(--color-gold)]">
        <path strokeLinecap="round" strokeLinejoin="round" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
      </svg>
      <span className="chat-launcher-label">Chat</span>
      {unreadCount > 0 && (
        <span className="chat-launcher-badge">
          {unreadCount > 99 ? '99+' : unreadCount}
        </span>
      )}
    </button>
  );
}

// ── Expanded panel ────────────────────────────────────────────────────────────

const TAB_LABELS: Record<ChatTab, string> = {
  chat: 'Chat & Rolls',
  combat: 'Combat Log',
  rolls: 'Rolls',
};

interface ExpandedProps {
  messages: ChatMessage[];
  currentUser: string;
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
  const [localMessages, setLocalMessages] = useState<ChatMessage[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const timedOutIdsRef = useRef<Set<string>>(new Set());

  const OPTIMISTIC_TIMEOUT_MS = 15_000;
  useEffect(() => {
    if (localMessages.length === 0) return;
    const now = Date.now();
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [localMessages.length]);

  const serverPendingIds = new Set(
    messages.flatMap((m) => (m.pendingId ? [m.pendingId] : [])),
  );
  useEffect(() => {
    if (localMessages.length === 0) return;
    const confirmedPendingIds = localMessages
      .flatMap((m) => (m.pendingId && serverPendingIds.has(m.pendingId) ? [m.pendingId] : []));
    if (confirmedPendingIds.length === 0) return;
    setLocalMessages((prev) =>
      prev.filter((m) => !m.pendingId || !serverPendingIds.has(m.pendingId)),
    );
  }, [localMessages, serverPendingIds]);

  const pendingLocal = localMessages.filter(
    (m) => !m.pendingId || !serverPendingIds.has(m.pendingId),
  );
  const allMessages = [...messages, ...pendingLocal].sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime(),
  );

  const visibleMessages = allMessages.filter((m) => {
    if (activeTab === 'chat') return m.type !== 'system';
    if (activeTab === 'combat') return m.type === 'system';
    if (activeTab === 'rolls') return m.type === 'roll';
    return true;
  });

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [visibleMessages.length]);

  const handleSend = () => {
    const content = draft.trim();
    if (!content) return;
    const pendingId = crypto.randomUUID();
    const optimisticMsg: ChatMessage = {
      id: `pending-${pendingId}`,
      author: currentUser,
      timestamp: new Date().toISOString(),
      content,
      type: 'ooc',
      pendingId,
    };
    if (onSendMessage) {
      setLocalMessages((prev) => [...prev, optimisticMsg]);
      onSendMessage(content, pendingId);
    } else {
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
        onRoll(msg);
      } else {
        setLocalMessages((prev) => [...prev, msg]);
        setActiveTab('chat');
      }
    },
    [currentUser, onRoll],
  );

  const rollCount = allMessages.filter((m) => m.type === 'roll').length;
  const prevRollCountRef = useRef(0);
  useEffect(() => {
    if (rollCount > prevRollCountRef.current) {
      if (activeTab === 'combat') setActiveTab('chat');
    }
    prevRollCountRef.current = rollCount;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rollCount]);

  return (
    <div className="chat-panel">
      {/* Header */}
      <div className="chat-panel-header">
        <div className="chat-panel-title">
          <svg viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4 text-[var(--color-gold)]">
            <path fillRule="evenodd" d="M3 5a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zM3 10a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zM3 15a1 1 0 011-1h6a1 1 0 110 2H4a1 1 0 01-1-1z" clipRule="evenodd"/>
          </svg>
          <span>Chat &amp; Dice</span>
        </div>
        <button
          onClick={onClose}
          aria-label="Minimize chat"
          className="chat-panel-close"
          title="Minimize"
        >
          <svg viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
            <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd"/>
          </svg>
        </button>
      </div>

      {/* Tab bar */}
      <div className="chat-tabs">
        {(Object.keys(TAB_LABELS) as ChatTab[]).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`chat-tab ${activeTab === tab ? 'chat-tab--active' : ''}`}
          >
            {TAB_LABELS[tab]}
          </button>
        ))}
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="chat-messages">
        {visibleMessages.length === 0 ? (
          <p className="chat-messages-empty">
            {activeTab === 'chat' && 'No messages or rolls yet.'}
            {activeTab === 'combat' && 'No combat log entries yet.'}
            {activeTab === 'rolls' && 'No dice rolls yet.'}
          </p>
        ) : (
          <div className="chat-messages-list">
            {visibleMessages.map((msg) => (
              <MessageBubble key={msg.id} msg={msg} currentUser={currentUser} />
            ))}
          </div>
        )}
      </div>

      {/* Text input (Chat tab only) */}
      {activeTab === 'chat' && (
        <div className="chat-input-row">
          <input
            type="text"
            placeholder="Say something…"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
            className="chat-input"
          />
          <button onClick={handleSend} className="chat-send-btn">
            <svg viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
              <path d="M10.894 2.553a1 1 0 00-1.788 0l-7 14a1 1 0 001.169 1.409l5-1.429A1 1 0 009 15.571V11a1 1 0 112 0v4.571a1 1 0 00.725.962l5 1.428a1 1 0 001.17-1.408l-7-14z" />
            </svg>
          </button>
        </div>
      )}

      {/* Dice tray (always visible) */}
      <DiceTrayRoller onRoll={handleRoll} />
    </div>
  );
}

// ── Public ChatWidget ─────────────────────────────────────────────────────────

export interface ChatWidgetProps {
  messages?: ChatMessage[];
  currentUser?: string;
  onSendMessage?: (content: string, pendingId: string) => void;
  onRoll?: (msg: ChatMessage) => void;
}

export function ChatWidget({
  messages = [],
  currentUser = 'You',
  onSendMessage,
  onRoll,
}: ChatWidgetProps) {
  const { isOpen, unreadCount, toggle, markAsRead, incrementUnread } = useChatWidgetStore();
  const prevMessageCountRef = useRef(messages.length);

  useEffect(() => {
    if (!isOpen && messages.length > prevMessageCountRef.current) {
      const delta = messages.length - prevMessageCountRef.current;
      for (let i = 0; i < delta; i++) incrementUnread();
    }
    prevMessageCountRef.current = messages.length;
  }, [messages.length, isOpen, incrementUnread]);

  useEffect(() => {
    if (isOpen) markAsRead();
  }, [isOpen, markAsRead]);

  return (
    <div className="chat-widget-root">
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
