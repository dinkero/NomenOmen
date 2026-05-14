// ---------------------------------------------------------------------------
// SRD Reference Data Seed Script — Milestone 2
// ---------------------------------------------------------------------------
// Run via:  pnpm --filter @nomenomen/server db:seed
// Or:       dotenv -e ../../.env -- tsx src/db/seed/seed.ts
// ---------------------------------------------------------------------------

// Load .env — try multiple possible locations
import dotenv from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { existsSync } from 'fs';

const __dirname = dirname(fileURLToPath(import.meta.url));

// Candidate paths from least-specific to most-specific (last one wins)
const envCandidates = [
  resolve(process.cwd(), '.env'),                                    // wherever npm is run from
  resolve(process.cwd(), '../../.env'),                             // 2 levels up from CWD
  resolve(process.cwd(), '../../../.env'),                          // 3 levels up from CWD
  resolve(__dirname, '../../../../.env'),                            // 4 levels from this file
  resolve(__dirname, '../../../../../.env'),                         // 5 levels from this file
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

import {
  srdClasses,
  srdClassFeatures,
  srdRaces,
  srdBackgrounds,
  srdFeats,
  srdConditions,
  srdSpells,
  srdItems,
} from '../schema/index.js';

import { classes, classFeatures } from './data/classes.js';
import { races } from './data/races.js';
import { backgrounds } from './data/backgrounds.js';
import { feats } from './data/feats.js';
import { conditions } from './data/conditions.js';
import { spells } from './data/spells.js';
import { items } from './data/items.js';
import { seedSrdFromFivetools } from './seed-srd-from-5etools.js';

// ---------------------------------------------------------------------------
// DB connection
// ---------------------------------------------------------------------------

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error('❌ DATABASE_URL environment variable is not set.');
  process.exit(1);
}

const sql = postgres(DATABASE_URL, { max: 5 });
const db = drizzle(sql);

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function upsertClass(data: (typeof classes)[0]) {
  const existing = await db
    .select({ id: srdClasses.id })
    .from(srdClasses)
    .where(eq(srdClasses.name, data.name))
    .limit(1);

  if (existing.length > 0) {
    return existing[0]!.id;
  }

  const rows = await db
    .insert(srdClasses)
    .values({
      name: data.name,
      hitDie: data.hitDie,
      primaryAbility: data.primaryAbility,
      savingThrowProficiencies: data.savingThrowProficiencies,
      armorProficiencies: data.armorProficiencies,
      weaponProficiencies: data.weaponProficiencies,
      toolProficiencies: data.toolProficiencies,
      skillChoices: data.skillChoices,
      spellcastingAbility: data.spellcastingAbility,
      isSpellcaster: data.isSpellcaster,
      spellProgression: data.spellProgression,
      description: data.description,
    })
    .returning({ id: srdClasses.id });

  if (!rows[0]) throw new Error(`Failed to insert class: ${data.name}`);
  return rows[0].id;
}

// ---------------------------------------------------------------------------
// Seeder functions
// ---------------------------------------------------------------------------

async function seedClasses(): Promise<Map<string, string>> {
  console.log('  → Seeding classes...');
  const classIdMap = new Map<string, string>();

  for (const cls of classes) {
    const id = await upsertClass(cls);
    classIdMap.set(cls.name, id);
  }

  console.log(`     ✓ ${classes.length} classes`);
  return classIdMap;
}

async function seedClassFeatures(classIdMap: Map<string, string>): Promise<void> {
  console.log('  → Seeding class features...');

  // Load all existing feature (classId + name) pairs to avoid duplicates
  const existingFeatures = await db
    .select({ classId: srdClassFeatures.classId, name: srdClassFeatures.name })
    .from(srdClassFeatures);

  const existingSet = new Set(
    existingFeatures.map((f) => `${f.classId}::${f.name}`)
  );

  let count = 0;

  for (const feat of classFeatures) {
    const classId = classIdMap.get(feat.className);
    if (!classId) {
      console.warn(`     ⚠ Unknown class: ${feat.className}, skipping feature: ${feat.name}`);
      continue;
    }

    const key = `${classId}::${feat.name}`;
    if (existingSet.has(key)) continue;

    await db.insert(srdClassFeatures).values({
      classId,
      subclassName: feat.subclassName,
      name: feat.name,
      level: feat.level,
      description: feat.description,
      hasUses: feat.hasUses,
      usesFormula: feat.usesFormula,
      recharge: feat.recharge,
    });
    existingSet.add(key);
    count++;
  }

  console.log(`     ✓ ${count} class features inserted (${classFeatures.length - count} already existed)`);
}

async function seedRaces(): Promise<void> {
  console.log('  → Seeding races...');
  let count = 0;

  for (const race of races) {
    const existing = await db
      .select({ id: srdRaces.id })
      .from(srdRaces)
      .where(eq(srdRaces.name, race.name))
      .limit(1);

    if (existing.length === 0) {
      await db.insert(srdRaces).values({
        name: race.name,
        size: race.size,
        speed: race.speed,
        abilityBonuses: race.abilityBonuses,
        traits: race.traits,
        languages: race.languages,
        darkvision: race.darkvision,
        subraces: race.subraces,
        description: race.description,
      });
      count++;
    }
  }

  console.log(`     ✓ ${count} races inserted (${races.length - count} already existed)`);
}

