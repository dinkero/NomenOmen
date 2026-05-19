// ---------------------------------------------------------------------------
// SRD seed from 5etools data files — Phase 5 of 5etools content system
// ---------------------------------------------------------------------------
// When FIVETOOLS_DATA_DIR is set, reads 5etools JSON and upserts SRD content
// into the existing srd_* tables (upgrading the hand-curated seed data).
// When not set, silently skips — existing data remains intact.
// ---------------------------------------------------------------------------

import { readFileSync, existsSync, readdirSync } from 'fs';
import { join } from 'path';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { eq, sql } from 'drizzle-orm';

import {
  srdSpells,
  srdMonsters,
  srdItems,
  srdRaces,
  srdBackgrounds,
  srdFeats,
  srdConditions,
  srdClasses,
  srdSubclasses,
} from '../schema/index.js';

import {
  parseRace,
  parseClass,
  parseSubclass,
  parseBackground,
} from '@nomenomen/shared/parsers/5etools';
import type {
  FivetoolsRace,
  FivetoolsClass,
  FivetoolsSubclass,
  FivetoolsBackground,
} from '@nomenomen/shared/parsers/5etools';

// ── Inline utilities ────────────────────────────────────────────────────────

function readJsonFile<T>(filePath: string): T | null {
  try {
    if (!existsSync(filePath)) return null;
    return JSON.parse(readFileSync(filePath, 'utf-8')) as T;
  } catch {
    console.warn(`[5etools Seed] Could not read: ${filePath}`);
    return null;
  }
}

function isSrd(entity: Record<string, unknown>): boolean {
  return !!(
    entity['srd52'] ||
    entity['basicRules2024'] ||
    entity['srd'] ||
    entity['basicRules']
  );
}

function entriesToText(entries: unknown[]): string {
  if (!entries?.length) return '';
  return entries
    .map((e) => {
      if (typeof e === 'string') {
        return e.replace(/\{@\w+([^}]*)\}/g, (_m: string, rest: string) => {
          const parts = rest.trim().split('|');
          return parts[0]?.trim() ?? '';
        });
      }
      if (typeof e !== 'object' || !e) return '';
      const obj = e as Record<string, unknown>;
      if (Array.isArray(obj['entries']))
        return entriesToText(obj['entries'] as unknown[]);
      if (Array.isArray(obj['items']))
        return entriesToText(obj['items'] as unknown[]);
      if (Array.isArray(obj['rows']))
        return (obj['rows'] as unknown[][])
          .map((r) => r.map(String).join(' | '))
          .join('\n');
      return '';
    })
    .filter(Boolean)
    .join('\n');
}

function fmtCastingTime(time: unknown[]): string {
  if (!time?.length) return '1 action';
  const t = time[0] as Record<string, unknown>;
  return `${t['number']} ${t['unit']}`;
}

function fmtRange(range: unknown): string {
  if (!range) return 'Self';
  const r = range as Record<string, unknown>;
  if (r['type'] === 'special') return 'Special';
  const dist = r['distance'] as Record<string, unknown> | undefined;
  if (!dist) return 'Self';
  if (dist['type'] === 'self') return 'Self';
  if (dist['type'] === 'touch') return 'Touch';
  if (dist['type'] === 'sight') return 'Sight';
  if (dist['type'] === 'unlimited') return 'Unlimited';
  return `${dist['amount']} ${dist['type']}`;
}

function fmtComponents(components: unknown): string {
  if (!components) return '';
  const c = components as Record<string, unknown>;
  const parts: string[] = [];
  if (c['v']) parts.push('V');
  if (c['s']) parts.push('S');
  if (c['m']) {
    const mat =
      typeof c['m'] === 'string'
        ? c['m']
        : ((c['m'] as Record<string, unknown>)?.['text'] as string) ?? '';
    parts.push(`M (${mat})`);
  }
  return parts.join(', ');
}

