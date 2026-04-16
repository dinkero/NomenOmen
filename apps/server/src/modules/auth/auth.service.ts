// ---------------------------------------------------------------------------
// Auth service — Milestone 1
// ---------------------------------------------------------------------------

import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';

import { getDb, users } from '../../db/index.js';
import { getRedis, refreshTokenKey, userRefreshTokenPattern } from '../../db/redis.js';
import { env } from '../../config/index.js';
import { verifyPassword, generateTokenId, dummyVerify } from '../../utils/crypto.js';
import { UnauthorizedError, NotFoundError } from '../../utils/errors.js';

import type { User, AuthResponse, RefreshResponse, MeResponse } from '@nomenomen/shared';

// ── Helpers ────────────────────────────────────────────────────────────────

/** Transform DB row to public User DTO */
function toUserDto(row: typeof users.$inferSelect): User {
  return {
    id: row.id,
    email: row.email,
    username: row.username,
    avatarUrl: row.avatarUrl,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**
 * Parse duration string (e.g., "15m", "7d") to seconds.
 * Supports: s (seconds), m (minutes), h (hours), d (days)
 */
function parseDurationToSeconds(duration: string): number {
  const match = duration.match(/^(\d+)([smhd])$/);
  if (!match) throw new Error(`Invalid duration format: ${duration}`);

  const value = parseInt(match[1]!, 10);
  const unit = match[2];

  const multipliers: Record<string, number> = {
    s: 1,
    m: 60,
    h: 3600,
    d: 86400,
  };

  return value * (multipliers[unit!] ?? 1);
}

// ── Service functions ──────────────────────────────────────────────────────

export async function login(
  app: FastifyInstance,
  input: { email: string; password: string },
): Promise<AuthResponse> {
  const db = getDb();
  const config = env();

  const user = await db.query.users.findFirst({
    where: eq(users.email, input.email.toLowerCase()),
  });

  if (!user) {
    // Run a dummy bcrypt comparison so unknown-email responses take the same
    // time as wrong-password responses — prevents email enumeration via timing.
    await dummyVerify(input.password);
    throw new UnauthorizedError('Invalid email or password');
  }

  const valid = await verifyPassword(input.password, user.passwordHash);
  if (!valid) {
    throw new UnauthorizedError('Invalid email or password');
  }

  const accessToken = app.jwt.sign({
    sub: user.id,
    email: user.email,
    username: user.username,
  });

  const refreshToken = await createRefreshToken(
    user.id,
    parseDurationToSeconds(config.JWT_REFRESH_EXPIRY),
  );

  return {
    user: toUserDto(user),
    accessToken,
    refreshToken,
  };
}

export async function refresh(
  app: FastifyInstance,
  input: { refreshToken: string },
): Promise<RefreshResponse> {
  const config = env();

  // Parse refresh token: format is `userId:tokenId`
  const [userId, tokenId] = input.refreshToken.split(':');
  if (!userId || !tokenId) {
    throw new UnauthorizedError('Invalid refresh token format');
  }

  const redis = getRedis();
  const key = refreshTokenKey(userId, tokenId);
  const stored = await redis.get(key);
  if (!stored) {
    throw new UnauthorizedError('Refresh token expired or revoked');
  }

  // Fetch user to ensure they still exist
  const db = getDb();
  const user = await db.query.users.findFirst({
    where: eq(users.id, userId),
  });
  if (!user) {
    await redis.del(key);
    throw new UnauthorizedError('User not found');
  }

  // Rotate: delete old token, create new one
  await redis.del(key);
  const newRefreshToken = await createRefreshToken(
    userId,
    parseDurationToSeconds(config.JWT_REFRESH_EXPIRY),
  );

  const accessToken = app.jwt.sign({
    sub: user.id,
    email: user.email,
    username: user.username,
  });

  return { accessToken, refreshToken: newRefreshToken };
}

export async function logout(userId: string, refreshToken?: string): Promise<void> {
  const redis = getRedis();

  if (refreshToken) {
    // Logout from specific session
    const [, tokenId] = refreshToken.split(':');
    if (tokenId) {
      await redis.del(refreshTokenKey(userId, tokenId));
    }
  } else {
    // Logout from all sessions
    const pattern = userRefreshTokenPattern(userId);
    const keys = await redis.keys(pattern);
    if (keys.length > 0) {
      await redis.del(...keys);
    }
  }
}

export async function getMe(userId: string): Promise<MeResponse> {
  const db = getDb();

  const user = await db.query.users.findFirst({
    where: eq(users.id, userId),
  });
  if (!user) {
    throw new NotFoundError('User not found');
  }

  return { user: toUserDto(user) };
}

// ── Internal helpers ───────────────────────────────────────────────────────

async function createRefreshToken(userId: string, ttlSeconds: number): Promise<string> {
  const redis = getRedis();
  const tokenId = generateTokenId();
  const key = refreshTokenKey(userId, tokenId);

  await redis.setex(
    key,
    ttlSeconds,
    JSON.stringify({
      tokenId,
      createdAt: new Date().toISOString(),
    }),
  );

  return `${userId}:${tokenId}`;
}
