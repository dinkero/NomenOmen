// ---------------------------------------------------------------------------
// Game-session state manager — per-campaign session lifecycle
//
// Responsibilities:
//  • Track whether a game session is active for each campaign.
//  • Accumulate chat history (text + dice) while a session is active.
//  • Auto-end the session when the campaign room has been empty for
//    INACTIVITY_TIMEOUT_MS (30 minutes).
//  • Provide helpers used by realtime.handlers.ts.
// ---------------------------------------------------------------------------

import type { ChatMessage } from '@nomenomen/shared';

/** Auto-end a session after 30 minutes of no players in the lobby. */
const INACTIVITY_TIMEOUT_MS = 30 * 60 * 1_000;

interface GameSession {
  campaignId: string;
  startedAt: Date;
  /** Ordered list of chat + dice messages accumulated during this session. */
  chatHistory: ChatMessage[];
  /**
   * Timer handle: fires after INACTIVITY_TIMEOUT_MS of the campaign room
   * being empty.  Cleared when at least one socket rejoins.
   */
  inactivityTimer: ReturnType<typeof setTimeout> | null;
}

/** campaignId → active session. */
const sessions = new Map<string, GameSession>();

// ── Callback registry ─────────────────────────────────────────────────────

/** Called by the handler layer when inactivity ends a session automatically. */
type OnAutoEnd = (campaignId: string) => void;

let _onAutoEnd: OnAutoEnd | null = null;

/**
 * Register a callback that fires when a session ends due to inactivity.
 * The handler layer uses this to broadcast SESSION_ENDED to the room.
 */
export function setOnAutoEnd(cb: OnAutoEnd): void {
  _onAutoEnd = cb;
}

// ── Session CRUD ──────────────────────────────────────────────────────────

/** Return the active session for a campaign, or undefined if none. */
export function getSession(campaignId: string): GameSession | undefined {
  return sessions.get(campaignId);
}

/** Return true if there is an active session for the campaign. */
export function isSessionActive(campaignId: string): boolean {
  return sessions.has(campaignId);
}

/**
 * Start a new session for the campaign.
 * If one is already active it is replaced (DM can restart without ending first).
 * Returns the new session.
 */
export function startSession(campaignId: string): GameSession {
  // Clear any existing session / inactivity timer
  endSession(campaignId);

  const session: GameSession = {
    campaignId,
    startedAt: new Date(),
    chatHistory: [],
    inactivityTimer: null,
  };
  sessions.set(campaignId, session);
  return session;
}

/**
 * End the session for the campaign (explicit or inactivity).
 * Clears the inactivity timer and removes the session record.
 * No-op if no session is active.
 */
export function endSession(campaignId: string): void {
  const session = sessions.get(campaignId);
  if (!session) return;
  if (session.inactivityTimer !== null) {
    clearTimeout(session.inactivityTimer);
  }
  sessions.delete(campaignId);
}

// ── Chat history ──────────────────────────────────────────────────────────

/**
 * Append a message to the active session's history.
 * No-op if no session is active.
 */
export function appendChatMessage(campaignId: string, message: ChatMessage): void {
  const session = sessions.get(campaignId);
  if (!session) return;
  session.chatHistory.push(message);
}

/**
 * Return the current chat history for an active session.
 * Returns an empty array when no session is active.
 */
export function getChatHistory(campaignId: string): ChatMessage[] {
  return sessions.get(campaignId)?.chatHistory ?? [];
}

// ── Inactivity tracking ───────────────────────────────────────────────────

/**
 * Called whenever the campaign room becomes empty (all sockets left).
 * Arms the inactivity timer.  If the campaign has no active session this
 * is a no-op — there is nothing to auto-end.
 */
export function onLobbyEmpty(campaignId: string): void {
  const session = sessions.get(campaignId);
  if (!session) return;

  // Clear any existing timer first (shouldn't be one, but be safe)
  if (session.inactivityTimer !== null) {
    clearTimeout(session.inactivityTimer);
  }

  session.inactivityTimer = setTimeout(() => {
    // Double-check the session is still active (race safety)
    if (!sessions.has(campaignId)) return;
    endSession(campaignId);
    _onAutoEnd?.(campaignId);
  }, INACTIVITY_TIMEOUT_MS);
}

/**
 * Called whenever a socket joins the campaign room.
 * Cancels any pending inactivity timer so an in-progress session isn't
 * terminated while someone is connected.
 */
export function onLobbyJoin(campaignId: string): void {
  const session = sessions.get(campaignId);
  if (!session) return;
  if (session.inactivityTimer !== null) {
    clearTimeout(session.inactivityTimer);
    session.inactivityTimer = null;
  }
}
