/**
 * Emergency migration fix script.
 *
 * Drizzle's migration tracker already has entries for 0002 and 0003 but the
 * actual tables were never created (e.g. because the journal was committed
 * before the migration ran). This script detects which tables are missing
 * and applies the correct CREATE TABLE statements.
 *
 * Run with:
 *   tsx src/db/migrations/apply-missing.ts
 */

import dotenv from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { existsSync, readFileSync } from 'fs';
import postgres from 'postgres';

const __dirname = dirname(fileURLToPath(import.meta.url));

// Load .env from multiple candidate locations
const candidates = [
  resolve(process.cwd(), '.env'),
  resolve(process.cwd(), '../../.env'),
  resolve(process.cwd(), '../../../.env'),
  resolve(__dirname, '../../../../.env'),
  resolve(__dirname, '../../../../../.env'),
];
for (const p of candidates) {
  if (existsSync(p)) {
    dotenv.config({ path: p, override: false });
    console.log(`Loaded env from: ${p}`);
    break;
  }
}

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error('❌ DATABASE_URL not set. Check your .env file.');
  process.exit(1);
}

const sql = postgres(DATABASE_URL, { max: 1 });

async function tableExists(tableName: string): Promise<boolean> {
  const rows = await sql`
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name   = ${tableName}
  `;
  return rows.length > 0;
}

async function applyMigrationFile(filename: string): Promise<void> {
  const migDir = resolve(__dirname, '.');
  const filepath = resolve(migDir, filename);
  if (!existsSync(filepath)) {
    console.error(`  ❌ File not found: ${filepath}`);
    return;
  }

  const raw = readFileSync(filepath, 'utf8');

  // Split on the drizzle statement-breakpoint marker
  const statements = raw
    .split('--> statement-breakpoint')
    .map((s) => s.trim())
    .filter(Boolean);

  console.log(`  Applying ${statements.length} statements from ${filename}…`);

  for (const stmt of statements) {
    try {
      await sql.unsafe(stmt);
    } catch (err: any) {
      // Silently skip "already exists" errors
      if (
        err?.code === '42P07' || // duplicate table
        err?.code === '42710' || // duplicate index
        err?.code === '42P06' // duplicate schema
      ) {
        // ignore
      } else {
        console.error(`  ⚠ Statement failed (${err?.code}): ${err?.message}`);
        console.error(`    Statement: ${stmt.slice(0, 120)}…`);
      }
    }
  }

  console.log(`  ✓ Done applying ${filename}`);
}

async function columnExists(tableName: string, columnName: string): Promise<boolean> {
  const rows = await sql`
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name   = ${tableName}
      AND column_name  = ${columnName}
  `;
  return rows.length > 0;
}

async function main() {
  console.log('\n🔧 NomenOmen — Apply Missing Migrations\n');

  // Check which sentinel tables are missing
  const checks: Array<{ table: string; migration: string }> = [
    { table: 'maps', migration: '0001_map_vtt_tables.sql' },
    { table: 'map_tokens', migration: '0001_map_vtt_tables.sql' },
    { table: 'classes_ref', migration: '0002_srd_tables.sql' },
    { table: 'spells', migration: '0002_srd_tables.sql' },
    { table: 'character_skills', migration: '0003_character_depth.sql' },
    { table: 'character_spells', migration: '0003_character_depth.sql' },
  ];

  const missingMigrations = new Set<string>();

  for (const { table, migration } of checks) {
    const exists = await tableExists(table);
    if (!exists) {
      console.log(`  ⚠ Table '${table}' is missing — will apply ${migration}`);
      missingMigrations.add(migration);
    } else {
      console.log(`  ✓ Table '${table}' exists`);
    }
  }

  // Check columns added by ALTER TABLE migrations (not detectable via table existence)
  const columnChecks: Array<{ table: string; column: string; migration: string }> = [
    { table: 'campaigns', column: 'active_map_id', migration: '0004_campaign_active_map.sql' },
    { table: 'maps', column: 'grid_offset_x', migration: '0005_grid_offset.sql' },
    { table: 'maps', column: 'grid_offset_y', migration: '0005_grid_offset.sql' },
    { table: 'map_tokens', column: 'color', migration: '0006_token_color.sql' },
    { table: 'maps', column: 'grid_opacity', migration: '0007_grid_opacity.sql' },
    { table: 'map_tokens', column: 'vision_range', migration: '0008_token_vision_range.sql' },
    { table: 'map_tokens', column: 'bestiary_id', migration: '0017_token_bestiary_id.sql' },
  ];

  for (const { table, column, migration } of columnChecks) {
    const exists = await columnExists(table, column);
    if (!exists) {
      console.log(`  ⚠ Column '${table}.${column}' is missing — will apply ${migration}`);
      missingMigrations.add(migration);
    } else {
      console.log(`  ✓ Column '${table}.${column}' exists`);
    }
  }

  if (missingMigrations.size === 0) {
    console.log('\n✅ All tables already exist. Nothing to do.\n');
  } else {
    console.log(`\nApplying ${missingMigrations.size} missing migration(s)…\n`);
    for (const migration of [...missingMigrations].sort()) {
      await applyMigrationFile(migration);
    }
    console.log('\n✅ Missing migrations applied successfully!\n');
    console.log('You can now run: pnpm db:seed\n');
  }

  await sql.end();
}

main().catch((err) => {
  console.error('\n❌ Fatal error:', err);
  process.exit(1);
});
