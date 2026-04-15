// ---------------------------------------------------------------------------
// API client — fetch wrapper with token injection — Milestone 1
// ---------------------------------------------------------------------------

import { useAuthStore } from '../stores/authStore';

const API_BASE = '/api/v1';

/** Shape returned by the API on errors. */
export interface ApiError {
  statusCode: number;
  error: string;
  message: string;
  details?: Array<{ field: string; message: string }>;
}

/**
 * Custom error class wrapping the API error envelope.
 */
export class ApiRequestError extends Error {
  statusCode: number;
  details?: Array<{ field: string; message: string }>;

  constructor(err: ApiError) {
    super(err.message);
    this.name = 'ApiRequestError';
    this.statusCode = err.statusCode;
    this.details = err.details;
  }
}

/**
 * In-flight refresh promise.  When multiple requests receive a 401
 * simultaneously, only the first one actually hits the refresh endpoint;
 * the rest await the same promise.  This prevents N concurrent refresh
 * calls from each rotating the token and triggering N accessToken changes
 * (which would cause the socket to tear down and reconnect N times).
 */
let _refreshPromise: Promise<string | null> | null = null;

/**
 * Attempt to refresh the access token using the stored refresh token.
 * Returns the new access token or null on failure.
 *
 * Concurrent calls are coalesced — only one refresh request is in-flight
 * at a time.
 */
export async function tryRefresh(): Promise<string | null> {
  // If a refresh is already in-flight, piggyback on it.
  if (_refreshPromise) return _refreshPromise;

  _refreshPromise = (async () => {
    const { refreshToken, setAccessToken, setRefreshToken, clearAuth } = useAuthStore.getState();
    if (!refreshToken) return null;

    try {
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });

      if (!res.ok) {
        clearAuth();
        return null;
      }

      const data = (await res.json()) as {
        accessToken: string;
        refreshToken: string;
      };
      setAccessToken(data.accessToken);
      setRefreshToken(data.refreshToken);
      return data.accessToken;
    } catch {
      clearAuth();
      return null;
    }
  })();

  try {
    return await _refreshPromise;
  } finally {
    _refreshPromise = null;
  }
}

/**
 * Core fetch wrapper. Automatically:
 *  - Prepends API_BASE to relative paths
 *  - Injects Authorization header when a token is available
 *  - Attempts a single token refresh on 401 and retries
 *  - Parses JSON responses and throws `ApiRequestError` on non-2xx
 */
export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const url = `${API_BASE}${path}`;

  const doFetch = async (token: string | null): Promise<Response> => {
    const headers: Record<string, string> = {
      ...(init.headers as Record<string, string> | undefined),
    };
    // Only set Content-Type for requests that have a body
    if (init.body) {
      headers['Content-Type'] = headers['Content-Type'] ?? 'application/json';
    }
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    return fetch(url, { ...init, headers });
  };

  let token = useAuthStore.getState().accessToken;
  let res = await doFetch(token);

  // Attempt refresh on 401
  if (res.status === 401 && useAuthStore.getState().refreshToken) {
    const newToken = await tryRefresh();
    if (newToken) {
      res = await doFetch(newToken);
    }
  }

  // 204 No Content
  if (res.status === 204) {
    return undefined as unknown as T;
  }

  const data = await res.json();

  if (!res.ok) {
    throw new ApiRequestError(data as ApiError);
  }

  return data as T;
}
