// ---------------------------------------------------------------------------
// Test Campaign Seed — Phase 6 of 5etools content system
// ---------------------------------------------------------------------------
// Creates a comprehensive test campaign "Legends of the Forgotten Realms"
// with Thorin as DM and 5 high-level characters (one per player).
// Each character has full depth data: spells, attacks, items, skills,
// spell slots, proficiencies, features, resources, and currencies.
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
  characterSkills,
  characterSpells,
  characterSpellSlots,
  characterAttacks,
  characterItems,
  characterFeatures,
  characterResources,
  characterCurrencies,
  characterProficiencies,
  srdSpells,
  srdItems,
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
    characterSkills,
    characterSpells,
    characterSpellSlots,
    characterAttacks,
    characterItems,
    characterFeatures,
    characterResources,
    characterCurrencies,
    characterProficiencies,
    srdSpells,
    srdItems,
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

/** Look up an SRD spell by name. Returns null if not found. */
async function findSpell(name: string): Promise<{ id: string } | null> {
  const s = await db.query.srdSpells.findFirst({
    where: eq(srdSpells.name, name),
    columns: { id: true },
  });
  return s ?? null;
}

/** Look up an SRD item by name. Returns null if not found. */
async function findItem(name: string): Promise<{ id: string } | null> {
  const i = await db.query.srdItems.findFirst({
    where: eq(srdItems.name, name),
    columns: { id: true },
  });
  return i ?? null;
}

interface CharacterDef {
  userId: string;
  name: string;
  race: string;
  subrace?: string;
  background: string;
  alignment?: string;
  level: number;
  hitPointsMax: number;
  armorClass: number;
  classes: Array<{ name: string; subclass?: string; level: number; isPrimary: boolean }>;
  abilities: {
    str: number; dex: number; con: number; int: number; wis: number; cha: number;
  };
  saveProficiencies: {
    str: boolean; dex: boolean; con: boolean; int: boolean; wis: boolean; cha: boolean;
  };
  proficiencyBonus: number;
  speed?: Record<string, number>;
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
        subrace: def.subrace ?? null,
        background: def.background,
        alignment: def.alignment ?? null,
        level: def.level,
        hitPointsMax: def.hitPointsMax,
        hitPointsCurrent: def.hitPointsMax,
        armorClass: def.armorClass,
        proficiencyBonus: def.proficiencyBonus,
        speed: def.speed ?? { walk: 30 },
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
        subrace: def.subrace ?? null,
        background: def.background,
        alignment: def.alignment ?? null,
        level: def.level,
        hitPointsMax: def.hitPointsMax,
        hitPointsCurrent: def.hitPointsMax,
        armorClass: def.armorClass,
        proficiencyBonus: def.proficiencyBonus,
        speed: def.speed ?? { walk: 30 },
        source: 'manual',
      })
      .returning({ id: characters.id });
    if (!created) throw new Error(`Failed to create character ${def.name}`);
    characterId = created.id;
    console.log(`  ✓ Created character: ${def.name}`);
  }

  // Upsert ability scores (with save proficiencies)
  const existingAbilities = await db.query.characterAbilityScores.findFirst({
    where: eq(characterAbilityScores.characterId, characterId),
    columns: { characterId: true },
  });
  const abilityData = {
    strength: def.abilities.str,
    dexterity: def.abilities.dex,
    constitution: def.abilities.con,
    intelligence: def.abilities.int,
    wisdom: def.abilities.wis,
    charisma: def.abilities.cha,
    strengthSaveProficient: def.saveProficiencies.str,
    dexteritySaveProficient: def.saveProficiencies.dex,
    constitutionSaveProficient: def.saveProficiencies.con,
    intelligenceSaveProficient: def.saveProficiencies.int,
    wisdomSaveProficient: def.saveProficiencies.wis,
    charismaSaveProficient: def.saveProficiencies.cha,
  };
  if (existingAbilities) {
    await db.update(characterAbilityScores).set(abilityData)
      .where(eq(characterAbilityScores.characterId, characterId));
  } else {
    await db.insert(characterAbilityScores).values({ characterId, ...abilityData });
  }

  // Upsert classes — delete existing and re-insert
  await db.delete(characterClasses).where(eq(characterClasses.characterId, characterId));
  const classIds: Record<string, string> = {};
  for (const cls of def.classes) {
    const [inserted] = await db.insert(characterClasses).values({
      characterId,
      className: cls.name,
      subclassName: cls.subclass ?? null,
      level: cls.level,
      isPrimary: cls.isPrimary,
    }).returning({ id: characterClasses.id });
    if (inserted) classIds[cls.name] = inserted.id;
  }

  return characterId;
}

// ── Character depth helpers ──────────────────────────────────────────────────

/** Delete all depth data for a character (idempotent re-seed). */
async function clearCharacterDepth(characterId: string): Promise<void> {
  await db.delete(characterSkills).where(eq(characterSkills.characterId, characterId));
  await db.delete(characterAttacks).where(eq(characterAttacks.characterId, characterId));
  await db.delete(characterSpells).where(eq(characterSpells.characterId, characterId));
  await db.delete(characterSpellSlots).where(eq(characterSpellSlots.characterId, characterId));
  await db.delete(characterItems).where(eq(characterItems.characterId, characterId));
  await db.delete(characterFeatures).where(eq(characterFeatures.characterId, characterId));
  await db.delete(characterResources).where(eq(characterResources.characterId, characterId));
  await db.delete(characterProficiencies).where(eq(characterProficiencies.characterId, characterId));
  // currencies: upsert instead of delete
}

interface SkillDef { name: string; proficient: boolean; expertise?: boolean }
interface SpellDef { name: string; known?: boolean; inSpellbook?: boolean; prepared?: boolean; alwaysPrepared?: boolean; source?: string; sourceClassName?: string }
interface SpellSlotDef { slotLevel: number; total: number; used?: number }
interface AttackDef {
  name: string; attackType: string; ability: string; proficient?: boolean;
  magicBonus?: number; damageDice: string; damageType: string;
  damageAbility?: string; reachRange?: string; properties?: Record<string, unknown>;
  notes?: string;
}
interface ItemDef { srdName?: string; customName?: string; quantity?: number; equipped?: boolean; attuned?: boolean; notes?: string }
interface FeatureDef { name: string; description?: string; source?: string; usesMax?: number; usesRemaining?: number; recharge?: string; actionType?: string }
interface ResourceDef { name: string; current: number; max: number; recharge: string; source?: string }
interface ProfDef { type: string; name: string; source?: string }
interface CurrencyDef { copper?: number; silver?: number; electrum?: number; gold?: number; platinum?: number }

async function seedSkills(characterId: string, skills: SkillDef[]): Promise<void> {
  for (const s of skills) {
    await db.insert(characterSkills).values({
      characterId,
      skillName: s.name,
      proficient: s.proficient,
      expertise: s.expertise ?? false,
    });
  }
}

async function seedSpells(characterId: string, classIds: Record<string, string>, spells: SpellDef[]): Promise<void> {
  for (const s of spells) {
    const spell = await findSpell(s.name);
    if (!spell) {
      console.log(`    ⚠ Spell not found in SRD: ${s.name} — skipping`);
      continue;
    }
    await db.insert(characterSpells).values({
      characterId,
      spellId: spell.id,
      known: s.known ?? false,
      inSpellbook: s.inSpellbook ?? false,
      prepared: s.prepared ?? false,
      alwaysPrepared: s.alwaysPrepared ?? false,
      source: s.source ?? 'class',
      sourceClassId: s.sourceClassName ? (classIds[s.sourceClassName] ?? null) : null,
    });
  }
}

async function seedSpellSlots(characterId: string, slots: SpellSlotDef[]): Promise<void> {
  for (const s of slots) {
    await db.insert(characterSpellSlots).values({
      characterId,
      slotLevel: s.slotLevel,
      total: s.total,
      used: s.used ?? 0,
    });
  }
}

