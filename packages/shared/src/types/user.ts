// ---------------------------------------------------------------------------
// User domain types — Milestone 1
// ---------------------------------------------------------------------------

/** Publicly-safe user representation (never includes password_hash). */
export interface User {
  id: string;
  email: string;
  username: string;
  avatarUrl: string | null;
  createdAt: string; // ISO-8601
  updatedAt: string; // ISO-8601
}

/** Minimal user reference used inside JWT payloads and request context. */
export interface JwtPayload {
  sub: string; // userId
  email: string;
  username: string;
}

// ── Auth payloads ──────────────────────────────────────────────────────────

export interface RegisterInput {
  email: string;
  username: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface RefreshInput {
  refreshToken: string;
}

// ── Auth responses ─────────────────────────────────────────────────────────

export interface AuthResponse {
  user: User;
  accessToken: string;
  refreshToken: string;
}

export interface RefreshResponse {
  accessToken: string;
  refreshToken: string;
}

export interface MeResponse {
  user: User;
}
