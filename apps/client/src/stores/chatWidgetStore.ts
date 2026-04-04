// ---------------------------------------------------------------------------
// chatWidgetStore — Zustand store for the bottom-right chat widget state.
//
// Tracks whether the widget is open/closed and counts unread messages that
// arrive while the widget is closed.
// ---------------------------------------------------------------------------

import { create } from 'zustand';

interface ChatWidgetState {
  /** Whether the chat widget is expanded */
  isOpen: boolean;
  /** Count of unread messages (messages received while closed) */
  unreadCount: number;

  /** Toggle widget open/closed. Opening resets the unread count. */
  toggle: () => void;
  /** Open widget and reset unread count */
  open: () => void;
  /** Close widget */
  close: () => void;
  /** Reset unread count to zero */
  markAsRead: () => void;
  /** Increment the unread count by one */
  incrementUnread: () => void;
  /**
   * Full reset — call on session page unmount to prevent stale unread counts
   * from carrying over into a subsequent campaign session.
   */
  reset: () => void;
}

export const useChatWidgetStore = create<ChatWidgetState>((set) => ({
  isOpen: false,
  unreadCount: 0,

  toggle: () =>
    set((s) => {
      if (!s.isOpen) {
        // Opening: reset unread count
        return { isOpen: true, unreadCount: 0 };
      }
      return { isOpen: false };
    }),

  open: () => set({ isOpen: true, unreadCount: 0 }),

  close: () => set({ isOpen: false }),

  markAsRead: () => set({ unreadCount: 0 }),

  incrementUnread: () => set((s) => ({ unreadCount: s.unreadCount + 1 })),

  reset: () => set({ isOpen: false, unreadCount: 0 }),
}));
