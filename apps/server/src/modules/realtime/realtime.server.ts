// ---------------------------------------------------------------------------
// Socket.io server setup with Redis adapter — Milestone 4
// ---------------------------------------------------------------------------

import { Server } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import Redis from 'ioredis';
import type { FastifyInstance } from 'fastify';

import { env } from '../../config/index.js';
import type { NomenOmenIO } from './realtime.types.js';
import { registerSocketHandlers } from './realtime.handlers.js';
import { registerCombatHandlers } from './combat.handlers.js';

let _io: NomenOmenIO | null = null;

/**
 * Initialise the Socket.io server, attach it to the Fastify HTTP server,
 * configure the Redis pub/sub adapter, set up JWT authentication middleware,
 * and register per-socket event handlers.
 *
 * Must be called **after** `app.listen()` so the underlying http.Server
 * is available.
 */
export async function initRealtimeServer(app: FastifyInstance): Promise<NomenOmenIO> {
  if (_io) return _io;

  const config = env();

  // ── Build CORS origins list from config ─────────────────────────────────
  const origins = config.CORS_ORIGIN.split(',').map((o) => o.trim());

  // ── Create Socket.io server ─────────────────────────────────────────────
  const io: NomenOmenIO = new Server(app.server, {
    cors: {
      origin: origins,
      methods: ['GET', 'POST'],
      credentials: true,
    },
    // WebSocket-only: disallow HTTP long-polling.  Polling is vulnerable to
    // ping timeouts when multiple simultaneous broadcasts hit all lobby clients
    // at once (e.g. session:started) — polling clients cannot respond to engine
    // pings fast enough because their HTTP request queue is backed up.
    transports: ['websocket'],
    // Ping / keepalive — tightened so dead connections are detected in ~45s
    // instead of the previous worst-case 85s (25s interval + 60s timeout).
    pingInterval: 20_000,
    pingTimeout: 25_000,
  });

  // ── Redis pub/sub adapter ────────────────────────────────────────────────
  // Two separate Redis connections are required by the adapter: one to
  // publish events and one to subscribe to events from other processes.
  const pubClient = new Redis(config.REDIS_URL, { lazyConnect: true });
  const subClient = pubClient.duplicate();

  await Promise.all([pubClient.connect(), subClient.connect()]);

  io.adapter(createAdapter(pubClient, subClient));

  app.log.info('Socket.io Redis adapter connected');

  // ── JWT authentication middleware ────────────────────────────────────────
  // The client must pass its access token as a handshake query param or
  // in the Authorization header:
  //   socket = io(url, { auth: { token: '<jwt>' } })
  io.use(async (socket, next) => {
    try {
      const raw: unknown =
        socket.handshake.auth?.token ??
        socket.handshake.headers?.authorization?.replace(/^Bearer\s+/i, '');

      if (!raw || typeof raw !== 'string') {
        if (process.env.NODE_ENV !== 'production') {
          console.error('[realtime] socket auth rejected — no token provided', {
            socketId: socket.id,
            hasAuthToken: !!socket.handshake.auth?.token,
            hasAuthHeader: !!socket.handshake.headers?.authorization,
          });
        }
        return next(new Error('Authentication required'));
      }

      // Verify JWT using the same secret as Fastify
      const decoded = app.jwt.verify<{
        sub: string;
        email: string;
        username: string;
      }>(raw);

      socket.data.userId = decoded.sub;
      socket.data.username = decoded.username;

      next();
    } catch (err) {
      if (process.env.NODE_ENV !== 'production') {
        console.error('[realtime] socket auth rejected — JWT verification failed', {
          socketId: socket.id,
          error: err instanceof Error ? err.message : String(err),
        });
      }
      next(new Error('Invalid or expired token'));
    }
  });

  // ── Per-connection handler ────────────────────────────────────────────────
  io.on('connection', (socket) => {
    if (process.env.NODE_ENV !== 'production') {
      console.debug('[realtime] socket connected', {
        socketId: socket.id,
        userId: socket.data.userId,
        username: socket.data.username,
      });
    }
    app.log.debug({ socketId: socket.id, userId: socket.data.userId }, 'Socket connected');

    registerSocketHandlers(io, socket);
    registerCombatHandlers(io, socket);

    socket.on('disconnect', (reason) => {
      if (process.env.NODE_ENV !== 'production') {
        console.debug('[realtime] socket disconnected', {
          socketId: socket.id,
          userId: socket.data.userId,
          reason,
        });
      }
      app.log.debug(
        { socketId: socket.id, userId: socket.data.userId, reason },
        'Socket disconnected',
      );
    });
  });

  _io = io;
  app.log.info('Socket.io server initialised');

  return io;
}

/**
 * Return the singleton Socket.io server instance.
 * Throws if {@link initRealtimeServer} has not been called yet.
 */
export function getIO(): NomenOmenIO {
  if (!_io) {
    throw new Error('Socket.io server not initialised. Call initRealtimeServer() first.');
  }
  return _io;
}

/**
 * Gracefully close the Socket.io server (called on process shutdown).
 */
export async function closeRealtimeServer(): Promise<void> {
  if (_io) {
    await new Promise<void>((resolve, reject) =>
      _io!.close((err) => (err ? reject(err) : resolve())),
    );
    _io = null;
  }
}