function fmtDuration(duration: unknown[]): string {
  if (!duration?.length) return 'Instantaneous';
  const d = duration[0] as Record<string, unknown>;
  if (d['type'] === 'instant') return 'Instantaneous';
  if (d['type'] === 'permanent') return 'Until dispelled';
  if (d['type'] === 'special') return 'Special';
  if (d['type'] === 'timed') {
    const t = d['duration'] as Record<string, unknown> | undefined;
    const prefix = d['concentration'] ? 'Concentration, up to ' : '';
    return `${prefix}${t?.['amount']} ${t?.['type']}`;
  }
  return 'Instantaneous';
}

function normalizeSpeed(speed: unknown): Record<string, number> {
  if (!speed || typeof speed !== 'object') return { walk: 30 };
  const s = speed as Record<string, unknown>;
  const result: Record<string, number> = {};
  for (const [k, v] of Object.entries(s)) {
    if (k === 'hover') continue;
    if (typeof v === 'number') result[k] = v;
    else if (typeof v === 'object' && v !== null)
      result[k] = ((v as Record<string, unknown>)['number'] as number) ?? 0;
  }
  return result;
}

// ── Spell seeder ────────────────────────────────────────────────────────────

async function seedSpells(db: ReturnType<typeof drizzle>, dataDir: string): Promise<void> {
  // Try XPHB (2024) first, fall back to PHB (classic)
  const files = [
    join(dataDir, 'spells', 'spells-xphb.json'),
    join(dataDir, 'spells', 'spells-phb.json'),
  ];

  const seenNames = new Set<string>();
  let count = 0;

  for (const file of files) {
    const data = readJsonFile<{ spell?: Record<string, unknown>[] }>(file);
    if (!data?.spell) continue;

    for (const spell of data.spell) {
      if (!isSrd(spell)) continue;
      const name = String(spell['name'] ?? '');
      if (!name || seenNames.has(name)) continue;
      seenNames.add(name);

      const time = (spell['time'] as unknown[]) ?? [];
      const duration = (spell['duration'] as unknown[]) ?? [];
      const concentration = duration.some(
        (d) => (d as Record<string, unknown>)?.['concentration'],
      );

      const classesRaw =
        (spell['classes'] as Record<string, unknown>)?.['fromClassList'] ?? [];
      const classes = (classesRaw as Record<string, unknown>[]).map(
        (c) => String(c['name'] ?? ''),
      );

      await db
        .insert(srdSpells)
        .values({
          name,
          level: (spell['level'] as number) ?? 0,
          school: String(spell['school'] ?? 'A'),
          castingTime: fmtCastingTime(time),
          castingTimeType: fmtCastingTime(time).includes('bonus')
            ? 'bonus_action'
            : fmtCastingTime(time).includes('reaction')
              ? 'reaction'
              : 'action',
          range: fmtRange(spell['range']),
          components: fmtComponents(spell['components']).replace(/ \(.*\)/, ''),
          material: (() => {
            const m = (spell['components'] as Record<string, unknown>)?.['m'];
            if (!m) return undefined;
            return typeof m === 'string'
              ? m
              : String((m as Record<string, unknown>)?.['text'] ?? '');
          })(),
          duration: fmtDuration(duration),
          concentration,
          ritual: !!(spell['ritual']),
          description: entriesToText((spell['entries'] as unknown[]) ?? []),
          higherLevels: spell['entriesHigherLevel']
            ? entriesToText(
                ((spell['entriesHigherLevel'] as Record<string, unknown>[])[0]?.[
                  'entries'
                ] as unknown[]) ?? [],
              )
            : undefined,
          classes: classes,
          isSrd: true,
          source: String(spell['source'] ?? 'XPHB'),
        })
        .onConflictDoUpdate({
          target: srdSpells.name,
          set: {
            level: sql`excluded.level`,
            school: sql`excluded.school`,
            castingTime: sql`excluded.casting_time`,
            range: sql`excluded.range`,
            components: sql`excluded.components`,
            duration: sql`excluded.duration`,
            concentration: sql`excluded.concentration`,
            ritual: sql`excluded.ritual`,
            description: sql`excluded.description`,
            classes: sql`excluded.classes`,
            source: sql`excluded.source`,
          },
        });
      count++;
    }
  }

  console.log(`  ✓ Spells: ${count} SRD entries upserted`);
}

