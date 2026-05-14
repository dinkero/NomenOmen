// ---------------------------------------------------------------------------
// Full 5etools import for the test campaign
// ---------------------------------------------------------------------------
// Imports ALL content from the 5etools data directory into the campaign_content
// table for the "Legends of the Forgotten Realms" test campaign.
//
// Run: pnpm --filter @nomenomen/server db:seed-campaign-content
// Requires: FIVETOOLS_DATA_DIR env var pointing to 5etools data directory
// ---------------------------------------------------------------------------

import dotenv from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { existsSync, readdirSync, readFileSync } from 'fs';
import { join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const envCandidates = [
  resolve(process.cwd(), '.env'),
  resolve(process.cwd(), '../../.env'),
  resolve(process.cwd(), '../../../.env'),
  resolve(__dirname, '../../../../.env'),
  resolve(__dirname, '../../../../../.env'),
];
for (const p of envCandidates) {
  if (existsSync(p)) { dotenv.config({ path: p, override: false }); break; }
}

// Set FIVETOOLS_DATA_DIR if not already set — default to local path
if (!process.env['FIVETOOLS_DATA_DIR']) {
  const defaultPath = resolve(__dirname, '../../../../../5etools-v2.28.0/data');
  if (existsSync(defaultPath)) {
    process.env['FIVETOOLS_DATA_DIR'] = defaultPath;
    console.log(`  Auto-detected 5etools data at: ${defaultPath}`);
  }
}

import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { eq, sql } from 'drizzle-orm';
import * as schema from '../schema/index.js';

// ── DB connection ─────────────────────────────────────────────────────────────

const DATABASE_URL = process.env['DATABASE_URL'];
if (!DATABASE_URL) { console.error('❌ DATABASE_URL not set'); process.exit(1); }

const FIVETOOLS_DATA_DIR = process.env['FIVETOOLS_DATA_DIR'];
if (!FIVETOOLS_DATA_DIR || !existsSync(FIVETOOLS_DATA_DIR)) {
  console.error(`❌ FIVETOOLS_DATA_DIR not set or not found: ${FIVETOOLS_DATA_DIR}`);
  console.error('   Set FIVETOOLS_DATA_DIR in your .env to the 5etools data directory.');
  process.exit(1);
}

const sqlConn = postgres(DATABASE_URL, { max: 5 });
const db = drizzle(sqlConn, { schema });

// ── Helpers ───────────────────────────────────────────────────────────────────

function readJson<T>(filePath: string): T | null {
  try {
    if (!existsSync(filePath)) return null;
    return JSON.parse(readFileSync(filePath, 'utf-8')) as T;
  } catch {
    return null;
  }
}

function stripTags(text: string): string {
  return text.replace(/\{@(\w+)([^}]*)\}/g, (_m, tag, rest) => {
    const parts = (rest as string).trim().split('|');
    const main = parts[0]?.trim() ?? '';
    if (tag === 'dc') return `DC ${main}`;
    if (tag === 'hit') return main.startsWith('+') || main.startsWith('-') ? main : `+${main}`;
    if (tag === 'chance') return `${main}%`;
    if (tag === 'recharge') return `(Recharge ${main}-6)`;
    if (tag === 'h') return '';
    if (tag === 'atk') {
      if (main.includes('mw') && main.includes('rw')) return 'Melee or Ranged Weapon Attack';
      if (main.includes('ms')) return 'Melee Spell Attack';
      if (main.includes('rs')) return 'Ranged Spell Attack';
      if (main.includes('mw')) return 'Melee Weapon Attack';
      if (main.includes('rw')) return 'Ranged Weapon Attack';
    }
    return main || parts[1]?.trim() || '';
  });
}

