// ---------------------------------------------------------------------------
// Whitelisted users seed script
// ---------------------------------------------------------------------------
// Inserts (or updates) the fixed set of allowed users directly in the DB.
// No registration endpoint is exposed — this is the only way to create accounts.
//
// Run via:  pnpm --filter @nomenomen/server db:seed-users
// ---------------------------------------------------------------------------

import dotenv from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { existsSync } from 'fs';

const __dirname = dirname(fileURLToPath(import.meta.url));

const envCandidates = [
  resolve(process.cwd(), '.env'),
  resolve(process.cwd(), '../../.env'),
  resolve(process.cwd(), '../../../.env'),
  resolve(__dirname, '../../../../.env'),
  resolve(__dirname, '../../../../../.env'),
];

let loaded = false;
for (const p of envCandidates) {
  if (existsSync(p)) {
    dotenv.config({ path: p, override: false });
    if (!loaded) {
      console.log(`  Loading .env from: ${p}`);
      loaded = true;
    }
  }
}

if (!loaded) {
  console.warn('  ⚠ No .env file found — relying on process environment variables');
}

import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { eq } from 'drizzle-orm';
import bcrypt from 'bcrypt';

import * as schema from '../schema/index.js';
const { users } = schema;

// ---------------------------------------------------------------------------
// User definitions
// Passwords are hashed at seed time — never stored in plaintext.
// ---------------------------------------------------------------------------

const SALT_ROUNDS = 12;

const SEED_USERS = [
  { email: 'thorin.oakenshield@underhill.net', username: 'Thorin', password: 'Mithril#8472' },
  { email: 'arwen.undomiel@rivendell.elf', username: 'Arwen', password: 'Evenstar@3391' },
  { email: 'gandalf.grey@istari.maia', username: 'Gandalf', password: 'YouShallN0t!Pass' },
  { email: 'legolas.greenleaf@mirkwood.elf', username: 'Legolas', password: 'Arrow$5513' },
  { email: 'samwise.gamgee@bagend.shire', username: 'Samwise', password: 'Po7atoes!Precious' },
  { email: 'daenerys.stormborn@dragonstone.got', username: 'Daenerys', password: 'Drogon&7741' },
] as const;

// ---------------------------------------------------------------------------
// DB connection
// ---------------------------------------------------------------------------

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error('❌ DATABASE_URL environment variable is not set.');
  process.exit(1);
}

const sql = postgres(DATABASE_URL, { max: 3 });
const db = drizzle(sql, { schema });

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  console.log('🔐 Seeding whitelisted users...\n');

  let inserted = 0;
  let updated = 0;

  for (const u of SEED_USERS) {
    const email = u.email.toLowerCase();
    const passwordHash = await bcrypt.hash(u.password, SALT_ROUNDS);

    const existing = await db.query.users.findFirst({
      where: eq(users.email, email),
    });

    if (existing) {
      // Update password hash and username in case they changed
      await db
        .update(users)
        .set({ passwordHash, username: u.username, updatedAt: new Date() })
        .where(eq(users.email, email));
      console.log(`  ↺ Updated:  ${email}`);
      updated++;
    } else {
      await db.insert(users).values({ email, username: u.username, passwordHash });
      console.log(`  ✓ Inserted: ${email}`);
      inserted++;
    }
  }

  console.log(`\n✅ Done — ${inserted} inserted, ${updated} updated.\n`);
}

main()
  .catch((err) => {
    console.error('\n❌ seed-users failed:', err);
    process.exit(1);
  })
  .finally(() => sql.end());
