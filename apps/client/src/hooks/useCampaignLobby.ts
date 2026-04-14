// ---------------------------------------------------------------------------
// useCampaignLobby — lightweight lobby hook for CampaignPage
//
// Phase-4 addition: wraps useSessionSocket in lobby mode (mapId = null) and
// resets the session store on unmount so stale campaign-scoped state (players,
// presence, chatMessages) does not bleed into subsequent sessions.
//
// Consumers read realtime state from sessionStore:
//   const players  = useSessionStore((s) => s.players);
//   const presence = useSessionStore((s) => s.presence);
//   const activeMapId = useSessionStore((s) => s.activeMapId);
//
// The hook returns nothing — all state is in the store.
// ---------------------------------------------------------------------------

import { useEffect } from 'react';
import { useSessionSocket } from './useSessionSocket';
import { useSessionStore } from '../stores/sessionStore';

export interface UseCampaignLobbyOptions {
  /** The campaign whose room to join. */
  campaignId: string;
}

/**
 * Establishes the campaign-room socket connection for the lobby page.
 *
 * - Joins the campaign room on mount (via useSessionSocket with mapId=null)
 * - Wires presence:update, campaign:players_update, map:change, error events
 *   (all handled internally by useSessionSocket)
 * - Resets session store on unmount so stale state doesn't bleed to next page
 */
export function useCampaignLobby({ campaignId }: UseCampaignLobbyOptions): void {
  // useSessionSocket with mapId=null = campaign-room-only (lobby mode).
  // It handles all campaign-scoped events and writes to sessionStore.
  useSessionSocket({ campaignId, mapId: null });

  // Reset store on lobby unmount — but only clear map-scoped state and
  // connection data.  We intentionally PRESERVE `sessionActive`,
  // `sessionStartedAt`, and `activeMapId` so that when the user navigates
  // from CampaignPage to MapPage (same campaign), the MapPage can
  // immediately see that the session is active and which map to join,
  // without waiting for the server to re-send SESSION_STARTED.
  //
  // The MapPage has its own reset() on unmount to do a full cleanup when
  // leaving the session entirely.
  useEffect(() => {
    return () => {
      const state = useSessionStore.getState();
      // Snapshot session-lifecycle state before reset
      const { sessionActive, sessionStartedAt, activeMapId } = state;
      state.reset();
      // Restore preserved fields
      if (sessionActive || activeMapId) {
        const restored: Record<string, unknown> = {};
        if (sessionActive) {
          restored.sessionActive = true;
          restored.sessionStartedAt = sessionStartedAt;
        }
        if (activeMapId) {
          restored.activeMapId = activeMapId;
        }
        useSessionStore.setState(restored);
      }
    };
  }, []);
}
