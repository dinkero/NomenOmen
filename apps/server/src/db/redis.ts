// ---------------------------------------------------------------------------
// Redis client for refresh token storage — Milestone 1
// ---------------------------------------------------------------------------

import Redis from 'ioredis';
import { env } from '../config/index.js';

let _redis: Redis | null = null;

/**
 * Get the singleton Redis client.
 */
export function getRedis(): Redis {
  if (_redis) return _redis;

  const config = env();
  _redis = new Redis(config.REDIS_URL, {
    maxRetriesPerRequest: 3,
    lazyConnect: true,
  });
  return _redis;
}

/**
 * Close the Redis connection. Call this on graceful shutdown.
 */
export async function closeRedis(): Promise<void> {
  if (_redis) {
    await _redis.quit();
    _redis = null;
  }
}

// ── Refresh token key helpers ──────────────────────────────────────────────

/**
 * Build the Redis key for a refresh token.
 * Pattern: `refresh:<userId>:<tokenId>`
 */
export function refreshTokenKey(userId: string, tokenId: string): string {
  return `refresh:${userId}:${tokenId}`;
}

/**
 * Build the glob pattern to find all refresh tokens for a user.
 */
export function userRefreshTokenPattern(userId: string): string {
  return `refresh:${userId}:*`;
}
