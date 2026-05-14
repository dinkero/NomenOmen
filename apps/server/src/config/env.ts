// ---------------------------------------------------------------------------
// Zod-validated environment configuration — Milestone 1
// ---------------------------------------------------------------------------

import { z } from 'zod';

const envSchema = z.object({
  /** Server port */
  PORT: z.coerce.number().int().positive().default(3001),

  /** Node environment */
  NODE_ENV: z
    .enum(['development', 'production', 'test'])
    .default('development'),

  /** Pino log level */
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('debug'),

  /** PostgreSQL connection string */
  DATABASE_URL: z.string().url(),

  /** Redis connection string */
  REDIS_URL: z.string().url(),

  /** JWT signing secret */
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),

  /** Access-token lifetime (e.g. "6h") */
  JWT_ACCESS_EXPIRY: z.string().default('6h'),

  /** Refresh-token lifetime (e.g. "7d") */
  JWT_REFRESH_EXPIRY: z.string().default('7d'),

  /** CORS allowed origin(s), comma-separated */
  CORS_ORIGIN: z.string().default('http://localhost:3000'),

  /** Directory where uploaded files (map images, etc.) are stored */
  UPLOAD_DIR: z.string().default('uploads'),

  /**
   * Path to the 5etools data directory (e.g. './5etools-v2.28.0/data').
   * When set, DMs can import source books directly from the file system.
   * When absent, only upload-based import works.
   */
  FIVETOOLS_DATA_DIR: z.string().optional(),
});

export type Env = z.infer<typeof envSchema>;

let _env: Env | null = null;

/**
 * Parse and validate `process.env` once, then cache the result.
 * Throws a descriptive error on invalid / missing variables.
 */
export function loadEnv(): Env {
  if (_env) return _env;

  const result = envSchema.safeParse(process.env);

  if (!result.success) {
    const formatted = result.error.issues
      .map((i) => `  • ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new Error(`❌ Invalid environment variables:\n${formatted}`);
  }

  _env = result.data;
  return _env;
}

/** Convenience getter – calls loadEnv() internally. */
export function env(): Env {
  return loadEnv();
}