// ── Monster seeder ──────────────────────────────────────────────────────────

async function seedMonsters(db: ReturnType<typeof drizzle>, dataDir: string): Promise<void> {
  const files = [
    join(dataDir, 'bestiary', 'bestiary-xmm.json'),
    join(dataDir, 'bestiary', 'bestiary-mm.json'),
  ];

  const seenNames = new Set<string>();
  let count = 0;

  for (const file of files) {
    const data = readJsonFile<{ monster?: Record<string, unknown>[] }>(file);
    if (!data?.monster) continue;

    for (const m of data.monster) {
      if (!isSrd(m)) continue;
      const name = String(m['name'] ?? '');
      if (!name || seenNames.has(name)) continue;
      seenNames.add(name);

      const acRaw = m['ac'];
      let ac = 10;
      let acNotes: string | undefined;
      if (Array.isArray(acRaw)) {
        const first = acRaw[0];
        if (typeof first === 'number') ac = first;
        else if (typeof first === 'object' && first !== null) {
          ac = (first as Record<string, unknown>)['ac'] as number ?? 10;
          const from = (first as Record<string, unknown>)['from'];
          if (Array.isArray(from)) acNotes = from.join(', ');
        }
      } else if (typeof acRaw === 'number') {
        ac = acRaw;
      }

      const typeRaw = m['type'];
      const type =
        typeof typeRaw === 'string'
          ? typeRaw
          : typeof typeRaw === 'object' && typeRaw !== null
            ? String((typeRaw as Record<string, unknown>)['type'] ?? 'unknown')
            : 'unknown';

      const sizeRaw = m['size'];
      const size = Array.isArray(sizeRaw)
        ? String(sizeRaw[0] ?? 'M')
        : String(sizeRaw ?? 'M');

      const crRaw = m['cr'];
      const cr =
        typeof crRaw === 'object' && crRaw !== null
          ? String((crRaw as Record<string, unknown>)['cr'] ?? '0')
          : String(crRaw ?? '0');

      await db
        .insert(srdMonsters)
        .values({
          name,
          source: String(m['source'] ?? 'XMM'),
          cr,
          type,
          size,
          ac,
          acNotes,
          hpAverage: (m['hp'] as Record<string, unknown>)?.['average'] as number ?? 0,
          hpFormula: (m['hp'] as Record<string, unknown>)?.['formula'] as string | undefined,
          speed: normalizeSpeed(m['speed']),
          str: (m['str'] as number) ?? 10,
          dex: (m['dex'] as number) ?? 10,
          con: (m['con'] as number) ?? 10,
          int: (m['int'] as number) ?? 10,
          wis: (m['wis'] as number) ?? 10,
          cha: (m['cha'] as number) ?? 10,
          traits: ((m['trait'] as Record<string, unknown>[]) ?? []).map((t) => ({
            name: t['name'],
            text: entriesToText((t['entries'] as unknown[]) ?? []),
          })),
          actions: ((m['action'] as Record<string, unknown>[]) ?? []).map((a) => ({
            name: a['name'],
            text: entriesToText((a['entries'] as unknown[]) ?? []),
          })),
          isSrd: true,
        })
        .onConflictDoNothing();
      count++;
    }
  }

  console.log(`  ✓ Monsters: ${count} SRD entries upserted`);
}

// ── Item seeder ─────────────────────────────────────────────────────────────

