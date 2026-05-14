// ---------------------------------------------------------------------------
// Test Campaign Seed — Phase 6 of 5etools content system
// ---------------------------------------------------------------------------
// Creates a comprehensive test campaign "Legends of the Forgotten Realms"
// with Thorin as DM and 5 high-level characters (one per player).
//
// Run via: pnpm --filter @nomenomen/server db:seed-test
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
for (const p of envCandidates) {
  if (existsSync(p)) {
    dotenv.config({ path: p, override: false });
    break;
  }
}

import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { eq, and } from 'drizzle-orm';
import { randomBytes } from 'crypto';

import {
  users,
  campaigns,
  campaignPlayers,
  characters,
  characterAbilityScores,
  characterClasses,
} from '../schema/index.js';

// ── DB connection ────────────────────────────────────────────────────────────

const DATABASE_URL = process.env['DATABASE_URL'];
if (!DATABASE_URL) {
  console.error('❌ DATABASE_URL not set');
  process.exit(1);
}
const sql = postgres(DATABASE_URL, { max: 5 });
const db = drizzle(sql, {
  schema: {
    users,
    campaigns,
    campaignPlayers,
    characters,
    characterAbilityScores,
    characterClasses,
  },
});

// ── Helpers ──────────────────────────────────────────────────────────────────

function inviteCode(): string {
  return randomBytes(6).toString('hex').toUpperCase();
}

async function findUser(email: string): Promise<{ id: string; username: string } | null> {
  const u = await db.query.users.findFirst({
    where: eq(users.email, email),
    columns: { id: true, username: true },
  });
  return u ?? null;
}

interface CharacterDef {
  userId: string;
  name: string;
  race: string;
  background: string;
  level: number;
  hitPointsMax: number;
  armorClass: number;
  classes: Array<{ name: string; subclass?: string; level: number; isPrimary: boolean }>;
  abilities: {
    str: number; dex: number; con: number; int: number; wis: number; cha: number;
  };
  proficiencyBonus: number;
}

async function upsertCharacter(def: CharacterDef): Promise<string> {
  // Check if character already exists
  const existing = await db.query.characters.findFirst({
    where: and(eq(characters.userId, def.userId), eq(characters.name, def.name)),
    columns: { id: true },
  });

  let characterId: string;

  if (existing) {
    await db
      .update(characters)
      .set({
        race: def.race,
        background: def.background,
        level: def.level,
        hitPointsMax: def.hitPointsMax,
        hitPointsCurrent: def.hitPointsMax,
        armorClass: def.armorClass,
        proficiencyBonus: def.proficiencyBonus,
        updatedAt: new Date(),
      })
      .where(eq(characters.id, existing.id));
    characterId = existing.id;
    console.log(`  ↺ Updated character: ${def.name}`);
  } else {
    const [created] = await db
      .insert(characters)
      .values({
        userId: def.userId,
        name: def.name,
        race: def.race,
        background: def.background,
        level: def.level,
        hitPointsMax: def.hitPointsMax,
        hitPointsCurrent: def.hitPointsMax,
        armorClass: def.armorClass,
        proficiencyBonus: def.proficiencyBonus,
        speed: { walk: 30 },
        source: 'manual',
      })
      .returning({ id: characters.id });
    if (!created) throw new Error(`Failed to create character ${def.name}`);
    characterId = created.id;
    console.log(`  ✓ Created character: ${def.name}`);
  }

  // Upsert ability scores
  const existingAbilities = await db.query.characterAbilityScores.findFirst({
    where: eq(characterAbilityScores.characterId, characterId),
    columns: { characterId: true },
  });
  if (existingAbilities) {
    await db
      .update(characterAbilityScores)
      .set({
        strength: def.abilities.str,
        dexterity: def.abilities.dex,
        constitution: def.abilities.con,
        intelligence: def.abilities.int,
        wisdom: def.abilities.wis,
        charisma: def.abilities.cha,
      })
      .where(eq(characterAbilityScores.characterId, characterId));
  } else {
    await db.insert(characterAbilityScores).values({
      characterId,
      strength: def.abilities.str,
      dexterity: def.abilities.dex,
      constitution: def.abilities.con,
      intelligence: def.abilities.int,
      wisdom: def.abilities.wis,
      charisma: def.abilities.cha,
    });
  }

  // Upsert classes — delete existing and re-insert
  await db.delete(characterClasses).where(eq(characterClasses.characterId, characterId));
  for (const cls of def.classes) {
    await db.insert(characterClasses).values({
      characterId,
      className: cls.name,
      subclassName: cls.subclass ?? null,
      level: cls.level,
      isPrimary: cls.isPrimary,
    });
  }

  return characterId;
}

