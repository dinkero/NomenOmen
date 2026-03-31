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
export async function verifyPassword(
  password: string,
  hash: string,
): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

/** Generate a cryptographically random token ID for refresh tokens. */
export function generateTokenId(): string {
  return randomUUID();
}
