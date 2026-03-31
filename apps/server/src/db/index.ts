// ---------------------------------------------------------------------------
// Drizzle ORM client + connection pool — Milestone 1
// ---------------------------------------------------------------------------

import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { env } from '../config/index.js';
import * as schema from './schema/index.js';

let _db: ReturnType<typeof drizzle<typeof schema>> | null = null;
let _sql: ReturnType<typeof postgres> | null = null;

/**
 * Initialise and return the Drizzle ORM client.
 * Creates the underlying `postgres.js` connection on first call.
 */
export function getDb() {
  if (_db) return _db;

  const config = env();
  _sql = postgres(config.DATABASE_URL, {
    max: 20, // connection pool size
    idle_timeout: 30, // seconds
  });
  _db = drizzle(_sql, { schema });
  return _db;
}

/**
 * Close the connection pool. Call this on graceful shutdown.
 */
export async function closeDb(): Promise<void> {
  if (_sql) {
    await _sql.end();
    _sql = null;
    _db = null;
  }
}

// Re-export schema for convenience
export * from './schema/index.js';
