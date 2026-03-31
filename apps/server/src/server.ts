// ---------------------------------------------------------------------------
// @baldur/server — Entry point — Milestone 1
// ---------------------------------------------------------------------------

import { loadEnv, env } from './config/index.js';
import { buildApp } from './app.js';
import { closeDb } from './db/index.js';
import { closeRedis, getRedis } from './db/redis.js';

async function main() {
  // Load and validate environment variables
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
    app.log.info(`🎲 BALDUR server listening on http://0.0.0.0:${config.PORT}`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