async function seedItems(db: ReturnType<typeof drizzle>, dataDir: string): Promise<void> {
  let count = 0;

  // Magic / misc items
  const itemsData = readJsonFile<{ item?: Record<string, unknown>[] }>(
    join(dataDir, 'items.json'),
  );
  for (const item of itemsData?.item ?? []) {
    if (!isSrd(item)) continue;
    const name = String(item['name'] ?? '');
    if (!name) continue;

    await db
      .insert(srdItems)
      .values({
        name,
        type: String(item['type'] ?? 'adventuring_gear').toLowerCase(),
        rarity: String(item['rarity'] ?? 'none').toLowerCase().replace(/\s+/g, '_'),
        description: entriesToText((item['entries'] as unknown[]) ?? []),
        weight: item['weight'] as number | undefined,
        cost: item['value'] != null ? `${item['value']} cp` : undefined,
        requiresAttunement: !!(item['reqAttune']),
        damage: item['dmg1'] as string | undefined,
        damageType: item['dmgType'] as string | undefined,
        isSrd: true,
        isMagic: !!(item['wondrous'] || item['staff'] || (item['rarity'] && item['rarity'] !== 'none')),
        properties: {},
      })
      .onConflictDoNothing();
    count++;
  }

  // Base items
  const baseData = readJsonFile<{ baseitem?: Record<string, unknown>[] }>(
    join(dataDir, 'items-base.json'),
  );
  for (const item of baseData?.baseitem ?? []) {
    if (!isSrd(item)) continue;
    const name = String(item['name'] ?? '');
    if (!name) continue;

    await db
      .insert(srdItems)
      .values({
        name,
        type: String(item['type'] ?? 'adventuring_gear').toLowerCase(),
        rarity: 'none',
        description: entriesToText((item['entries'] as unknown[]) ?? []),
        weight: item['weight'] as number | undefined,
        cost: item['value'] != null ? `${item['value']} cp` : undefined,
        requiresAttunement: false,
        damage: item['dmg1'] as string | undefined,
        damageType: item['dmgType'] as string | undefined,
        isSrd: true,
        isMagic: false,
        properties: {},
      })
      .onConflictDoNothing();
    count++;
  }

  console.log(`  ✓ Items: ${count} SRD entries upserted`);
}

// ── Race seeder ─────────────────────────────────────────────────────────────

async function seedRaces(db: ReturnType<typeof drizzle>, dataDir: string): Promise<void> {
  const data = readJsonFile<{ race?: FivetoolsRace[] }>(
    join(dataDir, 'races.json'),
  );
  if (!data?.race) return;

  let count = 0;
  for (const race of data.race) {
    if (!isSrd(race as unknown as Record<string, unknown>)) continue;
    const name = race.name ?? '';
    if (!name) continue;

    // Use the shared enriched parser
    const parsed = parseRace(race);

    // Resolve walking speed (schema column is integer)
    const speed = typeof parsed.speed === 'number'
      ? parsed.speed
      : (parsed.speed as Record<string, number>)['walk'] ?? 30;

    // Map traits to schema format: Array<{ name, description }>
    const traits = parsed.traits.map((t) => ({
      name: t.name,
      description: t.text,
    }));

    // Map subraces to a useful JSONB structure
    const subraces = (parsed.subraces ?? []).map((sr) => ({
      name: sr.name,
      source: sr.source,
      abilityBonuses: sr.abilityBonuses ?? {},
      traits: (sr.traits ?? []).map((t) => ({
        name: t.name,
        description: t.text,
      })),
      skillProficiencies: sr.skillProficiencies ?? [],
      damageResistances: sr.damageResistances ?? [],
    }));

    await db
      .insert(srdRaces)
      .values({
        name,
        size: parsed.size.toLowerCase(),
        speed,
        abilityBonuses: parsed.abilityBonuses ?? {},
        darkvision: parsed.darkvision ?? 0,
        traits,
        languages: parsed.languages ?? [],
        subraces,
        description: parsed.traits.length > 0
          ? parsed.traits.map((t) => `${t.name}: ${t.text}`).join('\n\n')
          : undefined,
      })
      .onConflictDoUpdate({
        target: srdRaces.name,
        set: {
          size: sql`excluded.size`,
          speed: sql`excluded.speed`,
          abilityBonuses: sql`excluded.ability_bonuses`,
          darkvision: sql`excluded.darkvision`,
          traits: sql`excluded.traits`,
          languages: sql`excluded.languages`,
          subraces: sql`excluded.subraces`,
          description: sql`excluded.description`,
        },
      });
    count++;
  }

  console.log(`  ✓ Races: ${count} SRD entries upserted`);
}

