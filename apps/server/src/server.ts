// ---------------------------------------------------------------------------
// @nomenomen/server — Entry point — Milestone 1
// ---------------------------------------------------------------------------

// Load .env file BEFORE any other imports that use env vars.
// Searches for .env in the server dir first, then the monorepo root.
import dotenv from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
// Try server-local .env first, then monorepo root .env
dotenv.config({ path: resolve(__dirname, '../../.env') });
dotenv.config({ path: resolve(__dirname, '../../../.env') });

import { loadEnv, env } from './config/index.js';
import { buildApp } from './app.js';
import { closeDb } from './db/index.js';
import { closeRedis, getRedis } from './db/redis.js';
import { initRealtimeServer, closeRealtimeServer } from './modules/realtime/index.js';

async function main() {
  // Validate environment variables (already loaded by dotenv above)
  loadEnv();

  const config = env();
  const app = await buildApp();

  // Connect to Redis eagerly to fail fast
  const redis = getRedis();
  await redis.ping();
  app.log.info('Redis connected');

  // Graceful shutdown handler
  const shutdown = async (signal: string) => {
    app.log.info(`Received ${signal}, shutting down...`);
    await closeRealtimeServer();
    await app.close();
    await closeRedis();
    await closeDb();
    process.exit(0);
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  // Start listening
  try {
    await app.listen({ port: config.PORT, host: '0.0.0.0' });
    app.log.info(`🎲 NomenOmen server listening on http://0.0.0.0:${config.PORT}`);

    // Initialise Socket.io AFTER listen() so app.server is bound
    await initRealtimeServer(app);
    app.log.info('🔌 Realtime (Socket.io) server ready');
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
