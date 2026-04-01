// ---------------------------------------------------------------------------
// Drizzle Kit configuration — Milestone 1
// ---------------------------------------------------------------------------

// Load .env from monorepo root (two levels up from apps/server/)
import dotenv from 'dotenv';
import { resolve } from 'path';

dotenv.config({ path: resolve(process.cwd(), '../../.env') }); // from apps/server/
dotenv.config({ path: resolve(process.cwd(), '../../../.env') }); // fallback for nested CWD
dotenv.config(); // last resort: .env in CWD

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