function entriesToText(entries: unknown[]): string {
  if (!entries?.length) return '';
  return entries.map(e => {
    if (typeof e === 'string') return stripTags(e);
    if (typeof e !== 'object' || !e) return '';
    const obj = e as Record<string, unknown>;
    const sub = (obj['entries'] ?? obj['items']) as unknown[] | undefined;
    if (Array.isArray(sub)) {
      const header = obj['name'] ? `${obj['name']}: ` : '';
      return header + entriesToText(sub);
    }
    if (Array.isArray(obj['rows'])) {
      return (obj['rows'] as unknown[][]).map(r =>
        r.map(c => typeof c === 'string' ? stripTags(c) : String(c ?? '')).join(' | ')
      ).join('\n');
    }
    return '';
  }).filter(Boolean).join('\n');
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

function fmtComponents(c: unknown): string {
  if (!c) return '';
  const comp = c as Record<string, unknown>;
  const parts: string[] = [];
  if (comp['v']) parts.push('V');
  if (comp['s']) parts.push('S');
  if (comp['m']) {
    const mat = typeof comp['m'] === 'string' ? comp['m'] : ((comp['m'] as Record<string, unknown>)?.['text'] as string) ?? '';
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

function normalizeSpeed(speed: unknown): Record<string, number | string> {
  if (!speed || typeof speed !== 'object') return { walk: 30 };
  const result: Record<string, number | string> = {};
  for (const [k, v] of Object.entries(speed as Record<string, unknown>)) {
    if (k === 'hover') continue;
    if (typeof v === 'number') result[k] = v;
    else if (typeof v === 'object' && v) result[k] = ((v as Record<string, unknown>)['number'] as number) ?? 0;
  }
  return result;
}

// ── Batch upsert ──────────────────────────────────────────────────────────────

const BATCH = 100;

async function batchUpsert(rows: Array<{
  campaignId: string;
  contentType: string;
  source: string;
  name: string;
  data: Record<string, unknown>;
  isSrd: boolean;
}>) {
  // Deduplicate within the entire set first (last entry wins for duplicates)
  const seen = new Map<string, typeof rows[0]>();
  for (const r of rows) {
    seen.set(`${r.contentType}||${r.name}||${r.source}`, r);
  }
  const deduped = [...seen.values()];

  for (let i = 0; i < deduped.length; i += BATCH) {
    const chunk = deduped.slice(i, i + BATCH);
    await db.insert(schema.campaignContent)
      .values(chunk.map(r => ({
        campaignId: r.campaignId,
        contentType: r.contentType,
        source: r.source,
        name: r.name,
        data: r.data,
        isSrd: r.isSrd,
      })))
      .onConflictDoUpdate({
        target: [
          schema.campaignContent.campaignId,
          schema.campaignContent.contentType,
          schema.campaignContent.name,
          schema.campaignContent.source,
        ],
        set: {
          data: sql`excluded.data`,
          updatedAt: new Date(),
        },
      });
  }
}

// ── Class map from sources.json ────────────────────────────────────────────────

function buildSpellClassMap(dataDir: string): Map<string, string[]> {
  const map = new Map<string, string[]>();
  const src = readJson<Record<string, unknown>>(join(dataDir, 'spells', 'sources.json'));
  if (!src?.['spell']) return map;
  for (const [spellName, spellData] of Object.entries(src['spell'] as Record<string, unknown>)) {
    if (!spellData || typeof spellData !== 'object') continue;
    const classes: string[] = [];
    for (const [className] of Object.entries(spellData as Record<string, unknown>)) {
      if (className !== '_meta') classes.push(className);
    }
    if (classes.length) map.set(spellName.toLowerCase(), classes);
  }
  return map;
}

// ── Importers ─────────────────────────────────────────────────────────────────

async function importAllSpells(campaignId: string, dataDir: string) {
  const classMap = buildSpellClassMap(dataDir);
  const spellDir = join(dataDir, 'spells');
  const files = readdirSync(spellDir).filter(f => f.startsWith('spells-') && f.endsWith('.json'));

  let total = 0;
  for (const file of files) {
    const data = readJson<{ spell?: Record<string, unknown>[] }>(join(spellDir, file));
    if (!data?.spell?.length) continue;

    const rows = data.spell.map(spell => {
      const duration = (spell['duration'] as unknown[]) ?? [];
      const classes = classMap.get(String(spell['name'] ?? '').toLowerCase()) ?? [];
      return {
        campaignId,
        contentType: 'spell',
        source: String(spell['source'] ?? file.replace('spells-','').replace('.json','').toUpperCase()),
        name: String(spell['name'] ?? ''),
        isSrd: !!(spell['srd52'] || spell['basicRules2024'] || spell['srd'] || spell['basicRules']),
        data: {
          name: spell['name'],
          source: spell['source'],
          level: spell['level'] ?? 0,
          school: spell['school'] ?? 'A',
          castingTime: fmtCastingTime((spell['time'] as unknown[]) ?? []),
          range: fmtRange(spell['range']),
          components: fmtComponents(spell['components']),
          duration: fmtDuration(duration),
          concentration: duration.some((d: unknown) => (d as Record<string, unknown>)?.['concentration']),
          ritual: !!(spell['ritual']),
          description: entriesToText((spell['entries'] as unknown[]) ?? []),
          higherLevel: spell['entriesHigherLevel']
            ? entriesToText(((spell['entriesHigherLevel'] as Record<string, unknown>[])[0]?.['entries'] as unknown[]) ?? [])
            : undefined,
          classes,
          damageTypes: spell['damageInflict'] ?? [],
          savingThrows: spell['savingThrow'] ?? [],
          conditions: spell['conditionInflict'] ?? [],
          isSrd: !!(spell['srd52'] || spell['basicRules2024'] || spell['srd'] || spell['basicRules']),
        } as Record<string, unknown>,
      };
    }).filter(r => r.name);

    await batchUpsert(rows);
    total += rows.length;
    process.stdout.write(`\r  Spells: ${total} from ${file}...                    `);
  }
  console.log(`\r  ✓ Spells: ${total} imported`);
  return total;
}

async function importAllMonsters(campaignId: string, dataDir: string) {
  const bestiaryDir = join(dataDir, 'bestiary');
  const files = readdirSync(bestiaryDir).filter(f => f.startsWith('bestiary-') && f.endsWith('.json'));

  // Pre-load all fluff files into a lookup: "name||source" → { entries, images }
  const fluffMap = new Map<string, { entries?: unknown[]; images?: unknown[] }>();
  const fluffFiles = readdirSync(bestiaryDir).filter(f => f.startsWith('fluff-bestiary-') && f.endsWith('.json'));
  for (const ff of fluffFiles) {
    const fluff = readJson<{ monsterFluff?: Record<string, unknown>[] }>(join(bestiaryDir, ff));
    for (const mf of fluff?.monsterFluff ?? []) {
      const key = `${String(mf['name'] ?? '').toLowerCase()}||${String(mf['source'] ?? '')}`;
      fluffMap.set(key, { entries: mf['entries'] as unknown[] | undefined, images: mf['images'] as unknown[] | undefined });
    }
  }
  console.log(`  Loaded ${fluffMap.size} monster fluff entries`);

  let total = 0;
  for (const file of files) {
    const data = readJson<{ monster?: Record<string, unknown>[] }>(join(bestiaryDir, file));
    if (!data?.monster?.length) continue;

    const rows = data.monster.map(m => {
      const acRaw = m['ac'];
      let ac = 10, acNotes: string | undefined;
      if (Array.isArray(acRaw)) {
        const first = acRaw[0];
        if (typeof first === 'number') ac = first;
        else if (first && typeof first === 'object') {
          ac = (first as Record<string, unknown>)['ac'] as number ?? 10;
          const from = (first as Record<string, unknown>)['from'];
          if (Array.isArray(from)) acNotes = from.join(', ');
        }
      } else if (typeof acRaw === 'number') ac = acRaw;

      const typeRaw = m['type'];
      const type = typeof typeRaw === 'string' ? typeRaw
        : typeof typeRaw === 'object' && typeRaw ? String((typeRaw as Record<string, unknown>)['type'] ?? 'unknown') : 'unknown';

      const crRaw = m['cr'];
      const cr = typeof crRaw === 'object' && crRaw ? String((crRaw as Record<string, unknown>)['cr'] ?? '0') : String(crRaw ?? '0');

      return {
        campaignId,
        contentType: 'monster',
        source: String(m['source'] ?? file.replace('bestiary-','').replace('.json','').toUpperCase()),
        name: String(m['name'] ?? ''),
        isSrd: !!(m['srd52'] || m['basicRules2024'] || m['srd'] || m['basicRules']),
        data: {
          name: m['name'], source: m['source'],
          size: Array.isArray(m['size']) ? m['size'][0] : (m['size'] ?? 'M'),
          type, alignment: m['alignment'] ? (Array.isArray(m['alignment']) ? m['alignment'].join(' ') : m['alignment']) : null,
          ac, acNote: acNotes,
          hp: (m['hp'] as Record<string, unknown>)?.['average'] ?? 0,
          hpFormula: (m['hp'] as Record<string, unknown>)?.['formula'],
          speed: normalizeSpeed(m['speed']),
          abilities: { str: m['str'] ?? 10, dex: m['dex'] ?? 10, con: m['con'] ?? 10, int: m['int'] ?? 10, wis: m['wis'] ?? 10, cha: m['cha'] ?? 10 },
          savingThrows: m['save'] ?? {},
          skills: m['skill'] ?? {},
          damageResistances: m['resist'] ?? [],
          damageImmunities: m['immune'] ?? [],
          conditionImmunities: m['conditionImmune'] ?? [],
          senses: Array.isArray(m['senses']) ? m['senses'].join(', ') : null,
          languages: Array.isArray(m['languages']) ? m['languages'].join(', ') : (m['languages'] ?? null),
          cr,
          traits: ((m['trait'] as Record<string, unknown>[]) ?? []).map(t => ({ name: t['name'], text: entriesToText((t['entries'] as unknown[]) ?? []) })),
          actions: ((m['action'] as Record<string, unknown>[]) ?? []).map(a => ({ name: a['name'], text: entriesToText((a['entries'] as unknown[]) ?? []) })),
          bonusActions: ((m['bonus'] as Record<string, unknown>[]) ?? []).map(b => ({ name: b['name'], text: entriesToText((b['entries'] as unknown[]) ?? []) })),
          reactions: ((m['reaction'] as Record<string, unknown>[]) ?? []).map(r => ({ name: r['name'], text: entriesToText((r['entries'] as unknown[]) ?? []) })),
          legendaryActions: ((m['legendary'] as Record<string, unknown>[]) ?? []).map(l => ({ name: l['name'], text: entriesToText((l['entries'] as unknown[]) ?? []) })),
          isSrd: !!(m['srd52'] || m['basicRules2024'] || m['srd'] || m['basicRules']),
          // Token & fluff image URLs — served via local proxy/cache route
          // (fetches from 5e.tools CDN on first access, then serves from disk)
          hasToken: !!(m['hasToken']),
          tokenUrl: m['hasToken'] ? `/api/v1/images/5etools/bestiary/tokens/${encodeURIComponent(String(m['source']))}/${encodeURIComponent(String(m['name']))}.webp` : null,
          // Fluff data (lore text + artwork)
          ...(() => {
            const fluffKey = `${String(m['name'] ?? '').toLowerCase()}||${String(m['source'] ?? '')}`;
            const fluff = fluffMap.get(fluffKey);
            if (!fluff) return {};
            const imageEntry = (fluff.images as Record<string, unknown>[] | undefined)?.[0];
            const imagePath = imageEntry ? (imageEntry['href'] as Record<string, unknown>)?.['path'] as string | undefined : undefined;
            return {
              fluffText: fluff.entries ? entriesToText(fluff.entries) : null,
              fluffImageUrl: imagePath ? `/api/v1/images/5etools/${imagePath}` : null,
              fluffImageCredit: imageEntry ? imageEntry['credit'] as string | undefined : null,
            };
          })(),
        } as Record<string, unknown>,
      };
    }).filter(r => r.name);

    await batchUpsert(rows);
    total += rows.length;
    process.stdout.write(`\r  Monsters: ${total} (${file})...                    `);
  }
  console.log(`\r  ✓ Monsters: ${total} imported`);
  return total;
}

async function importAllItems(campaignId: string, dataDir: string) {
  let total = 0;

  // Load item fluff data (artwork)
  const fluffMap = new Map<string, { entries?: unknown[]; images?: Record<string, unknown>[] }>();
  const fluffData = readJson<{ itemFluff?: Record<string, unknown>[] }>(join(dataDir, 'fluff-items.json'));
  if (fluffData?.itemFluff) {
    for (const fluff of fluffData.itemFluff) {
      const key = `${String(fluff['name'] ?? '').toLowerCase()}||${String(fluff['source'] ?? '')}`;
      fluffMap.set(key, {
        entries: fluff['entries'] as unknown[] | undefined,
        images: fluff['images'] as Record<string, unknown>[] | undefined,
      });
    }
  }
  console.log(`  Loaded ${fluffMap.size} item fluff entries (${[...fluffMap.values()].filter(f => f.images?.length).length} with images)`);

  // Magic/misc items
  const itemsData = readJson<{ item?: Record<string, unknown>[] }>(join(dataDir, 'items.json'));
  if (itemsData?.item?.length) {
    const rows = itemsData.item.map(item => {
      const fluffKey = `${String(item['name'] ?? '').toLowerCase()}||${String(item['source'] ?? '')}`;
      const fluff = fluffMap.get(fluffKey);
      const imageEntry = fluff?.images?.[0];
      const imagePath = imageEntry ? (imageEntry['href'] as Record<string, unknown>)?.['path'] as string | undefined : undefined;
      if (imagePath) matchCount++;

      return {
        campaignId, contentType: 'item',
        source: String(item['source'] ?? 'DMG'),
        name: String(item['name'] ?? ''),
        isSrd: !!(item['srd52'] || item['basicRules2024'] || item['srd'] || item['basicRules']),
        data: {
          name: item['name'], source: item['source'],
          type: item['type'] ?? 'G', rarity: item['rarity'] ?? 'none',
          weight: item['weight'], value: item['value'],
          description: entriesToText((item['entries'] as unknown[]) ?? []),
          requiresAttunement: !!(item['reqAttune']),
          damage: item['dmg1'], damageType: item['dmgType'], ac: item['ac'],
          properties: item['property'] ?? [], baseItem: item['baseItem'],
          tier: item['tier'],
          isWeapon: !!(item['weapon'] || item['dmg1']),
          isArmor: !!(item['armor'] || item['ac']),
          isSrd: !!(item['srd52'] || item['basicRules2024'] || item['srd'] || item['basicRules']),
          fluffImageUrl: imagePath ? `/api/v1/images/5etools/${imagePath}` : null,
          fluffImageCredit: imageEntry ? (imageEntry['credit'] as string | undefined) ?? null : null,
        } as Record<string, unknown>,
      };
    }).filter(r => r.name);
    console.log(`  DEBUG: ${matchCount} items matched with fluff images out of ${rows.length}`);
    // Debug: show first matched row
    const firstWithImg = rows.find(r => (r.data as Record<string, unknown>)['fluffImageUrl']);
    if (firstWithImg) {
      console.log(`  DEBUG: first match: ${firstWithImg.name} -> ${(firstWithImg.data as Record<string, unknown>)['fluffImageUrl']}`);
    } else {
      console.log(`  DEBUG: NO rows have fluffImageUrl set!`);
    }
    await batchUpsert(rows);
    total += rows.length;
  }

  // Base items
  const baseData = readJson<{ baseitem?: Record<string, unknown>[] }>(join(dataDir, 'items-base.json'));
  if (baseData?.baseitem?.length) {
    const rows = baseData.baseitem.map(item => {
      const fluffKey = `${String(item['name'] ?? '').toLowerCase()}||${String(item['source'] ?? '')}`;
      const fluff = fluffMap.get(fluffKey);
      const imageEntry = fluff?.images?.[0];
      const imagePath = imageEntry ? (imageEntry['href'] as Record<string, unknown>)?.['path'] as string | undefined : undefined;

      return {
        campaignId, contentType: 'base_item',
        source: String(item['source'] ?? 'XPHB'),
        name: String(item['name'] ?? ''),
        isSrd: !!(item['srd52'] || item['basicRules2024'] || item['srd'] || item['basicRules']),
        data: {
          name: item['name'], source: item['source'],
          type: item['type'] ?? 'G', rarity: 'none',
          weight: item['weight'], value: item['value'],
          description: entriesToText((item['entries'] as unknown[]) ?? []),
          requiresAttunement: false,
          damage: item['dmg1'], damageType: item['dmgType'], ac: item['ac'],
          properties: item['property'] ?? [],
          isWeapon: !!(item['weapon'] || item['dmg1']),
          isArmor: !!(item['armor'] || item['ac']),
          isSrd: !!(item['srd52'] || item['basicRules2024'] || item['srd'] || item['basicRules']),
          fluffImageUrl: imagePath ? `/api/v1/images/5etools/${imagePath}` : null,
          fluffImageCredit: imageEntry ? (imageEntry['credit'] as string | undefined) ?? null : null,
        } as Record<string, unknown>,
      };
    }).filter(r => r.name);
    await batchUpsert(rows);
    total += rows.length;
  }

  console.log(`  ✓ Items: ${total} imported`);
  return total;
}

async function importAllRaces(campaignId: string, dataDir: string) {
  const data = readJson<{ race?: Record<string, unknown>[] }>(join(dataDir, 'races.json'));
  if (!data?.race?.length) return 0;

  const rows = data.race.map(race => {
    const abilityBonuses: Record<string, number> = {};
    for (const a of (race['ability'] as Record<string, unknown>[]) ?? []) {
      for (const [k, v] of Object.entries(a)) { if (typeof v === 'number') abilityBonuses[k] = v; }
    }
    const speedRaw = race['speed'];
    const speed = typeof speedRaw === 'number' ? speedRaw : ((speedRaw as Record<string, unknown>)?.['walk'] as number) ?? 30;
    return {
      campaignId, contentType: 'race',
      source: String(race['source'] ?? 'XPHB'),
      name: String(race['name'] ?? ''),
      isSrd: !!(race['srd52'] || race['basicRules2024'] || race['srd'] || race['basicRules']),
      data: {
        name: race['name'], source: race['source'],
        size: Array.isArray(race['size']) ? race['size'][0] : (race['size'] ?? 'M'),
        speed, abilityBonuses, darkvision: race['darkvision'] ?? 0,
        traits: ((race['entries'] as unknown[]) ?? [])
          .filter((e): e is Record<string, unknown> => typeof e === 'object' && e !== null && (e as Record<string, unknown>)['type'] === 'entries')
          .map(e => ({ name: e['name'] ?? '', text: entriesToText((e['entries'] as unknown[]) ?? []) })),
        isSrd: !!(race['srd52'] || race['basicRules2024'] || race['srd'] || race['basicRules']),
      } as Record<string, unknown>,
    };
  }).filter(r => r.name);

  await batchUpsert(rows);
  console.log(`  ✓ Races: ${rows.length} imported`);
  return rows.length;
}

async function importAllBackgrounds(campaignId: string, dataDir: string) {
  const data = readJson<{ background?: Record<string, unknown>[] }>(join(dataDir, 'backgrounds.json'));
  if (!data?.background?.length) return 0;

  const rows = data.background.map(bg => {
    const skillProfs: string[] = [];
    for (const sp of (bg['skillProficiencies'] as Record<string, unknown>[]) ?? []) {
      for (const [k, v] of Object.entries(sp)) { if (v === true) skillProfs.push(k); }
    }
    return {
      campaignId, contentType: 'background',
      source: String(bg['source'] ?? 'XPHB'),
      name: String(bg['name'] ?? ''),
      isSrd: !!(bg['srd52'] || bg['basicRules2024'] || bg['srd'] || bg['basicRules']),
      data: {
        name: bg['name'], source: bg['source'],
        skillProficiencies: skillProfs,
        description: entriesToText((bg['entries'] as unknown[]) ?? []),
        isSrd: !!(bg['srd52'] || bg['basicRules2024'] || bg['srd'] || bg['basicRules']),
      } as Record<string, unknown>,
    };
  }).filter(r => r.name);

  await batchUpsert(rows);
  console.log(`  ✓ Backgrounds: ${rows.length} imported`);
  return rows.length;
}

async function importAllFeats(campaignId: string, dataDir: string) {
  const data = readJson<{ feat?: Record<string, unknown>[] }>(join(dataDir, 'feats.json'));
  if (!data?.feat?.length) return 0;

  const rows = data.feat.map(feat => ({
    campaignId, contentType: 'feat',
    source: String(feat['source'] ?? 'XPHB'),
    name: String(feat['name'] ?? ''),
    isSrd: !!(feat['srd52'] || feat['basicRules2024'] || feat['srd'] || feat['basicRules']),
    data: {
      name: feat['name'], source: feat['source'],
      description: entriesToText((feat['entries'] as unknown[]) ?? []),
      prerequisites: feat['prerequisite'],
      isSrd: !!(feat['srd52'] || feat['basicRules2024'] || feat['srd'] || feat['basicRules']),
    } as Record<string, unknown>,
  })).filter(r => r.name);

  await batchUpsert(rows);
  console.log(`  ✓ Feats: ${rows.length} imported`);
  return rows.length;
}

async function importAllConditions(campaignId: string, dataDir: string) {
  const data = readJson<{ condition?: Record<string, unknown>[]; disease?: Record<string, unknown>[] }>(
    join(dataDir, 'conditionsdiseases.json')
  );
  if (!data) return 0;

  const all = [...(data.condition ?? []), ...(data.disease ?? [])];
  const rows = all.map(c => ({
    campaignId, contentType: 'condition',
    source: String(c['source'] ?? 'XPHB'),
    name: String(c['name'] ?? ''),
    isSrd: !!(c['srd52'] || c['basicRules2024'] || c['srd'] || c['basicRules']),
    data: {
      name: c['name'], source: c['source'],
      description: entriesToText((c['entries'] as unknown[]) ?? []),
      isSrd: !!(c['srd52'] || c['basicRules2024'] || c['srd'] || c['basicRules']),
    } as Record<string, unknown>,
  })).filter(r => r.name);

  await batchUpsert(rows);
  console.log(`  ✓ Conditions/Diseases: ${rows.length} imported`);
  return rows.length;
}

async function importAllOptionalFeatures(campaignId: string, dataDir: string) {
  const data = readJson<{ optionalfeature?: Record<string, unknown>[] }>(
    join(dataDir, 'optionalfeatures.json')
  );
  if (!data?.optionalfeature?.length) return 0;

  const rows = data.optionalfeature.map(f => ({
    campaignId, contentType: 'optional_feature',
    source: String(f['source'] ?? 'XPHB'),
    name: String(f['name'] ?? ''),
    isSrd: !!(f['srd52'] || f['basicRules2024'] || f['srd'] || f['basicRules']),
    data: {
      name: f['name'], source: f['source'],
      featureTypes: f['featureType'] ?? [],
      description: entriesToText((f['entries'] as unknown[]) ?? []),
      prerequisites: f['prerequisite'],
      isSrd: !!(f['srd52'] || f['basicRules2024'] || f['srd'] || f['basicRules']),
    } as Record<string, unknown>,
  })).filter(r => r.name);

  await batchUpsert(rows);
  console.log(`  ✓ Optional Features: ${rows.length} imported`);
  return rows.length;
}

async function importAllDeities(campaignId: string, dataDir: string) {
  const data = readJson<{ deity?: Record<string, unknown>[] }>(join(dataDir, 'deities.json'));
  if (!data?.deity?.length) return 0;

  const rows = data.deity.map(d => ({
    campaignId, contentType: 'deity',
    source: String(d['source'] ?? 'PHB'),
    name: String(d['name'] ?? ''),
    isSrd: !!(d['srd52'] || d['basicRules2024'] || d['srd'] || d['basicRules']),
    data: {
      name: d['name'], source: d['source'],
      pantheon: d['pantheon'],
      alignment: d['alignment'],
      domains: d['domains'],
      symbol: d['symbol'],
      description: entriesToText((d['entries'] as unknown[]) ?? []),
      isSrd: false,
    } as Record<string, unknown>,
  })).filter(r => r.name);

  await batchUpsert(rows);
  console.log(`  ✓ Deities: ${rows.length} imported`);
  return rows.length;
}

async function importAllClasses(campaignId: string, dataDir: string) {
  const classDir = join(dataDir, 'class');
  if (!existsSync(classDir)) return 0;

  const files = readdirSync(classDir).filter(f => f.startsWith('class-') && f.endsWith('.json') && !f.includes('fluff') && f !== 'class-index.json');

  let classCount = 0, subclassCount = 0;
  const classRows: Parameters<typeof batchUpsert>[0] = [];
  const subclassRows: Parameters<typeof batchUpsert>[0] = [];

  for (const file of files) {
    const data = readJson<{ class?: Record<string, unknown>[]; subclass?: Record<string, unknown>[] }>(join(classDir, file));
    if (!data) continue;

    for (const cls of data.class ?? []) {
      const name = String(cls['name'] ?? '');
      if (!name) continue;
      const hd = cls['hd'] as Record<string, number> | undefined;
      classRows.push({
        campaignId, contentType: 'class',
        source: String(cls['source'] ?? 'XPHB'),
        name,
        isSrd: !!(cls['srd52'] || cls['basicRules2024'] || cls['srd'] || cls['basicRules']),
        data: {
          name, source: cls['source'],
          hitDie: hd?.['faces'] ?? 8,
          spellcastingAbility: cls['spellcastingAbility'],
          casterProgression: cls['casterProgression'],
          startingProficiencies: cls['startingProficiencies'],
          multiclassing: cls['multiclassing'],
          isSrd: !!(cls['srd52'] || cls['basicRules2024'] || cls['srd'] || cls['basicRules']),
        } as Record<string, unknown>,
      });
      classCount++;
    }

    for (const sub of data.subclass ?? []) {
      const name = String(sub['name'] ?? '');
      if (!name) continue;
      subclassRows.push({
        campaignId, contentType: 'subclass',
        source: String(sub['source'] ?? 'XPHB'),
        name: `${name} (${sub['className']})`,
        isSrd: !!(sub['srd52'] || sub['basicRules2024'] || sub['srd'] || sub['basicRules']),
        data: {
          name, source: sub['source'],
          className: sub['className'],
          classSource: sub['classSource'],
          shortName: sub['shortName'],
          isSrd: !!(sub['srd52'] || sub['basicRules2024'] || sub['srd'] || sub['basicRules']),
        } as Record<string, unknown>,
      });
      subclassCount++;
    }
  }

  await batchUpsert(classRows);
  await batchUpsert(subclassRows);
  console.log(`  ✓ Classes: ${classCount}, Subclasses: ${subclassCount} imported`);
  return classCount + subclassCount;
}

async function recordSources(campaignId: string, counts: Record<string, number>) {
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  await db.insert(schema.campaignContentSources)
    .values({
      campaignId,
      source: 'ALL_5ETOOLS',
      sourceName: 'All 5etools Sources (Full Import)',
      sourceGroup: 'core',
      contentCounts: counts,
    })
    .onConflictDoUpdate({
      target: [schema.campaignContentSources.campaignId, schema.campaignContentSources.source],
      set: { contentCounts: counts, importedAt: new Date() },
    });
  console.log(`\n  ✓ Recorded source manifest (${total} total records)`);
}

// ── Main ──────────────────────────────────────────────────────────────────────

async function main() {
  console.log('\n🔮 Full 5etools import for test campaign\n');
  console.log(`  Data dir: ${FIVETOOLS_DATA_DIR}`);

  // Find the test campaign
  const campaign = await db.query.campaigns.findFirst({
    where: eq(schema.campaigns.name, 'Legends of the Forgotten Realms'),
    columns: { id: true, name: true },
  });

  if (!campaign) {
    console.error('❌ Test campaign not found. Run db:seed-test first.');
    process.exit(1);
  }

  console.log(`  Campaign: ${campaign.name} (${campaign.id})\n`);

  const dataDir = FIVETOOLS_DATA_DIR!;
  const counts: Record<string, number> = {};

  counts.spell =           await importAllSpells(campaign.id, dataDir);
  counts.monster =         await importAllMonsters(campaign.id, dataDir);
  counts.item =            await importAllItems(campaign.id, dataDir);
  counts.race =            await importAllRaces(campaign.id, dataDir);
  counts.background =      await importAllBackgrounds(campaign.id, dataDir);
  counts.feat =            await importAllFeats(campaign.id, dataDir);
  counts.condition =       await importAllConditions(campaign.id, dataDir);
  counts.optional_feature= await importAllOptionalFeatures(campaign.id, dataDir);
  counts.deity =           await importAllDeities(campaign.id, dataDir);
  counts.class =           await importAllClasses(campaign.id, dataDir);

  await recordSources(campaign.id, counts);

  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  console.log('\n✅ Import complete!');
  console.log(`   Total records: ${total.toLocaleString()}`);
  console.log('   Breakdown:');
  for (const [k, v] of Object.entries(counts)) {
    console.log(`     ${k.padEnd(20)} ${v.toLocaleString()}`);
  }
}

main()
  .catch(err => { console.error('\n❌ Import failed:', err); process.exit(1); })
  .finally(() => sqlConn.end());
