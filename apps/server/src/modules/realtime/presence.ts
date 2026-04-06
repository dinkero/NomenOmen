// ---------------------------------------------------------------------------
// In-process presence tracker — Milestone 4
// ---------------------------------------------------------------------------
// Tracks which users are online in which campaign/map.
// For a single-process deployment this is sufficient; in a multi-process
// deployment the Redis adapter pub/sub propagates socket room joins, so
// callers can augment with Redis if needed.  For now an in-process Map is
// pragmatic and avoids extra Redis round-trips on every cursor move.

import type { PresenceEntry } from '@nomenomen/shared';

interface PresenceRecord {
  userId: string;
  username: string;
  campaignId: string | null;
  currentMapId: string | null;
  lastSeen: string;
}

/** userId → presence data */
const store = new Map<string, PresenceRecord>();

/**
 * Record (or refresh) a user's presence in a campaign / on a map.
 */
export function upsertPresence(
  userId: string,
  username: string,
  campaignId: string | null,
  mapId: string | null,
): void {
  store.set(userId, {
    userId,
    username,
    campaignId,
    currentMapId: mapId,
    lastSeen: new Date().toISOString(),
  });
}

/**
 * Remove a user from the presence store (on disconnect).
 */
export function removePresence(userId: string): void {
  store.delete(userId);
}

/**
 * Return all online users for a given campaign.
 */
export function getCampaignPresence(campaignId: string): PresenceEntry[] {
  const entries: PresenceEntry[] = [];
  for (const r of store.values()) {
    if (r.campaignId === campaignId) {
      entries.push({
        userId: r.userId,
        username: r.username,
        currentMapId: r.currentMapId,
        lastSeen: r.lastSeen,
      });
    }
  }
  return entries;
}

/**
 * Update the user's current map (after joining a map room).
 */
export function setUserMap(userId: string, mapId: string | null): void {
  const rec = store.get(userId);
  if (rec) {
    rec.currentMapId = mapId;
    rec.lastSeen = new Date().toISOString();
  }
}