// ── Background seeder ───────────────────────────────────────────────────────

async function seedBackgrounds(db: ReturnType<typeof drizzle>, dataDir: string): Promise<void> {
  const data = readJsonFile<{ background?: FivetoolsBackground[] }>(
    join(dataDir, 'backgrounds.json'),
  );
  if (!data?.background) return;

  let count = 0;
  for (const bg of data.background) {
    if (!isSrd(bg as unknown as Record<string, unknown>)) continue;
    const name = bg.name ?? '';
    if (!name) continue;

    // Use the shared enriched parser
    const parsed = parseBackground(bg);

    // Extract feature name and description from entries if present
    // Backgrounds typically have entries like: { type: "entries", name: "Feature: ...", entries: [...] }
    let featureName: string | undefined;
    let featureDescription: string | undefined;
    const entries = (bg.entries ?? []) as unknown[];
    for (const entry of entries) {
      if (typeof entry === 'object' && entry !== null) {
        const e = entry as Record<string, unknown>;
        const entryName = e['name'] as string | undefined;
        if (entryName && (entryName.toLowerCase().startsWith('feature:') || e['type'] === 'entries')) {
          featureName = entryName;
          const subEntries = (e['entries'] as unknown[]) ?? [];
          featureDescription = entriesToText(subEntries);
          break; // Only take the first feature
        }
      }
    }

    // Extract equipment from startingEquipment if present
    const equipment: Array<{ name: string; quantity: number; notes?: string }> = [];
    const startingEquipment = bg.startingEquipment as unknown[];
    if (Array.isArray(startingEquipment)) {
      for (const item of startingEquipment) {
        if (typeof item === 'string') {
          equipment.push({ name: item, quantity: 1 });
        } else if (typeof item === 'object' && item !== null) {
          const itemObj = item as Record<string, unknown>;
          const itemName = itemObj['item'] ?? itemObj['name'];
          if (typeof itemName === 'string') {
            equipment.push({
              name: itemName,
              quantity: typeof itemObj['quantity'] === 'number' ? itemObj['quantity'] : 1,
              notes: typeof itemObj['displayName'] === 'string' ? itemObj['displayName'] : undefined,
            });
          }
        }
      }
    }

    await db
      .insert(srdBackgrounds)
      .values({
        name,
        skillProficiencies: parsed.skillProficiencies ?? [],
        toolProficiencies: parsed.toolProficiencies ?? [],
        languages: parsed.languageProficiencies ?? [],
        equipment,
        featureName,
        featureDescription: featureDescription ?? parsed.description,
        personalityTraits: [],
        ideals: [],
        bonds: [],
        flaws: [],
      })
      .onConflictDoUpdate({
        target: srdBackgrounds.name,
        set: {
          skillProficiencies: sql`excluded.skill_proficiencies`,
          toolProficiencies: sql`excluded.tool_proficiencies`,
          languages: sql`excluded.languages`,
          equipment: sql`excluded.equipment`,
          featureName: sql`excluded.feature_name`,
          featureDescription: sql`excluded.feature_description`,
        },
      });
    count++;
  }

  console.log(`  ✓ Backgrounds: ${count} SRD entries upserted`);
}

// ── Feat seeder ─────────────────────────────────────────────────────────────

