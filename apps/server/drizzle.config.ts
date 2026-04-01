// ---------------------------------------------------------------------------
// Drizzle Kit configuration — Milestone 1
// ---------------------------------------------------------------------------

// Load .env — try multiple locations (Windows + Unix, various CWDs)
import dotenv from 'dotenv';
import { resolve } from 'path';
import { existsSync } from 'fs';

const envCandidates = [
  resolve(process.cwd(), '.env'),
  resolve(process.cwd(), '../../.env'),
  resolve(process.cwd(), '../../../.env'),
];

for (const p of envCandidates) {
  if (existsSync(p)) {
    dotenv.config({ path: p, override: false });
  }
}

import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  schema: './src/db/schema/index.ts',
  out: './src/db/migrations',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL!,
  },
  verbose: true,
  strict: true,
});
