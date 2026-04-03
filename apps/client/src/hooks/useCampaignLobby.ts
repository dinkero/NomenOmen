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

  // Reset store on lobby unmount to avoid stale presence/player data
  // leaking if the user navigates back to the lobby from a different campaign.
  useEffect(() => {
    return () => {
      useSessionStore.getState().reset();
    };
  }, []);
}