// ── Main seed ────────────────────────────────────────────────────────────────

async function main() {
  console.log('\n🌱 Seeding test campaign...\n');

  // ── Find users ─────────────────────────────────────────────────────────────
  const thorin = await findUser('thorin.oakenshield@underhill.net');
  const arwen = await findUser('arwen.undomiel@rivendell.elf');
  const gandalf = await findUser('gandalf.grey@istari.maia');
  const legolas = await findUser('legolas.greenleaf@mirkwood.elf');
  const samwise = await findUser('samwise.gamgee@bagend.shire');
  const daenerys = await findUser('daenerys.stormborn@dragonstone.got');

  const missing = [
    ['Thorin', thorin], ['Arwen', arwen], ['Gandalf', gandalf],
    ['Legolas', legolas], ['Samwise', samwise], ['Daenerys', daenerys],
  ].filter(([, u]) => !u).map(([name]) => name);

  if (missing.length > 0) {
    console.error(`❌ Missing users: ${missing.join(', ')}`);
    console.error('   Run seed-users.ts first: pnpm --filter @nomenomen/server db:seed-users');
    process.exit(1);
  }

  // ── Create or update campaign ──────────────────────────────────────────────
  const CAMPAIGN_NAME = 'Legends of the Forgotten Realms';
  let campaignId: string;

  const existingCampaign = await db.query.campaigns.findFirst({
    where: and(
      eq(campaigns.name, CAMPAIGN_NAME),
      eq(campaigns.dmUserId, thorin!.id),
    ),
    columns: { id: true },
  });

  if (existingCampaign) {
    campaignId = existingCampaign.id;
    console.log(`  ↺ Campaign already exists: ${CAMPAIGN_NAME} (${campaignId})`);
  } else {
    const [created] = await db
      .insert(campaigns)
      .values({
        name: CAMPAIGN_NAME,
        description:
          'A legendary test campaign for NomenOmen — featuring heroes of the highest order, spanning all classes and playstyles.',
        dmUserId: thorin!.id,
        inviteCode: inviteCode(),
        status: 'active',
        levelingMode: 'milestone',
        settings: {},
      })
      .returning({ id: campaigns.id });
    if (!created) throw new Error('Failed to create campaign');
    campaignId = created.id;
    console.log(`  ✓ Created campaign: ${CAMPAIGN_NAME} (${campaignId})`);
  }

  // ── Add all users as campaign players ────────────────────────────────────
  const playerUsers = [
    { user: thorin!, role: 'dm' as const },
    { user: arwen!, role: 'player' as const },
    { user: gandalf!, role: 'player' as const },
    { user: legolas!, role: 'player' as const },
    { user: samwise!, role: 'player' as const },
    { user: daenerys!, role: 'player' as const },
  ];

  for (const { user, role } of playerUsers) {
    const existing = await db.query.campaignPlayers.findFirst({
      where: and(
        eq(campaignPlayers.campaignId, campaignId),
        eq(campaignPlayers.userId, user.id),
      ),
      columns: { campaignId: true },
    });
    if (!existing) {
      await db.insert(campaignPlayers).values({
        campaignId,
        userId: user.id,
        role,
      });
      console.log(`  ✓ Added player: ${user.username}`);
    } else {
      console.log(`  ↺ Player already in campaign: ${user.username}`);
    }
  }

  // ── Create characters ─────────────────────────────────────────────────────

  console.log('\n  Creating characters...\n');

  // Arwen — Level 20 Wizard (School of Evocation)
  const elaraId = await upsertCharacter({
    userId: arwen!.id,
    name: 'Elara Stormweaver',
    race: 'Human',
    background: 'Sage',
    level: 20,
    hitPointsMax: 104, // 8 + 19×5 = 103 avg, +20 CON mod (12→+1×20=+20) ≈ 104
    armorClass: 12, // Mage Armor 15 or base DEX
    proficiencyBonus: 6,
    classes: [
      { name: 'Wizard', subclass: 'School of Evocation', level: 20, isPrimary: true },
    ],
    abilities: { str: 8, dex: 14, con: 16, int: 20, wis: 14, cha: 12 },
  });

  // Gandalf — Level 14 Fighter (Champion) / Level 6 Warlock (Fiend)
  const brennanId = await upsertCharacter({
    userId: gandalf!.id,
    name: 'Brennan Ironfist',
    race: 'Human',
    background: 'Soldier',
    level: 20,
    hitPointsMax: 198, // Fighter d10 + Warlock d8 with high CON
    armorClass: 18, // Plate armor
    proficiencyBonus: 6,
    classes: [
      { name: 'Fighter', subclass: 'Champion', level: 14, isPrimary: true },
      { name: 'Warlock', subclass: 'The Fiend', level: 6, isPrimary: false },
    ],
    abilities: { str: 20, dex: 12, con: 18, int: 10, wis: 12, cha: 16 },
  });

  // Legolas — Level 20 Ranger (Hunter)
  const sylvaraId = await upsertCharacter({
    userId: legolas!.id,
    name: 'Sylvara Swiftarrow',
    race: 'Elf',
    background: 'Outlander',
    level: 20,
    hitPointsMax: 160, // d10 + high DEX/CON
    armorClass: 17, // Studded Leather + DEX +4
    proficiencyBonus: 6,
    classes: [
      { name: 'Ranger', subclass: 'Hunter', level: 20, isPrimary: true },
    ],
    abilities: { str: 12, dex: 20, con: 16, int: 14, wis: 18, cha: 10 },
  });

  // Samwise — Level 15 Cleric (Life Domain) / Level 5 Paladin (Oath of Devotion)
  const aldricId = await upsertCharacter({
    userId: samwise!.id,
    name: 'Brother Aldric',
    race: 'Human',
    background: 'Acolyte',
    level: 20,
    hitPointsMax: 196, // Heavy armor, high CON
    armorClass: 20, // Plate + Shield
    proficiencyBonus: 6,
    classes: [
      { name: 'Cleric', subclass: 'Life Domain', level: 15, isPrimary: true },
      { name: 'Paladin', subclass: 'Oath of Devotion', level: 5, isPrimary: false },
    ],
    abilities: { str: 18, dex: 10, con: 16, int: 12, wis: 20, cha: 16 },
  });

  // Daenerys — Level 20 Sorcerer (Draconic Bloodline)
  const zaraId = await upsertCharacter({
    userId: daenerys!.id,
    name: 'Zara Emberdawn',
    race: 'Tiefling',
    background: 'Noble',
    level: 20,
    hitPointsMax: 126, // d6 + CON mod × 20
    armorClass: 13, // Draconic Resilience (13 + DEX mod)
    proficiencyBonus: 6,
    classes: [
      { name: 'Sorcerer', subclass: 'Draconic Bloodline', level: 20, isPrimary: true },
    ],
    abilities: { str: 8, dex: 14, con: 16, int: 12, wis: 12, cha: 20 },
  });

  // ── Assign characters to campaign players ─────────────────────────────────
  const assignments: Array<{ userId: string; characterId: string }> = [
    { userId: arwen!.id, characterId: elaraId },
    { userId: gandalf!.id, characterId: brennanId },
    { userId: legolas!.id, characterId: sylvaraId },
    { userId: samwise!.id, characterId: aldricId },
    { userId: daenerys!.id, characterId: zaraId },
  ];

  for (const { userId, characterId } of assignments) {
    await db
      .update(campaignPlayers)
      .set({ characterId })
      .where(
        and(
          eq(campaignPlayers.campaignId, campaignId),
          eq(campaignPlayers.userId, userId),
        ),
      );
  }
  console.log('\n  ✓ Characters assigned to campaign players');

  console.log('\n✅ Test campaign seeded successfully!');
  console.log(`\n  Campaign: ${CAMPAIGN_NAME}`);
  console.log(`  Campaign ID: ${campaignId}`);
  console.log(`  DM: Thorin`);
  console.log(`  Players: Arwen (Wizard), Gandalf (Fighter/Warlock), Legolas (Ranger), Samwise (Cleric/Paladin), Daenerys (Sorcerer)`);
}

main()
  .catch((err) => {
    console.error('\n❌ Test campaign seed failed:', err);
    process.exit(1);
  })
  .finally(() => sql.end());