async function seedFeats(db: ReturnType<typeof drizzle>, dataDir: string): Promise<void> {
  const data = readJsonFile<{ feat?: Record<string, unknown>[] }>(
    join(dataDir, 'feats.json'),
  );
  if (!data?.feat) return;

  let count = 0;
  for (const feat of data.feat) {
    if (!isSrd(feat)) continue;
    const name = String(feat['name'] ?? '');
    if (!name) continue;

    await db
      .insert(srdFeats)
      .values({
        name,
        description: entriesToText((feat['entries'] as unknown[]) ?? []),
        prerequisite: undefined,
        abilityIncrease: undefined,
        benefits: {},
      })
      .onConflictDoUpdate({
        target: srdFeats.name,
        set: { description: sql`excluded.description` },
      });
    count++;
  }

  console.log(`  ✓ Feats: ${count} SRD entries upserted`);
}

// ── Condition seeder ────────────────────────────────────────────────────────

async function seedConditions(db: ReturnType<typeof drizzle>, dataDir: string): Promise<void> {
  const data = readJsonFile<{
    condition?: Record<string, unknown>[];
    disease?: Record<string, unknown>[];
  }>(join(dataDir, 'conditionsdiseases.json'));
  if (!data) return;

  let count = 0;
  for (const cond of [...(data.condition ?? []), ...(data.disease ?? [])]) {
    if (!isSrd(cond)) continue;
    const name = String(cond['name'] ?? '');
    if (!name) continue;

    await db
      .insert(srdConditions)
      .values({
        name,
        description: entriesToText((cond['entries'] as unknown[]) ?? []),
        effects: {},
      })
      .onConflictDoUpdate({
        target: srdConditions.name,
        set: { description: sql`excluded.description` },
      });
    count++;
  }

  console.log(`  ✓ Conditions: ${count} SRD entries upserted`);
}

// ── Class seeder ────────────────────────────────────────────────────────────