async function seedAttacks(characterId: string, attacks: AttackDef[]): Promise<void> {
  for (const a of attacks) {
    await db.insert(characterAttacks).values({
      characterId,
      name: a.name,
      attackType: a.attackType,
      ability: a.ability,
      proficient: a.proficient ?? true,
      magicBonus: a.magicBonus ?? 0,
      damageDice: a.damageDice,
      damageType: a.damageType,
      damageAbility: a.damageAbility ?? a.ability,
      reachRange: a.reachRange ?? '5 ft',
      properties: a.properties ?? {},
      notes: a.notes ?? null,
    });
  }
}

async function seedItems(characterId: string, items: ItemDef[]): Promise<void> {
  for (const i of items) {
    let srdItemId: string | null = null;
    if (i.srdName) {
      const found = await findItem(i.srdName);
      if (found) srdItemId = found.id;
      else console.log(`    ⚠ Item not found in SRD: ${i.srdName} — inserting as custom`);
    }
    await db.insert(characterItems).values({
      characterId,
      itemId: srdItemId,
      customName: i.customName ?? null,
      quantity: i.quantity ?? 1,
      equipped: i.equipped ?? false,
      attuned: i.attuned ?? false,
      notes: i.notes ?? null,
    });
  }
}

async function seedFeatures(characterId: string, features: FeatureDef[]): Promise<void> {
  for (const f of features) {
    await db.insert(characterFeatures).values({
      characterId,
      name: f.name,
      description: f.description ?? null,
      source: f.source ?? 'class',
      usesMax: f.usesMax ?? null,
      usesRemaining: f.usesRemaining ?? f.usesMax ?? null,
      recharge: f.recharge ?? 'none',
      actionType: f.actionType ?? null,
    });
  }
}

async function seedResources(characterId: string, resources: ResourceDef[]): Promise<void> {
  for (const r of resources) {
    await db.insert(characterResources).values({
      characterId,
      name: r.name,
      current: r.current,
      max: r.max,
      recharge: r.recharge,
      source: r.source ?? null,
    });
  }
}

async function seedProficiencies(characterId: string, profs: ProfDef[]): Promise<void> {
  for (const p of profs) {
    await db.insert(characterProficiencies).values({
      characterId,
      type: p.type,
      name: p.name,
      source: p.source ?? null,
    });
  }
}

