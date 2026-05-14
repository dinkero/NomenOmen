// One-time script: apply the campaign_content migration manually
// Run: pnpm --filter @nomenomen/server tsx src/db/migrations/apply-content-library.ts

import dotenv from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { existsSync } from 'fs';

const __dirname = dirname(fileURLToPath(import.meta.url));
for (const p of [
  resolve(process.cwd(), '.env'),
  resolve(process.cwd(), '../../.env'),
  resolve(__dirname, '../../../../.env'),
]) {
  if (existsSync(p)) { dotenv.config({ path: p, override: false }); break; }
}

import postgres from 'postgres';

const DATABASE_URL = process.env['DATABASE_URL'];
if (!DATABASE_URL) { console.error('❌ DATABASE_URL not set'); process.exit(1); }

const sql = postgres(DATABASE_URL, { max: 1 });

const statements = [
  `CREATE TABLE IF NOT EXISTS "campaign_content" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    "campaign_id" uuid NOT NULL,
    "content_type" text NOT NULL,
    "source" text NOT NULL,
    "name" text NOT NULL,
    "data" jsonb NOT NULL,
    "override_data" jsonb,
    "edition" text,
    "is_srd" boolean DEFAULT false,
    "created_at" timestamptz DEFAULT now() NOT NULL,
    "updated_at" timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT "campaign_content_unique_idx" UNIQUE ("campaign_id", "content_type", "name", "source")
  )`,
  `CREATE TABLE IF NOT EXISTS "campaign_content_sources" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    "campaign_id" uuid NOT NULL,
    "source" text NOT NULL,
    "source_name" text NOT NULL,
    "source_group" text,
    "imported_at" timestamptz DEFAULT now() NOT NULL,
    "content_counts" jsonb,
    CONSTRAINT "campaign_content_sources_unique_idx" UNIQUE ("campaign_id", "source")
  )`,
  `DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'campaign_content_campaign_id_fk') THEN
      ALTER TABLE "campaign_content" ADD CONSTRAINT "campaign_content_campaign_id_fk"
        FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE CASCADE;
    END IF;
  END $$`,
  `DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'campaign_content_sources_campaign_id_fk') THEN
      ALTER TABLE "campaign_content_sources" ADD CONSTRAINT "campaign_content_sources_campaign_id_fk"
        FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE CASCADE;
    END IF;
  END $$`,
  `CREATE INDEX IF NOT EXISTS "campaign_content_type_idx" ON "campaign_content" ("campaign_id", "content_type")`,
  `CREATE INDEX IF NOT EXISTS "campaign_content_source_idx" ON "campaign_content" ("campaign_id", "source")`,
  `CREATE INDEX IF NOT EXISTS "campaign_content_name_idx" ON "campaign_content" ("name")`,
];

async function run() {
  console.log('Applying campaign_content migration...\n');
  for (const stmt of statements) {
    await sql.unsafe(stmt);
    console.log('✓', stmt.trim().slice(0, 70).replace(/\n\s+/g, ' '));
  }
  await sql.end();
  console.log('\n✅ Done');
}

run().catch(e => { console.error('❌', e.message); process.exit(1); });
