// ---------------------------------------------------------------------------
// Crypto helpers — bcrypt + token utilities — Milestone 1
// ---------------------------------------------------------------------------

import bcrypt from 'bcrypt';
import { randomUUID } from 'node:crypto';

const SALT_ROUNDS = 12;

/** Hash a plaintext password with bcrypt. */
export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, SALT_ROUNDS);
}

/** Compare a plaintext password against a bcrypt hash. */
export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

/** Generate a cryptographically random token ID for refresh tokens. */
export function generateTokenId(): string {
  return randomUUID();
}

/**
 * Run a bcrypt comparison against a static dummy hash.
 * Used when a login email is not found — ensures the response time is
 * indistinguishable from a real wrong-password attempt, preventing timing-based
 * email enumeration attacks.
 */
const DUMMY_HASH = '$2b$12$irrelevantdummyhashfortimingequalitywhenuserdoesnotexist.';

export async function dummyVerify(password: string): Promise<void> {
  await bcrypt.compare(password, DUMMY_HASH).catch(() => {
    /* always false — result is discarded */
  });
}