async function seedClasses(db: ReturnType<typeof drizzle>, dataDir: string): Promise<void> {
  const classDir = join(dataDir, 'class');
  if (!existsSync(classDir)) {
    console.log('  ⚠ class/ directory not found — skipping classes');
    return;
  }

  const files = readdirSync(classDir).filter(
    (f) => f.startsWith('class-') && f.endsWith('.json') && f !== 'class-index.json',
  );

  let classCount = 0;
  let subclassCount = 0;

  for (const file of files) {
    const data = readJsonFile<{
      class?: FivetoolsClass[];
      subclass?: FivetoolsSubclass[];
    }>(join(classDir, file));
    if (!data) continue;

    for (const cls of data.class ?? []) {
      if (!isSrd(cls as unknown as Record<string, unknown>)) continue;
      const name = cls.name ?? '';
      if (!name) continue;

      // Use the shared enriched parser
      const parsed = parseClass(cls);

      const isSpellcaster = !!parsed.spellcastingAbility;
      const spellProgression = isSpellcaster
        ? (parsed.casterProgression ?? 'full')
        : 'none';

      // Map armor proficiency strings (parser returns string[] of raw values like "light", "medium", "heavy", "shields")
      const armorProfs = (parsed.armorProficiencies ?? []).map((p) =>
        typeof p === 'string' ? p : String(p),
      );

      // Map weapon proficiency strings
      const weaponProfs = (parsed.weaponProficiencies ?? []).map((p) =>
        typeof p === 'string' ? p : String(p),
      );

      // Map tool proficiency strings
      const toolProfs = (parsed.toolProficiencies ?? []).map((p) =>
        typeof p === 'string' ? p : String(p),
      );

      await db
        .insert(srdClasses)
        .values({
          name,
          hitDie: parsed.hitDie,
          savingThrowProficiencies: parsed.savingThrows ?? [],
          armorProficiencies: armorProfs,
          weaponProficiencies: weaponProfs,
          toolProficiencies: toolProfs,
          skillChoices: parsed.skillChoices ?? null,
          spellcastingAbility: parsed.spellcastingAbility,
          isSpellcaster,
          spellProgression,
          description: parsed.features.length > 0
            ? parsed.features
                .filter((f) => f.text)
                .map((f) => `Level ${f.level} — ${f.name}: ${f.text}`)
                .join('\n\n')
            : undefined,
        })
        .onConflictDoUpdate({
          target: srdClasses.name,
          set: {
            hitDie: sql`excluded.hit_die`,
            savingThrowProficiencies: sql`excluded.saving_throw_proficiencies`,
            armorProficiencies: sql`excluded.armor_proficiencies`,
            weaponProficiencies: sql`excluded.weapon_proficiencies`,
            toolProficiencies: sql`excluded.tool_proficiencies`,
            skillChoices: sql`excluded.skill_choices`,
            spellcastingAbility: sql`excluded.spellcasting_ability`,
            isSpellcaster: sql`excluded.is_spellcaster`,
            spellProgression: sql`excluded.spell_progression`,
            description: sql`excluded.description`,
          },
        });
      classCount++;
    }

    for (const sub of data.subclass ?? []) {
      if (!isSrd(sub as unknown as Record<string, unknown>)) continue;
      const subName = sub.name ?? '';
      const className = sub.className ?? '';
      if (!subName || !className) continue;

      // Use the shared enriched parser for subclass
      const parsedSub = parseSubclass(sub);

      // Find the parent class id
      const parentClassRows = await db
        .select({ id: srdClasses.id })
        .from(srdClasses)
        .where(eq(srdClasses.name, className))
        .limit(1);
      const parentClass = parentClassRows[0];
      if (!parentClass) continue;

      // Build description from subclass features if any have text
      const subDescription = parsedSub.features.length > 0
        ? parsedSub.features
            .filter((f) => f.text)
            .map((f) => `Level ${f.level} — ${f.name}: ${f.text}`)
            .join('\n\n') || undefined
        : undefined;

      await db
        .insert(srdSubclasses)
        .values({
          classId: parentClass.id,
          name: subName,
          description: subDescription,
          subclassLevel: parsedSub.features.length > 0
            ? parsedSub.features[0]!.level
            : 3,
        })
        .onConflictDoNothing();
      subclassCount++;
    }
  }

  console.log(`  ✓ Classes: ${classCount} SRD entries, ${subclassCount} subclasses upserted`);
}

// ── Main export ─────────────────────────────────────────────────────────────

export async function seedSrdFromFivetools(
  dbInstance?: ReturnType<typeof drizzle>,
): Promise<void> {
  const dataDir = process.env['FIVETOOLS_DATA_DIR'];

  if (!dataDir) {
    console.log(
      '[5etools Seed] FIVETOOLS_DATA_DIR not set — skipping (existing seed data remains)',
    );
    return;
  }

  if (!existsSync(dataDir)) {
    console.warn(`[5etools Seed] Directory not found: ${dataDir} — skipping`);
    return;
  }

  let db: ReturnType<typeof drizzle>;
  let ownConnection = false;

  if (dbInstance) {
    db = dbInstance;
  } else {
    // Create a standalone connection for direct script usage
    const DATABASE_URL = process.env['DATABASE_URL'];
    if (!DATABASE_URL) {
      console.error('[5etools Seed] DATABASE_URL not set');
      return;
    }
    const sqlConn = postgres(DATABASE_URL, { max: 5 });
    db = drizzle(sqlConn);
    ownConnection = true;

    // Cleanup on exit
    process.on('exit', () => {
      if (ownConnection) sqlConn.end().catch(() => {});
    });
  }

  console.log(`[5etools Seed] Seeding SRD content from: ${dataDir}`);

  await seedSpells(db, dataDir);
  await seedMonsters(db, dataDir);
  await seedItems(db, dataDir);
  await seedRaces(db, dataDir);
  await seedBackgrounds(db, dataDir);
  await seedFeats(db, dataDir);
  await seedConditions(db, dataDir);
  await seedClasses(db, dataDir);

  console.log('[5etools Seed] Complete');
}