async function seedCurrencies(characterId: string, c: CurrencyDef): Promise<void> {
  const existing = await db.query.characterCurrencies.findFirst({
    where: eq(characterCurrencies.characterId, characterId),
    columns: { characterId: true },
  });
  const data = {
    copper: c.copper ?? 0,
    silver: c.silver ?? 0,
    electrum: c.electrum ?? 0,
    gold: c.gold ?? 0,
    platinum: c.platinum ?? 0,
  };
  if (existing) {
    await db.update(characterCurrencies).set(data).where(eq(characterCurrencies.characterId, characterId));
  } else {
    await db.insert(characterCurrencies).values({ characterId, ...data });
  }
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

  // ══════════════════════════════════════════════════════════════════════════
  // CHARACTER 1: Elara Stormweaver — Level 20 Wizard (School of Evocation)
  // ══════════════════════════════════════════════════════════════════════════

  console.log('\n  Creating characters...\n');

  const elaraId = await upsertCharacter({
    userId: arwen!.id,
    name: 'Elara Stormweaver',
    race: 'Human',
    background: 'Sage',
    alignment: 'Neutral Good',
    level: 20,
    hitPointsMax: 122,  // 6 + 19*3(avg d6) + 20*3(CON +3) = 6+57+60 = 123 ≈ 122
    armorClass: 15,     // Mage Armor (13 + DEX +2)
    proficiencyBonus: 6,
    saveProficiencies: { str: false, dex: false, con: false, int: true, wis: true, cha: false }, // Wizard saves: INT, WIS
    classes: [
      { name: 'Wizard', subclass: 'School of Evocation', level: 20, isPrimary: true },
    ],
    abilities: { str: 8, dex: 14, con: 16, int: 20, wis: 14, cha: 12 },
  });

  // Get class IDs for spell source attribution
  const elaraClasses = await db.query.characterClasses.findMany({
    where: eq(characterClasses.characterId, elaraId),
    columns: { id: true, className: true },
  });
  const elaraClassIds: Record<string, string> = {};
  for (const c of elaraClasses) elaraClassIds[c.className] = c.id;

  await clearCharacterDepth(elaraId);

  // Skills: Wizard + Sage background
  await seedSkills(elaraId, [
    { name: 'Arcana', proficient: true, expertise: true },       // Wizard + expertise from level
    { name: 'History', proficient: true },                        // Sage
    { name: 'Investigation', proficient: true },                  // Wizard
    { name: 'Insight', proficient: true },                        // Sage
  ]);

  // Spells: Wizard 20 — 5 cantrips, massive spellbook
  await seedSpells(elaraId, elaraClassIds, [
    // Cantrips (5 known)
    { name: 'Fire Bolt', known: true, prepared: true, sourceClassName: 'Wizard' },
    { name: 'Mage Hand', known: true, prepared: true, sourceClassName: 'Wizard' },
    { name: 'Prestidigitation', known: true, prepared: true, sourceClassName: 'Wizard' },
    { name: 'Shocking Grasp', known: true, prepared: true, sourceClassName: 'Wizard' },
    { name: 'Minor Illusion', known: true, prepared: true, sourceClassName: 'Wizard' },
    // Spellbook (Wizard learns 2 per level = 44 spells in book, + 6 initial = ~50)
    // Prepared: INT mod + Wizard level = 5 + 20 = 25 prepared
    { name: 'Shield', inSpellbook: true, prepared: true, sourceClassName: 'Wizard' },
    { name: 'Magic Missile', inSpellbook: true, prepared: true, sourceClassName: 'Wizard' },
    { name: 'Detect Magic', inSpellbook: true, prepared: true, sourceClassName: 'Wizard' },
    { name: 'Burning Hands', inSpellbook: true, prepared: true, sourceClassName: 'Wizard' },
    { name: 'Sleep', inSpellbook: true, prepared: false, sourceClassName: 'Wizard' },
    { name: 'Identify', inSpellbook: true, prepared: false, sourceClassName: 'Wizard' },
    { name: 'Color Spray', inSpellbook: true, prepared: false, sourceClassName: 'Wizard' },
    { name: 'Misty Step', inSpellbook: true, prepared: true, sourceClassName: 'Wizard' },
    { name: 'Scorching Ray', inSpellbook: true, prepared: true, sourceClassName: 'Wizard' },
    { name: 'Hold Person', inSpellbook: true, prepared: true, sourceClassName: 'Wizard' },
    { name: 'Invisibility', inSpellbook: true, prepared: true, sourceClassName: 'Wizard' },
    { name: 'Web', inSpellbook: true, prepared: false, sourceClassName: 'Wizard' },
    { name: 'Suggestion', inSpellbook: true, prepared: false, sourceClassName: 'Wizard' },
    { name: 'Flaming Sphere', inSpellbook: true, prepared: false, sourceClassName: 'Wizard' },
    { name: 'Fireball', inSpellbook: true, prepared: true, sourceClassName: 'Wizard' },
    { name: 'Lightning Bolt', inSpellbook: true, prepared: true, sourceClassName: 'Wizard' },
    { name: 'Counterspell', inSpellbook: true, prepared: true, sourceClassName: 'Wizard' },
    { name: 'Haste', inSpellbook: true, prepared: true, sourceClassName: 'Wizard' },
    { name: 'Slow', inSpellbook: true, prepared: false, sourceClassName: 'Wizard' },
    { name: 'Hypnotic Pattern', inSpellbook: true, prepared: false, sourceClassName: 'Wizard' },
    { name: 'Fear', inSpellbook: true, prepared: false, sourceClassName: 'Wizard' },
    { name: 'Ice Storm', inSpellbook: true, prepared: true, sourceClassName: 'Wizard' },
    { name: 'Polymorph', inSpellbook: true, prepared: true, sourceClassName: 'Wizard' },
    { name: 'Banishment', inSpellbook: true, prepared: true, sourceClassName: 'Wizard' },
    { name: 'Greater Invisibility', inSpellbook: true, prepared: true, sourceClassName: 'Wizard' },
    { name: 'Dimension Door', inSpellbook: true, prepared: false, sourceClassName: 'Wizard' },
    { name: 'Wall of Fire', inSpellbook: true, prepared: false, sourceClassName: 'Wizard' },
    { name: 'Cone of Cold', inSpellbook: true, prepared: true, sourceClassName: 'Wizard' },
    { name: 'Hold Monster', inSpellbook: true, prepared: true, sourceClassName: 'Wizard' },
    { name: 'Wall of Force', inSpellbook: true, prepared: true, sourceClassName: 'Wizard' },
    { name: 'Teleportation Circle', inSpellbook: true, prepared: false, sourceClassName: 'Wizard' },
    { name: 'Scrying', inSpellbook: true, prepared: false, sourceClassName: 'Wizard' },
    { name: 'Chain Lightning', inSpellbook: true, prepared: true, sourceClassName: 'Wizard' },
    { name: 'Finger of Death', inSpellbook: true, prepared: false, sourceClassName: 'Wizard' },
    { name: 'Plane Shift', inSpellbook: true, prepared: false, sourceClassName: 'Wizard' },
    { name: 'Sunburst', inSpellbook: true, prepared: false, sourceClassName: 'Wizard' },
    { name: 'Dominate Monster', inSpellbook: true, prepared: false, sourceClassName: 'Wizard' },
    { name: 'Meteor Swarm', inSpellbook: true, prepared: true, sourceClassName: 'Wizard' },
    { name: 'Wish', inSpellbook: true, prepared: true, sourceClassName: 'Wizard' },
    { name: 'Power Word Kill', inSpellbook: true, prepared: false, sourceClassName: 'Wizard' },
  ]);

  // Spell Slots: Wizard 20 (full caster)
  await seedSpellSlots(elaraId, [
    { slotLevel: 1, total: 4 }, { slotLevel: 2, total: 3 }, { slotLevel: 3, total: 3 },
    { slotLevel: 4, total: 3 }, { slotLevel: 5, total: 3 }, { slotLevel: 6, total: 2 },
    { slotLevel: 7, total: 2 }, { slotLevel: 8, total: 1 }, { slotLevel: 9, total: 1 },
  ]);

  // Attacks
  await seedAttacks(elaraId, [
    { name: 'Fire Bolt', attackType: 'ranged_spell', ability: 'int', damageDice: '4d10', damageType: 'fire', damageAbility: 'none', reachRange: '120 ft', notes: 'Cantrip — 4 dice at level 17+' },
    { name: 'Shocking Grasp', attackType: 'melee_spell', ability: 'int', damageDice: '4d8', damageType: 'lightning', damageAbility: 'none', reachRange: 'Touch', notes: 'Advantage vs metal armor; target can\'t take reactions' },
    { name: 'Dagger', attackType: 'melee_weapon', ability: 'dex', damageDice: '1d4', damageType: 'piercing', damageAbility: 'dex', reachRange: '5 ft / 20/60 ft', properties: { finesse: true, light: true, thrown: true } },
    { name: 'Quarterstaff', attackType: 'melee_weapon', ability: 'str', damageDice: '1d6', damageType: 'bludgeoning', damageAbility: 'str', reachRange: '5 ft', properties: { versatile: '1d8' } },
  ]);

  // Items
  await seedItems(elaraId, [
    { srdName: 'Quarterstaff', equipped: true, notes: 'Arcane focus' },
    { srdName: 'Dagger', quantity: 2, equipped: true },
    { customName: 'Spellbook', equipped: true, notes: 'Contains all known wizard spells' },
    { customName: 'Component Pouch', equipped: true },
    { srdName: 'Backpack', equipped: true },
    { srdName: 'Rope, Hempen (50 feet)' },
    { customName: 'Robe of the Archmagi', equipped: true, attuned: true, notes: 'AC 15 + advantage on saves vs spells + spell DC/attack +2' },
    { srdName: 'Wand of Magic Missiles', equipped: true },
    { srdName: 'Headband of Intellect', notes: 'Not needed — INT already 20' },
    { srdName: 'Potion of Greater Healing', quantity: 3 },
    { srdName: 'Bag of Holding', equipped: true },
    { customName: 'Pearl of Power', equipped: true, attuned: true, notes: 'Regain one 3rd-level spell slot per day' },
  ]);

  // Features
  await seedFeatures(elaraId, [
    { name: 'Arcane Recovery', description: 'Recover spell slots on short rest (up to half wizard level, round up). Max slot = 5th.', source: 'class', usesMax: 1, usesRemaining: 1, recharge: 'long_rest', actionType: 'passive' },
    { name: 'Sculpt Spells', description: 'When casting evocation spells, choose WIS mod creatures (min 1) to automatically save and take no damage.', source: 'class', actionType: 'passive' },
    { name: 'Potent Cantrip', description: 'Creatures that save against your cantrips take half damage.', source: 'class', actionType: 'passive' },
    { name: 'Empowered Evocation', description: 'Add INT modifier to damage of wizard evocation spells.', source: 'class', actionType: 'passive' },
    { name: 'Overchannel', description: 'When casting wizard spell of 5th level or lower, deal max damage. After first use, 2d12 necrotic self-damage per use (stacking).', source: 'class', usesMax: 1, usesRemaining: 1, recharge: 'long_rest', actionType: 'passive' },
    { name: 'Spell Mastery', description: 'Choose one 1st-level and one 2nd-level wizard spell. Cast them at their lowest level without expending a slot. (Shield, Misty Step)', source: 'class', actionType: 'passive' },
    { name: 'Signature Spells', description: 'Choose two 3rd-level wizard spells. Always prepared, cast each once per short rest without a slot. (Counterspell, Fireball)', source: 'class', usesMax: 2, usesRemaining: 2, recharge: 'short_rest', actionType: 'passive' },
  ]);

  // Resources
  await seedResources(elaraId, [
    { name: 'Arcane Recovery', current: 1, max: 1, recharge: 'long_rest', source: 'Wizard' },
    { name: 'Pearl of Power', current: 1, max: 1, recharge: 'dawn', source: 'Item' },
  ]);

  // Proficiencies
  await seedProficiencies(elaraId, [
    { type: 'weapon', name: 'Daggers', source: 'class' },
    { type: 'weapon', name: 'Darts', source: 'class' },
    { type: 'weapon', name: 'Slings', source: 'class' },
    { type: 'weapon', name: 'Quarterstaffs', source: 'class' },
    { type: 'weapon', name: 'Light Crossbows', source: 'class' },
    { type: 'language', name: 'Common', source: 'race' },
    { type: 'language', name: 'Elvish', source: 'race' },
    { type: 'language', name: 'Draconic', source: 'background' },
    { type: 'language', name: 'Celestial', source: 'background' },
  ]);

  // Currencies (a level 20 wizard would have significant wealth)
  await seedCurrencies(elaraId, { gold: 4500, platinum: 120, silver: 50 });

  console.log('  ✓ Elara Stormweaver — fully built (Wizard 20)');

  // ══════════════════════════════════════════════════════════════════════════
  // CHARACTER 2: Brennan Ironfist — Fighter 14 (Champion) / Warlock 6 (Fiend)
  // ══════════════════════════════════════════════════════════════════════════

  const brennanId = await upsertCharacter({
    userId: gandalf!.id,
    name: 'Brennan Ironfist',
    race: 'Human',
    background: 'Soldier',
    alignment: 'Lawful Neutral',
    level: 20,
    hitPointsMax: 204,  // Fighter: 10 + 13*6 + Warlock: 6*5 + CON +4 *20 = 10+78+30+80 = 198 ≈ 204
    armorClass: 20,     // Plate (18) + Shield (2)
    proficiencyBonus: 6,
    saveProficiencies: { str: true, dex: false, con: true, int: false, wis: false, cha: false }, // Fighter saves: STR, CON
    classes: [
      { name: 'Fighter', subclass: 'Champion', level: 14, isPrimary: true },
      { name: 'Warlock', subclass: 'The Fiend', level: 6, isPrimary: false },
    ],
    abilities: { str: 20, dex: 12, con: 18, int: 10, wis: 12, cha: 16 },
  });

  const brennanClasses = await db.query.characterClasses.findMany({
    where: eq(characterClasses.characterId, brennanId),
    columns: { id: true, className: true },
  });
  const brennanClassIds: Record<string, string> = {};
  for (const c of brennanClasses) brennanClassIds[c.className] = c.id;

  await clearCharacterDepth(brennanId);

  await seedSkills(brennanId, [
    { name: 'Athletics', proficient: true },        // Fighter
    { name: 'Intimidation', proficient: true },      // Soldier
    { name: 'Perception', proficient: true },         // Fighter
    { name: 'Deception', proficient: true },          // Warlock
  ]);

  // Warlock 6 knows 7 spells + 3 cantrips. Pact of the Blade.
  await seedSpells(brennanId, brennanClassIds, [
    // Warlock cantrips (3)
    { name: 'Eldritch Blast', known: true, prepared: true, sourceClassName: 'Warlock' },
    { name: 'Prestidigitation', known: true, prepared: true, sourceClassName: 'Warlock' },
    { name: 'Chill Touch', known: true, prepared: true, sourceClassName: 'Warlock' },
    // Warlock spells known (7 at level 6)
    { name: 'Hex', known: true, prepared: true, sourceClassName: 'Warlock' },
    { name: 'Shield', known: true, prepared: true, source: 'subclass', sourceClassName: 'Warlock' }, // Fiend expanded: Burning Hands, or Shield via invocation
    { name: 'Burning Hands', known: true, prepared: true, source: 'subclass', sourceClassName: 'Warlock' }, // Fiend expanded
    { name: 'Hold Person', known: true, prepared: true, sourceClassName: 'Warlock' },
    { name: 'Misty Step', known: true, prepared: true, sourceClassName: 'Warlock' },
    { name: 'Counterspell', known: true, prepared: true, sourceClassName: 'Warlock' },
    { name: 'Fireball', known: true, prepared: true, source: 'subclass', sourceClassName: 'Warlock' }, // Fiend expanded
  ]);

  // Pact slots: Warlock 6 = 2 slots at 3rd level. Fighter has no spellcasting.
  await seedSpellSlots(brennanId, [
    { slotLevel: 3, total: 2 },  // Pact slots (all at 3rd level for Warlock 6)
  ]);

  await seedAttacks(brennanId, [
    { name: 'Flame Tongue Longsword', attackType: 'melee_weapon', ability: 'str', magicBonus: 0, damageDice: '1d8', damageType: 'slashing', damageAbility: 'str', reachRange: '5 ft', properties: { versatile: '1d10' }, notes: '+2d6 fire damage when ignited (bonus action)' },
    { name: 'Longsword (versatile)', attackType: 'melee_weapon', ability: 'str', damageDice: '1d10', damageType: 'slashing', damageAbility: 'str', reachRange: '5 ft', notes: 'Two-handed grip' },
    { name: 'Handaxe (thrown)', attackType: 'ranged_weapon', ability: 'str', damageDice: '1d6', damageType: 'slashing', damageAbility: 'str', reachRange: '20/60 ft', properties: { light: true, thrown: true } },
    { name: 'Eldritch Blast', attackType: 'ranged_spell', ability: 'cha', damageDice: '4d10', damageType: 'force', damageAbility: 'none', reachRange: '120 ft', notes: '4 beams at level 17+; +CHA to each beam (Agonizing Blast)' },
    { name: 'Unarmed Strike', attackType: 'melee_weapon', ability: 'str', damageDice: '1', damageType: 'bludgeoning', damageAbility: 'str', reachRange: '5 ft' },
  ]);

  await seedItems(brennanId, [
    { srdName: 'Flame Tongue', equipped: true, attuned: true, notes: 'Longsword — bonus action to ignite, +2d6 fire' },
    { srdName: 'Plate Armor', equipped: true },
    { srdName: 'Shield', equipped: true },
    { srdName: 'Handaxe', quantity: 3 },
    { srdName: 'Backpack', equipped: true },
    { srdName: 'Rope, Hempen (50 feet)' },
    { srdName: 'Potion of Superior Healing', quantity: 2 },
    { srdName: 'Cloak of Protection', equipped: true, attuned: true, notes: '+1 AC and saves' },
    { srdName: 'Ring of Protection', equipped: true, attuned: true, notes: '+1 AC and saves' },
    { srdName: 'Potion of Healing', quantity: 5 },
    { customName: 'Soldier\'s Rank Insignia', notes: 'From military career' },
  ]);

  await seedFeatures(brennanId, [
    // Fighter features
    { name: 'Fighting Style: Great Weapon Fighting', description: 'Reroll 1s and 2s on damage dice with two-handed melee weapons.', source: 'class', actionType: 'passive' },
    { name: 'Second Wind', description: 'Regain 1d10 + fighter level HP as a bonus action.', source: 'class', usesMax: 1, usesRemaining: 1, recharge: 'short_rest', actionType: 'bonus_action' },
    { name: 'Action Surge', description: 'Take one additional action on your turn.', source: 'class', usesMax: 2, usesRemaining: 2, recharge: 'short_rest', actionType: 'passive' },
    { name: 'Extra Attack (3)', description: 'Attack three times when you take the Attack action.', source: 'class', actionType: 'passive' },
    { name: 'Indomitable', description: 'Reroll a failed saving throw.', source: 'class', usesMax: 2, usesRemaining: 2, recharge: 'long_rest', actionType: 'passive' },
    { name: 'Improved Critical', description: 'Weapon attacks score a critical hit on a roll of 19 or 20.', source: 'class', actionType: 'passive' },
    { name: 'Remarkable Athlete', description: 'Add half proficiency bonus (round up) to STR/DEX/CON checks you aren\'t proficient in. Running long jump distance increases.', source: 'class', actionType: 'passive' },
    { name: 'Superior Critical', description: 'Weapon attacks score a critical hit on a roll of 18-20.', source: 'class', actionType: 'passive' },
    // Warlock features
    { name: 'Dark One\'s Blessing', description: 'When you reduce a hostile creature to 0 HP, gain CHA mod + warlock level temp HP.', source: 'class', actionType: 'passive' },
    { name: 'Dark One\'s Own Luck', description: 'Add d10 to an ability check or saving throw.', source: 'class', usesMax: 1, usesRemaining: 1, recharge: 'short_rest', actionType: 'passive' },
    { name: 'Pact of the Blade', description: 'Create a magical melee weapon as an action. Proficient with it.', source: 'class', actionType: 'action' },
    // Eldritch Invocations (Warlock 6 gets 4)
    { name: 'Agonizing Blast', description: 'Add CHA modifier to Eldritch Blast damage.', source: 'class', actionType: 'passive' },
    { name: 'Thirsting Blade', description: 'Attack twice with your pact weapon.', source: 'class', actionType: 'passive' },
    { name: 'Devil\'s Sight', description: 'See normally in magical and nonmagical darkness to 120 ft.', source: 'class', actionType: 'passive' },
    { name: 'Eldritch Smite', description: 'Once per turn on a pact weapon hit, expend a warlock spell slot for +1d8 per slot level force damage and knock prone if Huge or smaller.', source: 'class', actionType: 'passive' },
  ]);

  await seedResources(brennanId, [
    { name: 'Second Wind', current: 1, max: 1, recharge: 'short_rest', source: 'Fighter' },
    { name: 'Action Surge', current: 2, max: 2, recharge: 'short_rest', source: 'Fighter' },
    { name: 'Indomitable', current: 2, max: 2, recharge: 'long_rest', source: 'Fighter' },
    { name: 'Dark One\'s Own Luck', current: 1, max: 1, recharge: 'short_rest', source: 'Warlock' },
  ]);

  await seedProficiencies(brennanId, [
    { type: 'armor', name: 'Light Armor', source: 'class' },
    { type: 'armor', name: 'Medium Armor', source: 'class' },
    { type: 'armor', name: 'Heavy Armor', source: 'class' },
    { type: 'armor', name: 'Shields', source: 'class' },
    { type: 'weapon', name: 'Simple Weapons', source: 'class' },
    { type: 'weapon', name: 'Martial Weapons', source: 'class' },
    { type: 'tool', name: 'Playing Card Set', source: 'background' },
    { type: 'tool', name: 'Vehicles (Land)', source: 'background' },
    { type: 'language', name: 'Common', source: 'race' },
    { type: 'language', name: 'Infernal', source: 'race' },
  ]);

  await seedCurrencies(brennanId, { gold: 3200, platinum: 80, silver: 150, copper: 200 });

  console.log('  ✓ Brennan Ironfist — fully built (Fighter 14 / Warlock 6)');

  // ══════════════════════════════════════════════════════════════════════════
  // CHARACTER 3: Sylvara Swiftarrow — Level 20 Ranger (Hunter)
  // ══════════════════════════════════════════════════════════════════════════

  const sylvaraId = await upsertCharacter({
    userId: legolas!.id,
    name: 'Sylvara Swiftarrow',
    race: 'Elf',
    subrace: 'Wood Elf',
    background: 'Outlander',
    alignment: 'Chaotic Good',
    level: 20,
    hitPointsMax: 183,  // 10 + 19*5.5(avg d10) + 20*3(CON +3) ≈ 10+105+60 = 175 ≈ 183
    armorClass: 17,     // Studded Leather (12 + DEX +5)
    proficiencyBonus: 6,
    saveProficiencies: { str: true, dex: true, con: false, int: false, wis: false, cha: false }, // Ranger saves: STR, DEX
    classes: [
      { name: 'Ranger', subclass: 'Hunter', level: 20, isPrimary: true },
    ],
    abilities: { str: 12, dex: 20, con: 16, int: 14, wis: 18, cha: 10 },
    speed: { walk: 35 },  // Wood Elf
  });

  const sylvaraClasses = await db.query.characterClasses.findMany({
    where: eq(characterClasses.characterId, sylvaraId),
    columns: { id: true, className: true },
  });
  const sylvaraClassIds: Record<string, string> = {};
  for (const c of sylvaraClasses) sylvaraClassIds[c.className] = c.id;

  await clearCharacterDepth(sylvaraId);

  await seedSkills(sylvaraId, [
    { name: 'Perception', proficient: true, expertise: true },    // Ranger + Elf
    { name: 'Stealth', proficient: true, expertise: true },        // Ranger
    { name: 'Survival', proficient: true },                        // Outlander
    { name: 'Athletics', proficient: true },                       // Outlander
    { name: 'Nature', proficient: true },                          // Ranger
    { name: 'Animal Handling', proficient: true },                 // Ranger
  ]);

  // Ranger 20 = half caster, knows 11 spells
  await seedSpells(sylvaraId, sylvaraClassIds, [
    // Ranger spells known (11 at level 20)
    { name: 'Hunter\'s Mark', known: true, prepared: true, sourceClassName: 'Ranger' },
    { name: 'Cure Wounds', known: true, prepared: true, sourceClassName: 'Ranger' },
    { name: 'Detect Magic', known: true, prepared: true, sourceClassName: 'Ranger' },
    { name: 'Spike Growth', known: true, prepared: true, sourceClassName: 'Ranger' },
    { name: 'Healing Word', known: true, prepared: true, sourceClassName: 'Ranger' },
  ]);

  // Half caster slots: Ranger 20
  await seedSpellSlots(sylvaraId, [
    { slotLevel: 1, total: 4 }, { slotLevel: 2, total: 3 }, { slotLevel: 3, total: 3 },
    { slotLevel: 4, total: 3 }, { slotLevel: 5, total: 2 },
  ]);

  await seedAttacks(sylvaraId, [
    { name: 'Longbow +2', attackType: 'ranged_weapon', ability: 'dex', magicBonus: 2, damageDice: '1d8', damageType: 'piercing', damageAbility: 'dex', reachRange: '150/600 ft', properties: { ammunition: true, heavy: true, twoHanded: true }, notes: '+2 magical weapon' },
    { name: 'Shortsword', attackType: 'melee_weapon', ability: 'dex', damageDice: '1d6', damageType: 'piercing', damageAbility: 'dex', reachRange: '5 ft', properties: { finesse: true, light: true } },
    { name: 'Shortsword (off-hand)', attackType: 'melee_weapon', ability: 'dex', damageDice: '1d6', damageType: 'piercing', damageAbility: 'none', reachRange: '5 ft', properties: { finesse: true, light: true }, notes: 'Bonus action, no ability mod to damage' },
    { name: 'Dagger (thrown)', attackType: 'ranged_weapon', ability: 'dex', damageDice: '1d4', damageType: 'piercing', damageAbility: 'dex', reachRange: '20/60 ft', properties: { finesse: true, thrown: true } },
  ]);

  await seedItems(sylvaraId, [
    { srdName: 'Longbow', equipped: true, notes: '+2 magical longbow' },
    { srdName: 'Shortsword', quantity: 2, equipped: true },
    { srdName: 'Dagger', quantity: 2, equipped: true },
    { srdName: 'Studded Leather Armor', equipped: true },
    { customName: 'Quiver', equipped: true, notes: '40 arrows' },
    { srdName: 'Backpack', equipped: true },
    { srdName: 'Rope, Hempen (50 feet)' },
    { srdName: 'Boots of Speed', equipped: true, attuned: true },
    { srdName: 'Cloak of Displacement', equipped: true, attuned: true },
    { srdName: 'Potion of Greater Healing', quantity: 4 },
    { srdName: 'Bag of Holding', equipped: true },
    { customName: 'Traveler\'s Clothes', equipped: true },
    { srdName: "Healer's Kit" },
  ]);

  await seedFeatures(sylvaraId, [
    { name: 'Favored Enemy', description: 'Advantage on Survival checks to track and INT checks to recall info about: Fiends and Undead.', source: 'class', actionType: 'passive' },
    { name: 'Natural Explorer', description: 'Forests and Mountains. Double proficiency for INT/WIS checks, difficult terrain doesn\'t slow, can\'t be lost except by magic.', source: 'class', actionType: 'passive' },
    { name: 'Fighting Style: Archery', description: '+2 bonus to attack rolls with ranged weapons.', source: 'class', actionType: 'passive' },
    { name: 'Primeval Awareness', description: 'Sense aberrations, celestials, dragons, elementals, fey, fiends, undead within 1 mile (6 miles in favored terrain).', source: 'class', usesMax: 4, usesRemaining: 4, recharge: 'long_rest', actionType: 'action' },
    { name: 'Extra Attack', description: 'Attack twice when you take the Attack action.', source: 'class', actionType: 'passive' },
    { name: 'Colossus Slayer', description: 'Once per turn, deal extra 1d8 damage to a creature below its HP max.', source: 'class', actionType: 'passive' },
    { name: 'Multiattack Defense', description: 'When a creature hits you with an attack, you gain +4 AC against subsequent attacks from that creature for the turn.', source: 'class', actionType: 'reaction' },
    { name: 'Evasion', description: 'When subjected to a DEX save for half damage, take no damage on success, half on fail.', source: 'class', actionType: 'passive' },
    { name: 'Feral Senses', description: 'No disadvantage attacking creatures you can\'t see. Know the location of invisible creatures within 30 ft.', source: 'class', actionType: 'passive' },
    { name: 'Foe Slayer', description: 'Once per turn, add WIS modifier to attack or damage roll against a favored enemy.', source: 'class', actionType: 'passive' },
    { name: 'Vanish', description: 'Hide as a bonus action. Can\'t be tracked by nonmagical means.', source: 'class', actionType: 'bonus_action' },
    // Racial
    { name: 'Fey Ancestry', description: 'Advantage on saves against being charmed; magic can\'t put you to sleep.', source: 'race', actionType: 'passive' },
    { name: 'Trance', description: 'Elves don\'t need to sleep. Meditate 4 hours for long rest benefits.', source: 'race', actionType: 'passive' },
    { name: 'Mask of the Wild', description: 'Attempt to hide even when only lightly obscured by natural phenomena.', source: 'race', actionType: 'passive' },
  ]);

  await seedResources(sylvaraId, [
    { name: 'Primeval Awareness', current: 4, max: 4, recharge: 'long_rest', source: 'Ranger' },
  ]);

  await seedProficiencies(sylvaraId, [
    { type: 'armor', name: 'Light Armor', source: 'class' },
    { type: 'armor', name: 'Medium Armor', source: 'class' },
    { type: 'armor', name: 'Shields', source: 'class' },
    { type: 'weapon', name: 'Simple Weapons', source: 'class' },
    { type: 'weapon', name: 'Martial Weapons', source: 'class' },
    { type: 'language', name: 'Common', source: 'race' },
    { type: 'language', name: 'Elvish', source: 'race' },
    { type: 'language', name: 'Sylvan', source: 'class' },
    { type: 'language', name: 'Orc', source: 'background' },
    { type: 'tool', name: 'Herbalism Kit', source: 'background' },
  ]);

  await seedCurrencies(sylvaraId, { gold: 2100, platinum: 45, silver: 300, copper: 500 });

  console.log('  ✓ Sylvara Swiftarrow — fully built (Ranger 20)');

  // ══════════════════════════════════════════════════════════════════════════
  // CHARACTER 4: Brother Aldric — Cleric 15 (Life) / Paladin 5 (Devotion)
  // ══════════════════════════════════════════════════════════════════════════

  const aldricId = await upsertCharacter({
    userId: samwise!.id,
    name: 'Brother Aldric',
    race: 'Human',
    background: 'Acolyte',
    alignment: 'Lawful Good',
    level: 20,
    hitPointsMax: 196,  // Cleric: 8 + 14*5 + Paladin: 5*5.5 + CON +3 *20 = 8+70+27.5+60 ≈ 196
    armorClass: 20,     // Plate (18) + Shield (2)
    proficiencyBonus: 6,
    saveProficiencies: { str: false, dex: false, con: false, int: false, wis: true, cha: true }, // Cleric saves: WIS, CHA
    classes: [
      { name: 'Cleric', subclass: 'Life Domain', level: 15, isPrimary: true },
      { name: 'Paladin', subclass: 'Oath of Devotion', level: 5, isPrimary: false },
    ],
    abilities: { str: 18, dex: 10, con: 16, int: 12, wis: 20, cha: 16 },
  });

  const aldricClasses = await db.query.characterClasses.findMany({
    where: eq(characterClasses.characterId, aldricId),
    columns: { id: true, className: true },
  });
  const aldricClassIds: Record<string, string> = {};
  for (const c of aldricClasses) aldricClassIds[c.className] = c.id;

  await clearCharacterDepth(aldricId);

  await seedSkills(aldricId, [
    { name: 'Medicine', proficient: true },          // Cleric
    { name: 'Religion', proficient: true },           // Acolyte
    { name: 'Insight', proficient: true },             // Acolyte
    { name: 'Persuasion', proficient: true },          // Paladin
  ]);

  // Multiclass: Cleric 15 (full) + Paladin 5 (half) = effective caster level 15 + 2 = 17
  // Cleric prepares WIS mod + cleric level = 5 + 15 = 20 spells
  // Paladin prepares CHA mod + half paladin level = 3 + 2 = 5 spells
  await seedSpells(aldricId, aldricClassIds, [
    // Cleric cantrips (5 at level 15)
    { name: 'Sacred Flame', known: true, prepared: true, sourceClassName: 'Cleric' },
    { name: 'Guidance', known: true, prepared: true, sourceClassName: 'Cleric' },
    { name: 'Toll the Dead', known: true, prepared: true, sourceClassName: 'Cleric' },
    // Life Domain always-prepared spells
    { name: 'Bless', alwaysPrepared: true, prepared: true, source: 'subclass', sourceClassName: 'Cleric' },
    { name: 'Cure Wounds', alwaysPrepared: true, prepared: true, source: 'subclass', sourceClassName: 'Cleric' },
    { name: 'Revivify', alwaysPrepared: true, prepared: true, source: 'subclass', sourceClassName: 'Cleric' },
    { name: 'Mass Cure Wounds', alwaysPrepared: true, prepared: true, source: 'subclass', sourceClassName: 'Cleric' },
    // Cleric prepared
    { name: 'Healing Word', prepared: true, sourceClassName: 'Cleric' },
    { name: 'Guiding Bolt', prepared: true, sourceClassName: 'Cleric' },
    { name: 'Inflict Wounds', prepared: true, sourceClassName: 'Cleric' },
    { name: 'Bane', prepared: true, sourceClassName: 'Cleric' },
    { name: 'Hold Person', prepared: true, sourceClassName: 'Cleric' },
    { name: 'Spiritual Weapon', prepared: true, sourceClassName: 'Cleric' },
    { name: 'Mass Healing Word', prepared: true, sourceClassName: 'Cleric' },
    { name: 'Banishment', prepared: true, sourceClassName: 'Cleric' },
    { name: 'Heal', prepared: true, sourceClassName: 'Cleric' },
    { name: 'Sunburst', prepared: true, sourceClassName: 'Cleric' },
    // Paladin spells (Oath of Devotion always-prepared)
    { name: 'Detect Magic', prepared: true, sourceClassName: 'Paladin' },
  ]);

  // Multiclass slots: caster level 17 → full caster table row 17
  await seedSpellSlots(aldricId, [
    { slotLevel: 1, total: 4 }, { slotLevel: 2, total: 3 }, { slotLevel: 3, total: 3 },
    { slotLevel: 4, total: 3 }, { slotLevel: 5, total: 2 }, { slotLevel: 6, total: 1 },
    { slotLevel: 7, total: 1 }, { slotLevel: 8, total: 1 }, { slotLevel: 9, total: 1 },
  ]);

  await seedAttacks(aldricId, [
    { name: 'Warhammer +1', attackType: 'melee_weapon', ability: 'str', magicBonus: 1, damageDice: '1d8', damageType: 'bludgeoning', damageAbility: 'str', reachRange: '5 ft', properties: { versatile: '1d10' }, notes: '+1 magical warhammer' },
    { name: 'Sacred Flame', attackType: 'ranged_spell', ability: 'wis', damageDice: '4d8', damageType: 'radiant', damageAbility: 'none', reachRange: '60 ft', notes: 'DEX save; no cover benefit; 4 dice at level 17+' },
    { name: 'Toll the Dead', attackType: 'ranged_spell', ability: 'wis', damageDice: '4d8', damageType: 'necrotic', damageAbility: 'none', reachRange: '60 ft', notes: 'WIS save; d12 if target is already damaged; 4 dice at level 17+' },
    { name: 'Spiritual Weapon', attackType: 'melee_spell', ability: 'wis', damageDice: '1d8', damageType: 'force', damageAbility: 'wis', reachRange: '60 ft', notes: 'Bonus action; move 20 ft per turn' },
    { name: 'Guiding Bolt', attackType: 'ranged_spell', ability: 'wis', damageDice: '4d6', damageType: 'radiant', damageAbility: 'none', reachRange: '120 ft', notes: 'Next attack against target has advantage' },
    { name: 'Shield Bash', attackType: 'melee_weapon', ability: 'str', damageDice: '1d4', damageType: 'bludgeoning', damageAbility: 'str', reachRange: '5 ft', notes: 'Shield Master feat bonus action shove' },
  ]);

  await seedItems(aldricId, [
    { srdName: 'Warhammer', equipped: true, notes: '+1 magical warhammer' },
    { srdName: 'Plate Armor', equipped: true },
    { srdName: 'Shield', equipped: true, notes: 'Shield with holy symbol of Lathander' },
    { customName: 'Holy Symbol (Amulet)', equipped: true, notes: 'Symbol of Lathander, the Morninglord' },
    { srdName: 'Backpack', equipped: true },
    { srdName: "Healer's Kit", quantity: 2 },
    { srdName: 'Potion of Supreme Healing', quantity: 2 },
    { srdName: 'Potion of Greater Healing', quantity: 3 },
    { customName: 'Periapt of Wound Closure', equipped: true, attuned: true, notes: 'Stabilize automatically when dying; double hit dice healing' },
    { customName: 'Staff of Healing', attuned: true, notes: '10 charges: Cure Wounds (1), Mass Cure Wounds (5), Heal (6). Regain 1d6+4 at dawn.' },
    { srdName: 'Rope, Hempen (50 feet)' },
    { customName: 'Prayer Book', notes: 'Book of devotions to Lathander' },
  ]);

  await seedFeatures(aldricId, [
    // Life Domain
    { name: 'Disciple of Life', description: 'Healing spells restore additional 2 + spell level HP.', source: 'class', actionType: 'passive' },
    { name: 'Preserve Life', description: 'Channel Divinity: Restore total of 5 × cleric level HP divided among creatures within 30 ft.', source: 'class', actionType: 'action' },
    { name: 'Blessed Healer', description: 'When you cast a healing spell on another, you regain 2 + spell level HP.', source: 'class', actionType: 'passive' },
    { name: 'Divine Strike', description: 'Once per turn, deal extra 2d8 radiant damage with a weapon attack.', source: 'class', actionType: 'passive' },
    { name: 'Supreme Healing', description: 'When rolling dice to restore HP with a healing spell, use the max value of each die.', source: 'class', actionType: 'passive' },
    // Cleric
    { name: 'Channel Divinity', description: 'Channel divine energy: Turn Undead or Preserve Life. Refresh on short rest.', source: 'class', usesMax: 3, usesRemaining: 3, recharge: 'short_rest', actionType: 'action' },
    { name: 'Turn Undead', description: 'Channel Divinity: Each undead within 30 ft that can see/hear you must make WIS save or be turned. Destroy undead of CR 3 or lower.', source: 'class', actionType: 'action' },
    { name: 'Divine Intervention', description: 'Call upon your deity for aid. Succeeds automatically at level 20.', source: 'class', usesMax: 1, usesRemaining: 1, recharge: 'long_rest', actionType: 'action' },
    // Paladin
    { name: 'Divine Smite', description: 'Expend spell slot on melee hit for +2d8 radiant (extra d8 per slot above 1st; +1d8 vs undead/fiend).', source: 'class', actionType: 'passive' },
    { name: 'Lay on Hands', description: 'Pool of 25 HP (5 × paladin level) to heal by touch or cure disease/poison for 5 HP each.', source: 'class', actionType: 'action' },
    { name: 'Divine Sense', description: 'Detect celestials, fiends, and undead within 60 ft. Know type but not identity.', source: 'class', usesMax: 4, usesRemaining: 4, recharge: 'long_rest', actionType: 'action' },
    { name: 'Fighting Style: Protection', description: 'When a creature you can see attacks a target other than you within 5 ft, impose disadvantage on the attack roll (reaction, with shield).', source: 'class', actionType: 'reaction' },
    { name: 'Extra Attack', description: 'Attack twice when you take the Attack action.', source: 'class', actionType: 'passive' },
    // Feat
    { name: 'War Caster', description: 'Advantage on CON saves for concentration. Somatic components with hands full. Cast spell as opportunity attack.', source: 'feat', actionType: 'passive' },
  ]);

  await seedResources(aldricId, [
    { name: 'Channel Divinity', current: 3, max: 3, recharge: 'short_rest', source: 'Cleric' },
    { name: 'Divine Intervention', current: 1, max: 1, recharge: 'long_rest', source: 'Cleric' },
    { name: 'Lay on Hands', current: 25, max: 25, recharge: 'long_rest', source: 'Paladin' },
    { name: 'Divine Sense', current: 4, max: 4, recharge: 'long_rest', source: 'Paladin' },
  ]);

  await seedProficiencies(aldricId, [
    { type: 'armor', name: 'Light Armor', source: 'class' },
    { type: 'armor', name: 'Medium Armor', source: 'class' },
    { type: 'armor', name: 'Heavy Armor', source: 'class' },
    { type: 'armor', name: 'Shields', source: 'class' },
    { type: 'weapon', name: 'Simple Weapons', source: 'class' },
    { type: 'weapon', name: 'Martial Weapons', source: 'class' },
    { type: 'language', name: 'Common', source: 'race' },
    { type: 'language', name: 'Celestial', source: 'background' },
    { type: 'language', name: 'Dwarvish', source: 'race' },
  ]);

  await seedCurrencies(aldricId, { gold: 5000, platinum: 200, silver: 100 });

  console.log('  ✓ Brother Aldric — fully built (Cleric 15 / Paladin 5)');

  // ══════════════════════════════════════════════════════════════════════════
  // CHARACTER 5: Zara Emberdawn — Level 20 Sorcerer (Draconic Bloodline)
  // ══════════════════════════════════════════════════════════════════════════

  const zaraId = await upsertCharacter({
    userId: daenerys!.id,
    name: 'Zara Emberdawn',
    race: 'Tiefling',
    background: 'Noble',
    alignment: 'Chaotic Neutral',
    level: 20,
    hitPointsMax: 143,  // 6+1(Draconic) + 19*4.5 + 20*3 + Draconic HP = 7+85.5+60 ≈ 143
    armorClass: 16,     // Draconic Resilience (13 + DEX +2) + Shield spell occasional
    proficiencyBonus: 6,
    saveProficiencies: { str: false, dex: false, con: true, int: false, wis: false, cha: true }, // Sorcerer saves: CON, CHA
    classes: [
      { name: 'Sorcerer', subclass: 'Draconic Bloodline', level: 20, isPrimary: true },
    ],
    abilities: { str: 8, dex: 14, con: 16, int: 12, wis: 12, cha: 20 },
  });

  const zaraClasses = await db.query.characterClasses.findMany({
    where: eq(characterClasses.characterId, zaraId),
    columns: { id: true, className: true },
  });
  const zaraClassIds: Record<string, string> = {};
  for (const c of zaraClasses) zaraClassIds[c.className] = c.id;

  await clearCharacterDepth(zaraId);

  await seedSkills(zaraId, [
    { name: 'Persuasion', proficient: true },          // Noble
    { name: 'Deception', proficient: true },             // Sorcerer
    { name: 'Arcana', proficient: true },                // Sorcerer
    { name: 'History', proficient: true },               // Noble
  ]);

  // Sorcerer 20 = 15 spells known + 6 cantrips
  await seedSpells(zaraId, zaraClassIds, [
    // Cantrips (6 at level 20)
    { name: 'Fire Bolt', known: true, prepared: true, sourceClassName: 'Sorcerer' },
    { name: 'Prestidigitation', known: true, prepared: true, sourceClassName: 'Sorcerer' },
    { name: 'Mage Hand', known: true, prepared: true, sourceClassName: 'Sorcerer' },
    { name: 'Shocking Grasp', known: true, prepared: true, sourceClassName: 'Sorcerer' },
    { name: 'Minor Illusion', known: true, prepared: true, sourceClassName: 'Sorcerer' },
    { name: 'Thunderclap', known: true, prepared: true, sourceClassName: 'Sorcerer' },
    // Spells known (15 at level 20)
    { name: 'Shield', known: true, prepared: true, sourceClassName: 'Sorcerer' },
    { name: 'Magic Missile', known: true, prepared: true, sourceClassName: 'Sorcerer' },
    { name: 'Burning Hands', known: true, prepared: true, sourceClassName: 'Sorcerer' },
    { name: 'Scorching Ray', known: true, prepared: true, sourceClassName: 'Sorcerer' },
    { name: 'Misty Step', known: true, prepared: true, sourceClassName: 'Sorcerer' },
    { name: 'Fireball', known: true, prepared: true, sourceClassName: 'Sorcerer' },
    { name: 'Counterspell', known: true, prepared: true, sourceClassName: 'Sorcerer' },
    { name: 'Haste', known: true, prepared: true, sourceClassName: 'Sorcerer' },
    { name: 'Polymorph', known: true, prepared: true, sourceClassName: 'Sorcerer' },
    { name: 'Banishment', known: true, prepared: true, sourceClassName: 'Sorcerer' },
    { name: 'Cone of Cold', known: true, prepared: true, sourceClassName: 'Sorcerer' },
    { name: 'Hold Monster', known: true, prepared: true, sourceClassName: 'Sorcerer' },
    { name: 'Chain Lightning', known: true, prepared: true, sourceClassName: 'Sorcerer' },
    { name: 'Meteor Swarm', known: true, prepared: true, sourceClassName: 'Sorcerer' },
    { name: 'Wish', known: true, prepared: true, sourceClassName: 'Sorcerer' },
    // Tiefling racial spells
    { name: 'Darkness', known: true, alwaysPrepared: true, prepared: true, source: 'race', sourceClassName: 'Sorcerer' },
  ]);

  // Full caster slots: Sorcerer 20
  await seedSpellSlots(zaraId, [
    { slotLevel: 1, total: 4 }, { slotLevel: 2, total: 3 }, { slotLevel: 3, total: 3 },
    { slotLevel: 4, total: 3 }, { slotLevel: 5, total: 3 }, { slotLevel: 6, total: 2 },
    { slotLevel: 7, total: 2 }, { slotLevel: 8, total: 1 }, { slotLevel: 9, total: 1 },
  ]);

  await seedAttacks(zaraId, [
    { name: 'Fire Bolt', attackType: 'ranged_spell', ability: 'cha', damageDice: '4d10', damageType: 'fire', damageAbility: 'none', reachRange: '120 ft', notes: '+CHA mod fire damage (Elemental Affinity); 4 dice at level 17+' },
    { name: 'Shocking Grasp', attackType: 'melee_spell', ability: 'cha', damageDice: '4d8', damageType: 'lightning', damageAbility: 'none', reachRange: 'Touch', notes: 'Advantage vs metal armor' },
    { name: 'Dagger', attackType: 'melee_weapon', ability: 'dex', damageDice: '1d4', damageType: 'piercing', damageAbility: 'dex', reachRange: '5 ft / 20/60 ft', properties: { finesse: true, light: true, thrown: true } },
  ]);

  await seedItems(zaraId, [
    { srdName: 'Dagger', quantity: 2, equipped: true },
    { customName: 'Arcane Focus (Crystal)', equipped: true, notes: 'Draconic-themed red crystal' },
    { customName: 'Fine Clothes', equipped: true, notes: 'Noble attire' },
    { srdName: 'Backpack', equipped: true },
    { srdName: 'Potion of Greater Healing', quantity: 3 },
    { srdName: 'Potion of Flying' },
    { customName: 'Bloodwell Vial +3', equipped: true, attuned: true, notes: '+3 to spell attack and save DC. Regain 5 sorcery points when rolling hit dice on short rest.' },
    { srdName: 'Cloak of Protection', equipped: true, attuned: true, notes: '+1 AC and saves' },
    { srdName: 'Bag of Holding', equipped: true },
    { customName: 'Signet Ring (House Emberdawn)', notes: 'Noble family signet' },
    { srdName: 'Staff of Fire', attuned: true, notes: '10 charges; fire resistance; cast Burning Hands (1), Fireball (3), Wall of Fire (4)' },
    { srdName: 'Potion of Healing', quantity: 5 },
  ]);

  await seedFeatures(zaraId, [
    // Draconic Bloodline
    { name: 'Dragon Ancestor (Red)', description: 'Draconic heritage: Red Dragon. Fire damage type. Extra CHA bonus on interaction checks with dragons.', source: 'class', actionType: 'passive' },
    { name: 'Draconic Resilience', description: 'HP +1 per sorcerer level. AC = 13 + DEX modifier when unarmored.', source: 'class', actionType: 'passive' },
    { name: 'Elemental Affinity (Fire)', description: 'Add CHA modifier to fire spell damage. Spend 1 sorcery point to gain resistance to fire for 1 hour.', source: 'class', actionType: 'passive' },
    { name: 'Dragon Wings', description: 'Sprout spectral dragon wings as a bonus action. Fly speed equal to walking speed.', source: 'class', actionType: 'bonus_action' },
    { name: 'Draconic Presence', description: 'Spend 5 sorcery points to exude an aura of awe or fear (30 ft). Creatures must make WIS save or be charmed/frightened.', source: 'class', recharge: 'none', actionType: 'action' },
    // Sorcerer core
    { name: 'Font of Magic', description: 'Convert sorcery points to spell slots and vice versa. 20 sorcery points at level 20.', source: 'class', actionType: 'passive' },
    { name: 'Sorcerous Restoration', description: 'Regain 4 sorcery points on short rest.', source: 'class', actionType: 'passive' },
    // Metamagic (4 options at level 20)
    { name: 'Metamagic: Twinned Spell', description: 'Spend sorcery points equal to spell level to target a second creature with a single-target spell.', source: 'class', actionType: 'passive' },
    { name: 'Metamagic: Quickened Spell', description: 'Spend 2 sorcery points to change casting time from 1 action to 1 bonus action.', source: 'class', actionType: 'passive' },
    { name: 'Metamagic: Subtle Spell', description: 'Spend 1 sorcery point to cast without verbal or somatic components.', source: 'class', actionType: 'passive' },
    { name: 'Metamagic: Empowered Spell', description: 'Spend 1 sorcery point to reroll up to CHA mod damage dice.', source: 'class', actionType: 'passive' },
    // Tiefling racial
    { name: 'Hellish Resistance', description: 'Resistance to fire damage.', source: 'race', actionType: 'passive' },
    { name: 'Infernal Legacy', description: 'Know Thaumaturgy cantrip. Cast Hellish Rebuke (2nd level) and Darkness once each per long rest.', source: 'race', usesMax: 1, usesRemaining: 1, recharge: 'long_rest', actionType: 'passive' },
    { name: 'Darkvision (60 ft)', description: 'See in dim light within 60 feet as if bright light, and darkness as dim light.', source: 'race', actionType: 'passive' },
  ]);

  await seedResources(zaraId, [
    { name: 'Sorcery Points', current: 20, max: 20, recharge: 'long_rest', source: 'Sorcerer' },
    { name: 'Infernal Legacy: Hellish Rebuke', current: 1, max: 1, recharge: 'long_rest', source: 'Race' },
    { name: 'Infernal Legacy: Darkness', current: 1, max: 1, recharge: 'long_rest', source: 'Race' },
    { name: 'Staff of Fire Charges', current: 10, max: 10, recharge: 'dawn', source: 'Item' },
  ]);

  await seedProficiencies(zaraId, [
    { type: 'weapon', name: 'Daggers', source: 'class' },
    { type: 'weapon', name: 'Darts', source: 'class' },
    { type: 'weapon', name: 'Slings', source: 'class' },
    { type: 'weapon', name: 'Quarterstaffs', source: 'class' },
    { type: 'weapon', name: 'Light Crossbows', source: 'class' },
    { type: 'tool', name: 'Playing Card Set', source: 'background' },
    { type: 'language', name: 'Common', source: 'race' },
    { type: 'language', name: 'Infernal', source: 'race' },
    { type: 'language', name: 'Draconic', source: 'background' },
  ]);

  await seedCurrencies(zaraId, { gold: 8000, platinum: 350, silver: 200, electrum: 50 });

  console.log('  ✓ Zara Emberdawn — fully built (Sorcerer 20)');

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
  console.log(`  Players:`);
  console.log(`    Arwen  → Elara Stormweaver (Wizard 20) — 40+ spells, 4 attacks, 12 items`);
  console.log(`    Gandalf → Brennan Ironfist (Fighter 14/Warlock 6) — 10 spells, 5 attacks, 11 items`);
  console.log(`    Legolas → Sylvara Swiftarrow (Ranger 20) — 5 spells, 4 attacks, 13 items`);
  console.log(`    Samwise → Brother Aldric (Cleric 15/Paladin 5) — 17 spells, 6 attacks, 12 items`);
  console.log(`    Daenerys → Zara Emberdawn (Sorcerer 20) — 22 spells, 3 attacks, 12 items`);
}

main()
  .catch((err) => {
    console.error('\n❌ Test campaign seed failed:', err);
    process.exit(1);
  })
  .finally(() => sql.end());
