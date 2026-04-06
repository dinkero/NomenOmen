// ---------------------------------------------------------------------------
// Realtime socket server types — Milestone 4
// ---------------------------------------------------------------------------

import type { Server, Socket } from 'socket.io';
import type {
  ServerToClientEvents,
  ClientToServerEvents,
} from '@nomenomen/shared';

/** Inter-server events for the Redis adapter (no custom events needed). */
export type InterServerEvents = Record<string, never>;

/** Per-socket server-side data attached after authentication. */
export interface SocketData {
  /** Authenticated user ID. */
  userId: string;
  /** Authenticated username. */
  username: string;
}

/** Typed Socket.io server instance. */
export type NomenOmenIO = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

/** Typed individual socket. */
export type NomenOmenSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

// ── Room naming conventions ─────────────────────────────────────────────────

/** Room for all sockets in a campaign (lobby + maps). */
export function campaignRoom(campaignId: string): string {
  return `campaign:${campaignId}`;
}

/** Room for sockets currently viewing a specific map. */
export function mapRoom(mapId: string): string {
  return `map:${mapId}`;
}