async function seedBackgrounds(): Promise<void> {
  console.log('  → Seeding backgrounds...');
  let count = 0;

  for (const bg of backgrounds) {
    const existing = await db
      .select({ id: srdBackgrounds.id })
      .from(srdBackgrounds)
      .where(eq(srdBackgrounds.name, bg.name))
      .limit(1);

    if (existing.length === 0) {
      await db.insert(srdBackgrounds).values({
        name: bg.name,
        skillProficiencies: bg.skillProficiencies,
        toolProficiencies: bg.toolProficiencies,
        languages: bg.languages,
        equipment: bg.equipment,
        featureName: bg.featureName,
        featureDescription: bg.featureDescription,
        personalityTraits: bg.personalityTraits,
        ideals: bg.ideals,
        bonds: bg.bonds,
        flaws: bg.flaws,
      });
      count++;
    }
  }

  console.log(`     ✓ ${count} backgrounds inserted (${backgrounds.length - count} already existed)`);
}

async function seedFeats(): Promise<void> {
  console.log('  → Seeding feats...');
  let count = 0;

  for (const feat of feats) {
    const existing = await db
      .select({ id: srdFeats.id })
      .from(srdFeats)
      .where(eq(srdFeats.name, feat.name))
      .limit(1);

    if (existing.length === 0) {
      await db.insert(srdFeats).values({
        name: feat.name,
        description: feat.description,
        prerequisite: feat.prerequisite,
        abilityIncrease: feat.abilityIncrease,
        benefits: feat.benefits,
      });
      count++;
    }
  }

  console.log(`     ✓ ${count} feats inserted (${feats.length - count} already existed)`);
}

async function seedConditions(): Promise<void> {
  console.log('  → Seeding conditions...');
  let count = 0;

  for (const condition of conditions) {
    const existing = await db
      .select({ id: srdConditions.id })
      .from(srdConditions)
      .where(eq(srdConditions.name, condition.name))
      .limit(1);

    if (existing.length === 0) {
      await db.insert(srdConditions).values({
        name: condition.name,
        description: condition.description,
        effects: condition.effects,
      });
      count++;
    }
  }

  console.log(`     ✓ ${count} conditions inserted (${conditions.length - count} already existed)`);
}

async function seedSpells(): Promise<void> {
  console.log('  → Seeding spells...');
  let count = 0;

  for (const spell of spells) {
    const existing = await db
      .select({ id: srdSpells.id })
      .from(srdSpells)
      .where(eq(srdSpells.name, spell.name))
      .limit(1);

    if (existing.length === 0) {
      await db.insert(srdSpells).values({
        name: spell.name,
        level: spell.level,
        school: spell.school,
        castingTime: spell.castingTime,
        castingTimeType: spell.castingTimeType,
        range: spell.range,
        rangeFeet: spell.rangeFeet,
        components: spell.components,
        material: spell.material,
        materialCost: spell.materialCost,
        materialConsumed: spell.materialConsumed,
        duration: spell.duration,
        durationRounds: spell.durationRounds,
        concentration: spell.concentration,
        ritual: spell.ritual,
        description: spell.description,
        higherLevels: spell.higherLevels,
        damage: spell.damage,
        damageScaling: spell.damageScaling,
        damageType: spell.damageType,
        healing: spell.healing,
        healingScaling: spell.healingScaling,
        saveAbility: spell.saveAbility,
        saveEffect: spell.saveEffect,
        attackType: spell.attackType,
        aoeShape: spell.aoeShape,
        aoeSize: spell.aoeSize,
        conditionsApplied: spell.conditionsApplied,
        classes: spell.classes,
        vfxCategory: spell.vfxCategory,
        isSrd: spell.isSrd,
        source: spell.source,
      });
      count++;
    }
  }

  console.log(`     ✓ ${count} spells inserted (${spells.length - count} already existed)`);
}

async function seedItems(): Promise<void> {
  console.log('  → Seeding items...');
  let count = 0;

  for (const item of items) {
    const existing = await db
      .select({ id: srdItems.id })
      .from(srdItems)
      .where(eq(srdItems.name, item.name))
      .limit(1);

    if (existing.length === 0) {
      await db.insert(srdItems).values({
        name: item.name,
        type: item.type,
        rarity: item.rarity,
        description: item.description,
        weight: item.weight,
        cost: item.cost,
        requiresAttunement: item.requiresAttunement,
        attunementRequirement: item.attunementRequirement,
        properties: item.properties,
        damage: item.damage,
        damageType: item.damageType,
        isSrd: item.isSrd,
        isMagic: item.isMagic,
      });
      count++;
    }
  }

  console.log(`     ✓ ${count} items inserted (${items.length - count} already existed)`);
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  console.log('🌱 Starting SRD seed...\n');

  try {
    const classIdMap = await seedClasses();
    await seedClassFeatures(classIdMap);
    await seedRaces();
    await seedBackgrounds();
    await seedFeats();
    await seedConditions();
    await seedSpells();
    await seedItems();

    // Phase 5: upgrade SRD data from 5etools if FIVETOOLS_DATA_DIR is set
    try {
      await seedSrdFromFivetools();
    } catch (err) {
      console.warn('\n⚠ 5etools SRD seed failed (non-critical):', err);
    }

    console.log('\n✅ SRD seed complete!\n');
    console.log('Summary:');
    console.log(`  Classes:         ${classes.length}`);
    console.log(`  Class features:  ${classFeatures.length}`);
    console.log(`  Races:           ${races.length}`);
    console.log(`  Backgrounds:     ${backgrounds.length}`);
    console.log(`  Feats:           ${feats.length}`);
    console.log(`  Conditions:      ${conditions.length}`);
    console.log(`  Spells:          ${spells.length}`);
    console.log(`  Items:           ${items.length}`);
  } catch (err) {
    console.error('\n❌ Seed failed:', err);
    process.exit(1);
  } finally {
    await sql.end();
  }
}

main();
