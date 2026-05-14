// ---------------------------------------------------------------------------
// Content Library Service — 5etools campaign content import engine
// ---------------------------------------------------------------------------

import { eq, and, ilike, sql, inArray } from 'drizzle-orm';
import { readFileSync, existsSync, readdirSync } from 'fs';
import { join } from 'path';

import {
  getDb,
  campaignContent,
  campaignContentSources,
  campaigns,
  campaignPlayers,
} from '../../db/index.js';
import { ForbiddenError, NotFoundError, BadRequestError } from '../../utils/errors.js';
import { env } from '../../config/index.js';
import type {
  ContentType,
  CampaignContent,
  CampaignContentResolved,
  CampaignContentSource,
  AvailableSource,
  ContentBrowseQuery,
  ContentListResponse,
  ContentImportProgress,
} from '@nomenomen/shared';

// ── Permission helpers ─────────────────────────────────────────────────────

async function assertCampaignMember(
  userId: string,
  campaignId: string,
): Promise<{ dmUserId: string }> {
  const db = getDb();
  const campaign = await db.query.campaigns.findFirst({
    where: eq(campaigns.id, campaignId),
    columns: { dmUserId: true },
  });
  if (!campaign) throw new NotFoundError('Campaign not found');

  if (campaign.dmUserId === userId) return { dmUserId: campaign.dmUserId };

  const player = await db.query.campaignPlayers.findFirst({
    where: and(eq(campaignPlayers.campaignId, campaignId), eq(campaignPlayers.userId, userId)),
  });
  if (!player) throw new ForbiddenError('You are not a member of this campaign');

  return { dmUserId: campaign.dmUserId };
}

async function assertIsDm(userId: string, campaignId: string): Promise<void> {
  const { dmUserId } = await assertCampaignMember(userId, campaignId);
  if (dmUserId !== userId) {
    throw new ForbiddenError('Only the Dungeon Master can manage the content library');
  }
}

// ── DTO mappers ─────────────────────────────────────────────────────────────

function toContentDto(row: typeof campaignContent.$inferSelect): CampaignContent {
  return {
    id: row.id,
    campaignId: row.campaignId,
    contentType: row.contentType as ContentType,
    source: row.source,
    name: row.name,
    data: (row.data ?? {}) as Record<string, unknown>,
    overrideData: (row.overrideData ?? null) as Record<string, unknown> | null,
    edition: row.edition,
    isSrd: row.isSrd ?? false,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function resolveContent(content: CampaignContent): CampaignContentResolved {
  const { data, overrideData, ...rest } = content;
  return {
    ...rest,
    resolvedData:
      overrideData && Object.keys(overrideData).length > 0
        ? { ...data, ...overrideData }
        : data,
    hasOverride: !!overrideData && Object.keys(overrideData).length > 0,
  };
}

// ── File system helpers ─────────────────────────────────────────────────────

function getDataDir(): string | null {
  const config = env();
  return config.FIVETOOLS_DATA_DIR ?? null;
}

function readJsonFile<T>(filePath: string): T | null {
  try {
    if (!existsSync(filePath)) return null;
    return JSON.parse(readFileSync(filePath, 'utf-8')) as T;
  } catch {
    return null;
  }
}

// ── Inline text normalisation helpers ──────────────────────────────────────

function stripTags(text: string): string {
  return text.replace(/\{@(\w+)\s*([^}]*)\}/g, (_match, tag, rest) => {
    const parts = (rest as string).trim().split('|');
    const main = parts[0]?.trim() ?? '';
    switch (tag) {
      case 'dc': return `DC ${main}`;
      case 'hit': return main.startsWith('+') || main.startsWith('-') ? main : `+${main}`;
      case 'h': return '';
      case 'damage': return main;
      case 'dice': return main;
      case 'chance': return `${main}%`;
      case 'recharge': return main ? `(Recharge ${main}\u20136)` : '(Recharge 6)';
      case 'atk': {
        if (main.includes('mw') && main.includes('rw')) return 'Melee or Ranged Weapon Attack:';
        if (main.includes('ms') && main.includes('rs')) return 'Melee or Ranged Spell Attack:';
        if (main.includes('ms')) return 'Melee Spell Attack:';
        if (main.includes('rs')) return 'Ranged Spell Attack:';
        if (main.includes('mw')) return 'Melee Weapon Attack:';
        if (main.includes('rw')) return 'Ranged Weapon Attack:';
        return 'Attack:';
      }
      case 'creature': case 'spell': case 'item': case 'condition':
      case 'skill': case 'action': case 'sense': case 'status':
      case 'quickref': case 'note': case 'b': case 'i':
      case 'bold': case 'italic': case 'race': case 'class':
      case 'feat': case 'background': case 'optfeature':
      case 'table': case 'area': case 'hazard': case 'reward':
      case 'vehicle': case 'object': case 'trap': case 'deity':
      case 'language': case 'variantrule': case 'disease':
      case 'filter':
        return main;
      case 'scaledice': case 'scaledamage':
        return parts[2] ?? main;
      case 'adventure': case 'book':
        return parts[1] ?? main;
      default: return main || parts[1] || '';
    }
  });
}

function entriesToText(entries: unknown[]): string {
  return entries
    .map((entry) => {
      if (typeof entry === 'string') return stripTags(entry);
      if (typeof entry !== 'object' || !entry) return '';
      const e = entry as Record<string, unknown>;
      if (e.type === 'entries' || e.type === 'entry') {
        const parts: string[] = [];
        if (e.name) parts.push(`${String(e.name)}: `);
        parts.push(entriesToText((e.entries as unknown[] | undefined) ?? []));
        return parts.join('');
      }
      if (e.type === 'list') return entriesToText((e.items as unknown[] | undefined) ?? []);
      if (e.type === 'item') {
        const name = e.name ? `${String(e.name)}: ` : '';
        return name + entriesToText((e.entries as unknown[] | undefined) ?? []);
      }
      if (e.type === 'table') {
        const rows = (e.rows as unknown[][] | undefined) ?? [];
        return rows
          .map((row) => row.map((cell) => stripTags(String(cell ?? ''))).join(' | '))
          .join('\n');
      }
      if (e.entries) return entriesToText(e.entries as unknown[]);
      return '';
    })
    .filter(Boolean)
    .join('\n');
}

function normalizeSpeed(speed: unknown): Record<string, number | string> {
  if (!speed || typeof speed !== 'object') return { walk: 30 };
  const result: Record<string, number | string> = {};
  for (const [key, val] of Object.entries(speed as Record<string, unknown>)) {
    if (key === 'hover') continue;
    if (typeof val === 'number') result[key] = val;
    else if (typeof val === 'object' && val !== null)
      result[key] = (val as Record<string, unknown>).number as number ?? 0;
  }
  return result;
}

function formatCastingTime(time: unknown[]): string {
  if (!time?.length) return '1 action';
  const t = time[0] as Record<string, unknown>;
  return `${String(t.number ?? 1)} ${String(t.unit ?? 'action')}`;
}

function formatRange(range: unknown): string {
  if (!range || typeof range !== 'object') return 'Self';
  const r = range as Record<string, unknown>;
  if (r.type === 'special') return 'Special';
  if (r.type === 'point') {
    const dist = r.distance as Record<string, unknown> | undefined;
    if (!dist) return 'Self';
    if (dist.type === 'self') return 'Self';
    if (dist.type === 'touch') return 'Touch';
    if (dist.type === 'sight') return 'Sight';
    if (dist.type === 'unlimited') return 'Unlimited';
    return `${String(dist.amount ?? '')} ${String(dist.type ?? '')}`;
  }
  if (
    r.type === 'radius' ||
    r.type === 'cone' ||
    r.type === 'line' ||
    r.type === 'hemisphere' ||
    r.type === 'cube' ||
    r.type === 'sphere'
  ) {
    const dist = r.distance as Record<string, unknown> | undefined;
    return dist
      ? `Self (${String(dist.amount)}-${String(dist.type)} ${String(r.type)})`
      : 'Self';
  }
  return 'Self';
}

function formatComponents(components: unknown): string {
  if (!components || typeof components !== 'object') return '';
  const c = components as Record<string, unknown>;
  const parts: string[] = [];
  if (c.v) parts.push('V');
  if (c.s) parts.push('S');
  if (c.m) {
    const mat =
      typeof c.m === 'string'
        ? c.m
        : ((c.m as Record<string, unknown>)?.text as string | undefined) ?? '';
    parts.push(`M (${mat})`);
  }
  return parts.join(', ');
}

function formatDuration(duration: unknown[]): string {
  if (!duration?.length) return 'Instantaneous';
  const d = duration[0] as Record<string, unknown>;
  if (d.type === 'instant') return 'Instantaneous';
  if (d.type === 'permanent') return 'Until dispelled';
  if (d.type === 'special') return 'Special';
  if (d.type === 'timed') {
    const t = d.duration as Record<string, unknown> | undefined;
    const prefix = d.concentration ? 'Concentration, up to ' : '';
    return `${prefix}${String(t?.amount ?? '')} ${String(t?.type ?? '')}`;
  }
  return 'Instantaneous';
}

function buildClassMap(
  sourcesData: Record<string, unknown> | null,
  _source: string,
): Map<string, string[]> {
  const map = new Map<string, string[]>();
  if (!sourcesData?.spell) return map;

  for (const [spellName, spellEntry] of Object.entries(
    sourcesData.spell as Record<string, unknown>,
  )) {
    const classes: string[] = [];
    if (spellEntry && typeof spellEntry === 'object') {
      for (const [className] of Object.entries(spellEntry as Record<string, unknown>)) {
        if (className === '_meta') continue;
        classes.push(className);
      }
    }
    if (classes.length > 0) {
      // Use spell name as key (source-independent, used for lookup)
      map.set(spellName.toLowerCase(), classes);
    }
  }
  return map;
}

// ── Content normalisers ─────────────────────────────────────────────────────

function normalizeSpell(
  spell: Record<string, unknown>,
  classMap: Map<string, string[]>,
): Record<string, unknown> {
  return {
    name: spell.name,
    source: spell.source ?? 'Unknown',
    level: spell.level ?? 0,
    school: spell.school ?? 'A',
    castingTime: formatCastingTime((spell.time as unknown[]) ?? []),
    range: formatRange(spell.range),
    components: formatComponents(spell.components),
    duration: formatDuration((spell.duration as unknown[]) ?? []),
    concentration:
      (spell.duration as Array<Record<string, unknown>> | undefined)?.some(
        (d) => d.concentration,
      ) ?? false,
    ritual: spell.ritual ?? false,
    description: entriesToText((spell.entries as unknown[]) ?? []),
    higherLevel: spell.entriesHigherLevel
      ? entriesToText(
          ((spell.entriesHigherLevel as Array<Record<string, unknown>>)[0]?.entries as unknown[]) ??
            [],
        )
      : undefined,
    classes: classMap.get(String(spell.name ?? '').toLowerCase()) ?? [],
    damageTypes: spell.damageInflict ?? [],
    savingThrows: spell.savingThrow ?? [],
    conditions: spell.conditionInflict ?? [],
    isSrd: !!(spell.srd || spell.srd52 || spell.basicRules || spell.basicRules2024),
  };
}

function normalizeMonster(
  monster: Record<string, unknown>,
  fluffMap?: Map<string, { entries?: unknown[]; images?: Record<string, unknown>[] }>,
): Record<string, unknown> {
  const acRaw = monster.ac;
  let ac: number;
  if (Array.isArray(acRaw)) {
    ac = typeof acRaw[0] === 'number'
      ? acRaw[0]
      : (acRaw[0] as Record<string, unknown>)?.ac as number ?? 10;
  } else {
    ac = (acRaw as number) ?? 10;
  }

  const name = String(monster.name ?? '');
  const source = String(monster.source ?? 'Unknown');

  // Token URL — 5etools stores tokens at bestiary/tokens/<source>/<name>.webp
  const hasToken = !!monster.hasToken;
  const tokenUrl = hasToken
    ? `/api/v1/images/5etools/bestiary/tokens/${encodeURIComponent(source)}/${encodeURIComponent(name)}.webp`
    : null;

  // Fluff data (lore text + artwork) from companion fluff files
  let fluffText: string | null = null;
  let fluffImageUrl: string | null = null;
  let fluffImageCredit: string | null = null;
  if (fluffMap) {
    const fluffKey = `${name.toLowerCase()}||${source}`;
    const fluff = fluffMap.get(fluffKey);
    if (fluff) {
      if (fluff.entries) fluffText = entriesToText(fluff.entries as unknown[]);
      const imageEntry = fluff.images?.[0];
      if (imageEntry) {
        const imagePath = (imageEntry.href as Record<string, unknown>)?.path as string | undefined;
        if (imagePath) fluffImageUrl = `/api/v1/images/5etools/${imagePath}`;
        fluffImageCredit = (imageEntry.credit as string) ?? null;
      }
    }
  }

  return {
    name,
    source,
    size: Array.isArray(monster.size)
      ? monster.size[0] ?? 'M'
      : (monster.size ?? 'M'),
    type:
      typeof monster.type === 'string'
        ? monster.type
        : (monster.type as Record<string, unknown>)?.type ?? 'unknown',
    ac,
    hp: (monster.hp as Record<string, unknown>)?.average ?? 0,
    hpFormula: (monster.hp as Record<string, unknown>)?.formula,
    speed: normalizeSpeed(monster.speed),
    abilities: {
      str: monster.str ?? 10,
      dex: monster.dex ?? 10,
      con: monster.con ?? 10,
      int: monster.int ?? 10,
      wis: monster.wis ?? 10,
      cha: monster.cha ?? 10,
    },
    cr:
      typeof monster.cr === 'object' && monster.cr !== null
        ? String((monster.cr as Record<string, unknown>).cr ?? '0')
        : String(monster.cr ?? '0'),
    savingThrows: monster.save ?? {},
    skills: monster.skill ?? {},
    damageResistances: monster.resist ?? [],
    damageImmunities: monster.immune ?? [],
    conditionImmunities: monster.conditionImmune ?? [],
    senses: Array.isArray(monster.senses) ? (monster.senses as string[]).join(', ') : null,
    languages: Array.isArray(monster.languages) ? (monster.languages as string[]).join(', ') : (monster.languages ?? null),
    traits: ((monster.trait as Array<Record<string, unknown>>) ?? []).map((t) => ({
      name: t.name,
      text: entriesToText((t.entries as unknown[]) ?? []),
    })),
    actions: ((monster.action as Array<Record<string, unknown>>) ?? []).map((a) => ({
      name: a.name,
      text: entriesToText((a.entries as unknown[]) ?? []),
    })),
    bonusActions: ((monster.bonus as Array<Record<string, unknown>>) ?? []).map((b) => ({
      name: b.name,
      text: entriesToText((b.entries as unknown[]) ?? []),
    })),
    reactions: ((monster.reaction as Array<Record<string, unknown>>) ?? []).map((r) => ({
      name: r.name,
      text: entriesToText((r.entries as unknown[]) ?? []),
    })),
    legendaryActions: ((monster.legendary as Array<Record<string, unknown>>) ?? []).map((l) => ({
      name: l.name,
      text: entriesToText((l.entries as unknown[]) ?? []),
    })),
    isSrd: !!(monster.srd || monster.srd52 || monster.basicRules || monster.basicRules2024),
    hasToken,
    tokenUrl,
    fluffText,
    fluffImageUrl,
    fluffImageCredit,
  };
}

function normalizeItem(
  item: Record<string, unknown>,
  fluffMap?: Map<string, { entries?: unknown[]; images?: Record<string, unknown>[] }>,
): Record<string, unknown> {
  const name = String(item.name ?? '');
  const source = String(item.source ?? 'Unknown');

  // Fluff data (artwork) from companion fluff file
  let fluffImageUrl: string | null = null;
  let fluffImageCredit: string | null = null;
  if (fluffMap) {
    const fluffKey = `${name.toLowerCase()}||${source}`;
    const fluff = fluffMap.get(fluffKey);
    if (fluff) {
      const imageEntry = fluff.images?.[0];
      if (imageEntry) {
        const imagePath = (imageEntry.href as Record<string, unknown>)?.path as string | undefined;
        if (imagePath) fluffImageUrl = `/api/v1/images/5etools/${imagePath}`;
        fluffImageCredit = (imageEntry.credit as string) ?? null;
      }
    }
  }

  return {
    name,
    source,
    type: item.type ?? 'G',
    rarity: item.rarity ?? 'none',
    weight: item.weight,
    value: item.value,
    description: entriesToText((item.entries as unknown[]) ?? []),
    requiresAttunement: !!(item.reqAttune),
    damage: item.dmg1,
    damageType: item.dmgType,
    ac: item.ac,
    properties: item.property ?? [],
    baseItem: item.baseItem,
    tier: item.tier,
    isWeapon: !!(item.weapon || item.dmg1),
    isArmor: !!(item.armor || item.ac),
    isSrd: !!(item.srd || item.srd52 || item.basicRules || item.basicRules2024),
    fluffImageUrl,
    fluffImageCredit,
  };
}

function normalizeRace(race: Record<string, unknown>): Record<string, unknown> {
  const abilityBonuses: Record<string, number> = {};
  for (const abilitySet of (race.ability as Array<Record<string, unknown>>) ?? []) {
    for (const [key, val] of Object.entries(abilitySet)) {
      if (typeof val === 'number') abilityBonuses[key] = val;
    }
  }
  return {
    name: race.name,
    source: race.source ?? 'Unknown',
    size: Array.isArray(race.size) ? race.size[0] ?? 'M' : (race.size ?? 'M'),
    speed:
      typeof race.speed === 'number'
        ? race.speed
        : (race.speed as Record<string, unknown>)?.walk ?? 30,
    abilityBonuses,
    darkvision: race.darkvision,
    traits: (
      (race.entries as Array<Record<string, unknown>>) ?? []
    )
      .filter((e) => typeof e === 'object' && e.type === 'entries')
      .map((e) => ({
        name: e.name ?? '',
        text: entriesToText((e.entries as unknown[]) ?? []),
      })),
    isSrd: !!(race.srd || race.srd52 || race.basicRules || race.basicRules2024),
  };
}

function normalizeBackground(bg: Record<string, unknown>): Record<string, unknown> {
  return {
    name: bg.name,
    source: bg.source ?? 'Unknown',
    skillProficiencies: bg.skillProficiencies ?? [],
    languageProficiencies: bg.languageProficiencies ?? [],
    toolProficiencies: bg.toolProficiencies ?? [],
    startingEquipment: bg.startingEquipment ?? [],
    description: entriesToText((bg.entries as unknown[]) ?? []),
    isSrd: !!(bg.srd || bg.srd52 || bg.basicRules || bg.basicRules2024),
  };
}

function normalizeFeat(feat: Record<string, unknown>): Record<string, unknown> {
  return {
    name: feat.name,
    source: feat.source ?? 'Unknown',
    prerequisite: feat.prerequisite,
    description: entriesToText((feat.entries as unknown[]) ?? []),
    abilityBonuses: feat.ability ?? [],
    isSrd: !!(feat.srd || feat.srd52 || feat.basicRules || feat.basicRules2024),
  };
}

function normalizeCondition(cond: Record<string, unknown>): Record<string, unknown> {
  return {
    name: cond.name,
    source: cond.source ?? 'Unknown',
    description: entriesToText((cond.entries as unknown[]) ?? []),
    isSrd: !!(cond.srd || cond.srd52 || cond.basicRules || cond.basicRules2024),
  };
}

function normalizeOptionalFeature(feat: Record<string, unknown>): Record<string, unknown> {
  return {
    name: feat.name,
    source: feat.source ?? 'Unknown',
    featureType: feat.featureType ?? [],
    prerequisite: feat.prerequisite,
    description: entriesToText((feat.entries as unknown[]) ?? []),
    isSrd: !!(feat.srd || feat.srd52 || feat.basicRules || feat.basicRules2024),
  };
}

function normalizeClass(cls: Record<string, unknown>): Record<string, unknown> {
  return {
    name: cls.name,
    source: cls.source ?? 'Unknown',
    hitDie: cls.hd,
    proficiency: cls.proficiency ?? [],
    spellcastingAbility: cls.spellcastingAbility,
    casterProgression: cls.casterProgression,
    preparedSpells: cls.preparedSpells,
    startingProficiencies: cls.startingProficiencies ?? {},
    startingEquipment: cls.startingEquipment ?? {},
    multiclassing: cls.multiclassing ?? {},
    classFeatures: (cls.classFeatures as unknown[]) ?? [],
    isSrd: !!(cls.srd || cls.srd52 || cls.basicRules || cls.basicRules2024),
  };
}

// ── Source discovery ────────────────────────────────────────────────────────

function getCoreSourceGroup(source: string): 'core' | 'supplement' | 'adventure' | 'other' {
  const coreBooks = ['PHB', 'DMG', 'MM', 'XPHB', 'XDMG', 'XMM', 'SRD', 'SRD52'];
  if (coreBooks.includes(source)) return 'core';
  return 'supplement';
}

function countAvailableContent(dataDir: string, source: string): Record<string, number> {
  const counts: Record<string, number> = {};

  // Spells
  const spellFile = join(dataDir, 'spells', `spells-${source.toLowerCase()}.json`);
  const spellData = readJsonFile<{ spell?: unknown[] }>(spellFile);
  if (spellData?.spell?.length) counts.spell = spellData.spell.length;

  // Bestiary
  const bestiaryFile = join(dataDir, 'bestiary', `bestiary-${source.toLowerCase()}.json`);
  const bestiary = readJsonFile<{ monster?: unknown[] }>(bestiaryFile);
  if (bestiary?.monster?.length) counts.monster = bestiary.monster.length;

  // Items (filtered by source)
  const itemsFile = join(dataDir, 'items.json');
  const items = readJsonFile<{ item?: Array<{ source?: string }> }>(itemsFile);
  if (items?.item) {
    const count = items.item.filter((i) => i.source === source).length;
    if (count > 0) counts.item = count;
  }

  // Base items
  const baseItemsFile = join(dataDir, 'items-base.json');
  const baseItems = readJsonFile<{ baseitem?: Array<{ source?: string }> }>(baseItemsFile);
  if (baseItems?.baseitem) {
    const count = baseItems.baseitem.filter((i) => i.source === source).length;
    if (count > 0) counts.base_item = count;
  }

  // Races
  const racesFile = join(dataDir, 'races.json');
  const races = readJsonFile<{ race?: Array<{ source?: string }> }>(racesFile);
  if (races?.race) {
    const count = races.race.filter((r) => r.source === source).length;
    if (count > 0) counts.race = count;
  }

  // Backgrounds
  const bgFile = join(dataDir, 'backgrounds.json');
  const bgs = readJsonFile<{ background?: Array<{ source?: string }> }>(bgFile);
  if (bgs?.background) {
    const count = bgs.background.filter((b) => b.source === source).length;
    if (count > 0) counts.background = count;
  }

  // Feats
  const featsFile = join(dataDir, 'feats.json');
  const feats = readJsonFile<{ feat?: Array<{ source?: string }> }>(featsFile);
  if (feats?.feat) {
    const count = feats.feat.filter((f) => f.source === source).length;
    if (count > 0) counts.feat = count;
  }

  return counts;
}

export async function getAvailableSources(): Promise<AvailableSource[]> {
  const dataDir = getDataDir();
  if (!dataDir) return [];

  const adventures = readJsonFile<{ adventure: Array<{ id: string; name: string }> }>(
    join(dataDir, 'adventures.json'),
  );
  const books = readJsonFile<{ book: Array<{ id: string; name: string }> }>(
    join(dataDir, 'books.json'),
  );

  const sources: AvailableSource[] = [];

  for (const book of books?.book ?? []) {
    const counts = countAvailableContent(dataDir, book.id);
    sources.push({
      source: book.id,
      sourceName: book.name,
      sourceGroup: getCoreSourceGroup(book.id),
      availableCounts: counts,
    });
  }

  for (const adv of adventures?.adventure ?? []) {
    const counts = countAvailableContent(dataDir, adv.id);
    sources.push({
      source: adv.id,
      sourceName: adv.name,
      sourceGroup: 'adventure',
      availableCounts: counts,
    });
  }

  return sources.filter((s) => Object.values(s.availableCounts).some((c) => c > 0));
}

// ── Import helpers ──────────────────────────────────────────────────────────

const BATCH = 100;

async function importSpells(
  campaignId: string,
  dataDir: string,
  source: string,
  onProgress?: (p: ContentImportProgress) => void,
): Promise<number> {
  const db = getDb();

  const sourcesData = readJsonFile<Record<string, unknown>>(
    join(dataDir, 'spells', 'sources.json'),
  );
  const classMap = buildClassMap(sourcesData, source);

  const spellFile = join(dataDir, 'spells', `spells-${source.toLowerCase()}.json`);
  const data = readJsonFile<{ spell?: Array<Record<string, unknown>> }>(spellFile);
  if (!data?.spell?.length) return 0;

  const spells = data.spell.filter((s) => s.source === source);
  const total = spells.length;
  let processed = 0;

  for (let i = 0; i < spells.length; i += BATCH) {
    const batch = spells.slice(i, i + BATCH);
    const rows = batch.map((spell) => ({
      campaignId,
      contentType: 'spell' as ContentType,
      source,
      name: String(spell.name ?? ''),
      data: normalizeSpell(spell, classMap) as Record<string, unknown>,
      isSrd: !!(spell.srd || spell.srd52 || spell.basicRules || spell.basicRules2024),
    }));

    await db
      .insert(campaignContent)
      .values(rows)
      .onConflictDoUpdate({
        target: [
          campaignContent.campaignId,
          campaignContent.contentType,
          campaignContent.name,
          campaignContent.source,
        ],
        set: { data: sql`excluded.data`, updatedAt: new Date() },
      });

    processed += batch.length;
    onProgress?.({ campaignId, source, contentType: 'spell', processed, total });
  }

  return total;
}

async function importMonsters(
  campaignId: string,
  dataDir: string,
  source: string,
  onProgress?: (p: ContentImportProgress) => void,
): Promise<number> {
  const db = getDb();

  const bestiaryFile = join(dataDir, 'bestiary', `bestiary-${source.toLowerCase()}.json`);
  const data = readJsonFile<{ monster?: Array<Record<string, unknown>> }>(bestiaryFile);
  if (!data?.monster?.length) return 0;

  // Load fluff data for this source (lore text + artwork)
  const fluffMap = new Map<string, { entries?: unknown[]; images?: Record<string, unknown>[] }>();
  const fluffFile = join(dataDir, 'bestiary', `fluff-bestiary-${source.toLowerCase()}.json`);
  const fluffData = readJsonFile<{ monsterFluff?: Array<Record<string, unknown>> }>(fluffFile);
  if (fluffData?.monsterFluff) {
    for (const fluff of fluffData.monsterFluff) {
      const key = `${String(fluff.name ?? '').toLowerCase()}||${String(fluff.source ?? '')}`;
      fluffMap.set(key, {
        entries: fluff.entries as unknown[] | undefined,
        images: fluff.images as Record<string, unknown>[] | undefined,
      });
    }
  }

  const monsters = data.monster.filter((m) => m.source === source);
  const total = monsters.length;
  let processed = 0;

  for (let i = 0; i < monsters.length; i += BATCH) {
    const batch = monsters.slice(i, i + BATCH);
    const rows = batch.map((monster) => ({
      campaignId,
      contentType: 'monster' as ContentType,
      source,
      name: String(monster.name ?? ''),
      data: normalizeMonster(monster, fluffMap) as Record<string, unknown>,
      isSrd: !!(monster.srd || monster.srd52 || monster.basicRules || monster.basicRules2024),
    }));

    await db
      .insert(campaignContent)
      .values(rows)
      .onConflictDoUpdate({
        target: [
          campaignContent.campaignId,
          campaignContent.contentType,
          campaignContent.name,
          campaignContent.source,
        ],
        set: { data: sql`excluded.data`, updatedAt: new Date() },
      });

    processed += batch.length;
    onProgress?.({ campaignId, source, contentType: 'monster', processed, total });
  }

  return total;
}

async function importItems(
  campaignId: string,
  dataDir: string,
  source: string,
  onProgress?: (p: ContentImportProgress) => void,
): Promise<number> {
  const db = getDb();

  const itemsFile = join(dataDir, 'items.json');
  const data = readJsonFile<{ item?: Array<Record<string, unknown>> }>(itemsFile);
  if (!data?.item?.length) return 0;

  // Load fluff data for items (artwork)
  const fluffMap = new Map<string, { entries?: unknown[]; images?: Record<string, unknown>[] }>();
  const fluffFile = join(dataDir, 'fluff-items.json');
  const fluffData = readJsonFile<{ itemFluff?: Array<Record<string, unknown>> }>(fluffFile);
  if (fluffData?.itemFluff) {
    for (const fluff of fluffData.itemFluff) {
      const key = `${String(fluff.name ?? '').toLowerCase()}||${String(fluff.source ?? '')}`;
      fluffMap.set(key, {
        entries: fluff.entries as unknown[] | undefined,
        images: fluff.images as Record<string, unknown>[] | undefined,
      });
    }
  }

  const items = data.item.filter((i) => i.source === source);
  const total = items.length;
  let processed = 0;

  for (let i = 0; i < items.length; i += BATCH) {
    const batch = items.slice(i, i + BATCH);
    const rows = batch.map((item) => ({
      campaignId,
      contentType: 'item' as ContentType,
      source,
      name: String(item.name ?? ''),
      data: normalizeItem(item, fluffMap) as Record<string, unknown>,
      isSrd: !!(item.srd || item.srd52 || item.basicRules || item.basicRules2024),
    }));

    await db
      .insert(campaignContent)
      .values(rows)
      .onConflictDoUpdate({
        target: [
          campaignContent.campaignId,
          campaignContent.contentType,
          campaignContent.name,
          campaignContent.source,
        ],
        set: { data: sql`excluded.data`, updatedAt: new Date() },
      });

    processed += batch.length;
    onProgress?.({ campaignId, source, contentType: 'item', processed, total });
  }

  return total;
}

async function importBaseItems(
  campaignId: string,
  dataDir: string,
  source: string,
  onProgress?: (p: ContentImportProgress) => void,
): Promise<number> {
  const db = getDb();

  const baseItemsFile = join(dataDir, 'items-base.json');
  const data = readJsonFile<{ baseitem?: Array<Record<string, unknown>> }>(baseItemsFile);
  if (!data?.baseitem?.length) return 0;

  // Load fluff data for items (artwork) — reuse same fluff file
  const fluffMap = new Map<string, { entries?: unknown[]; images?: Record<string, unknown>[] }>();
  const fluffFile = join(dataDir, 'fluff-items.json');
  const fluffData = readJsonFile<{ itemFluff?: Array<Record<string, unknown>> }>(fluffFile);
  if (fluffData?.itemFluff) {
    for (const fluff of fluffData.itemFluff) {
      const key = `${String(fluff.name ?? '').toLowerCase()}||${String(fluff.source ?? '')}`;
      fluffMap.set(key, {
        entries: fluff.entries as unknown[] | undefined,
        images: fluff.images as Record<string, unknown>[] | undefined,
      });
    }
  }

  const items = data.baseitem.filter((i) => i.source === source);
  const total = items.length;
  let processed = 0;

  for (let i = 0; i < items.length; i += BATCH) {
    const batch = items.slice(i, i + BATCH);
    const rows = batch.map((item) => ({
      campaignId,
      contentType: 'base_item' as ContentType,
      source,
      name: String(item.name ?? ''),
      data: normalizeItem(item, fluffMap) as Record<string, unknown>,
      isSrd: !!(item.srd || item.srd52 || item.basicRules || item.basicRules2024),
    }));

    await db
      .insert(campaignContent)
      .values(rows)
      .onConflictDoUpdate({
        target: [
          campaignContent.campaignId,
          campaignContent.contentType,
          campaignContent.name,
          campaignContent.source,
        ],
        set: { data: sql`excluded.data`, updatedAt: new Date() },
      });

    processed += batch.length;
    onProgress?.({ campaignId, source, contentType: 'base_item', processed, total });
  }

  return total;
}

async function importRaces(
  campaignId: string,
  dataDir: string,
  source: string,
  onProgress?: (p: ContentImportProgress) => void,
): Promise<number> {
  const db = getDb();

  const racesFile = join(dataDir, 'races.json');
  const data = readJsonFile<{ race?: Array<Record<string, unknown>> }>(racesFile);
  if (!data?.race?.length) return 0;

  const races = data.race.filter((r) => r.source === source);
  const total = races.length;
  let processed = 0;

  for (let i = 0; i < races.length; i += BATCH) {
    const batch = races.slice(i, i + BATCH);
    const rows = batch.map((race) => ({
      campaignId,
      contentType: 'race' as ContentType,
      source,
      name: String(race.name ?? ''),
      data: normalizeRace(race) as Record<string, unknown>,
      isSrd: !!(race.srd || race.srd52 || race.basicRules || race.basicRules2024),
    }));

    await db
      .insert(campaignContent)
      .values(rows)
      .onConflictDoUpdate({
        target: [
          campaignContent.campaignId,
          campaignContent.contentType,
          campaignContent.name,
          campaignContent.source,
        ],
        set: { data: sql`excluded.data`, updatedAt: new Date() },
      });

    processed += batch.length;
    onProgress?.({ campaignId, source, contentType: 'race', processed, total });
  }

  return total;
}

async function importBackgrounds(
  campaignId: string,
  dataDir: string,
  source: string,
  onProgress?: (p: ContentImportProgress) => void,
): Promise<number> {
  const db = getDb();

  const bgFile = join(dataDir, 'backgrounds.json');
  const data = readJsonFile<{ background?: Array<Record<string, unknown>> }>(bgFile);
  if (!data?.background?.length) return 0;

  const bgs = data.background.filter((b) => b.source === source);
  const total = bgs.length;
  let processed = 0;

  for (let i = 0; i < bgs.length; i += BATCH) {
    const batch = bgs.slice(i, i + BATCH);
    const rows = batch.map((bg) => ({
      campaignId,
      contentType: 'background' as ContentType,
      source,
      name: String(bg.name ?? ''),
      data: normalizeBackground(bg) as Record<string, unknown>,
      isSrd: !!(bg.srd || bg.srd52 || bg.basicRules || bg.basicRules2024),
    }));

    await db
      .insert(campaignContent)
      .values(rows)
      .onConflictDoUpdate({
        target: [
          campaignContent.campaignId,
          campaignContent.contentType,
          campaignContent.name,
          campaignContent.source,
        ],
        set: { data: sql`excluded.data`, updatedAt: new Date() },
      });

    processed += batch.length;
    onProgress?.({ campaignId, source, contentType: 'background', processed, total });
  }

  return total;
}

async function importFeats(
  campaignId: string,
  dataDir: string,
  source: string,
  onProgress?: (p: ContentImportProgress) => void,
): Promise<number> {
  const db = getDb();

  const featsFile = join(dataDir, 'feats.json');
  const data = readJsonFile<{ feat?: Array<Record<string, unknown>> }>(featsFile);
  if (!data?.feat?.length) return 0;

  const feats = data.feat.filter((f) => f.source === source);
  const total = feats.length;
  let processed = 0;

  for (let i = 0; i < feats.length; i += BATCH) {
    const batch = feats.slice(i, i + BATCH);
    const rows = batch.map((feat) => ({
      campaignId,
      contentType: 'feat' as ContentType,
      source,
      name: String(feat.name ?? ''),
      data: normalizeFeat(feat) as Record<string, unknown>,
      isSrd: !!(feat.srd || feat.srd52 || feat.basicRules || feat.basicRules2024),
    }));

    await db
      .insert(campaignContent)
      .values(rows)
      .onConflictDoUpdate({
        target: [
          campaignContent.campaignId,
          campaignContent.contentType,
          campaignContent.name,
          campaignContent.source,
        ],
        set: { data: sql`excluded.data`, updatedAt: new Date() },
      });

    processed += batch.length;
    onProgress?.({ campaignId, source, contentType: 'feat', processed, total });
  }

  return total;
}

async function importConditions(
  campaignId: string,
  dataDir: string,
  source: string,
  onProgress?: (p: ContentImportProgress) => void,
): Promise<number> {
  const db = getDb();

  const condFile = join(dataDir, 'conditionsdiseases.json');
  const data = readJsonFile<{
    condition?: Array<Record<string, unknown>>;
    disease?: Array<Record<string, unknown>>;
  }>(condFile);
  if (!data) return 0;

  const conditions = [
    ...(data.condition ?? []),
    ...(data.disease ?? []),
  ].filter((c) => c.source === source);
  const total = conditions.length;
  let processed = 0;

  for (let i = 0; i < conditions.length; i += BATCH) {
    const batch = conditions.slice(i, i + BATCH);
    const rows = batch.map((cond) => ({
      campaignId,
      contentType: 'condition' as ContentType,
      source,
      name: String(cond.name ?? ''),
      data: normalizeCondition(cond) as Record<string, unknown>,
      isSrd: !!(cond.srd || cond.srd52 || cond.basicRules || cond.basicRules2024),
    }));

    await db
      .insert(campaignContent)
      .values(rows)
      .onConflictDoUpdate({
        target: [
          campaignContent.campaignId,
          campaignContent.contentType,
          campaignContent.name,
          campaignContent.source,
        ],
        set: { data: sql`excluded.data`, updatedAt: new Date() },
      });

    processed += batch.length;
    onProgress?.({ campaignId, source, contentType: 'condition', processed, total });
  }

  return total;
}

async function importOptionalFeatures(
  campaignId: string,
  dataDir: string,
  source: string,
  onProgress?: (p: ContentImportProgress) => void,
): Promise<number> {
  const db = getDb();

  const optFile = join(dataDir, 'optionalfeatures.json');
  const data = readJsonFile<{ optionalfeature?: Array<Record<string, unknown>> }>(optFile);
  if (!data?.optionalfeature?.length) return 0;

  const features = data.optionalfeature.filter((f) => f.source === source);
  const total = features.length;
  let processed = 0;

  for (let i = 0; i < features.length; i += BATCH) {
    const batch = features.slice(i, i + BATCH);
    const rows = batch.map((feat) => ({
      campaignId,
      contentType: 'optional_feature' as ContentType,
      source,
      name: String(feat.name ?? ''),
      data: normalizeOptionalFeature(feat) as Record<string, unknown>,
      isSrd: !!(feat.srd || feat.srd52 || feat.basicRules || feat.basicRules2024),
    }));

    await db
      .insert(campaignContent)
      .values(rows)
      .onConflictDoUpdate({
        target: [
          campaignContent.campaignId,
          campaignContent.contentType,
          campaignContent.name,
          campaignContent.source,
        ],
        set: { data: sql`excluded.data`, updatedAt: new Date() },
      });

    processed += batch.length;
    onProgress?.({ campaignId, source, contentType: 'optional_feature', processed, total });
  }

  return total;
}

async function importClasses(
  campaignId: string,
  dataDir: string,
  source: string,
  onProgress?: (p: ContentImportProgress) => void,
): Promise<number> {
  const db = getDb();
  const classDir = join(dataDir, 'class');
  if (!existsSync(classDir)) return 0;

  let allClasses: Array<Record<string, unknown>> = [];

  try {
    const files = readdirSync(classDir).filter(
      (f) => f.startsWith('class-') && f.endsWith('.json'),
    );
    for (const file of files) {
      const data = readJsonFile<{ class?: Array<Record<string, unknown>> }>(
        join(classDir, file),
      );
      if (data?.class?.length) {
        allClasses = allClasses.concat(data.class.filter((c) => c.source === source));
      }
    }
  } catch {
    return 0;
  }

  const total = allClasses.length;
  let processed = 0;

  for (let i = 0; i < allClasses.length; i += BATCH) {
    const batch = allClasses.slice(i, i + BATCH);
    const rows = batch.map((cls) => ({
      campaignId,
      contentType: 'class' as ContentType,
      source,
      name: String(cls.name ?? ''),
      data: normalizeClass(cls) as Record<string, unknown>,
      isSrd: !!(cls.srd || cls.srd52 || cls.basicRules || cls.basicRules2024),
    }));

    await db
      .insert(campaignContent)
      .values(rows)
      .onConflictDoUpdate({
        target: [
          campaignContent.campaignId,
          campaignContent.contentType,
          campaignContent.name,
          campaignContent.source,
        ],
        set: { data: sql`excluded.data`, updatedAt: new Date() },
      });

    processed += batch.length;
    onProgress?.({ campaignId, source, contentType: 'class', processed, total });
  }

  return total;
}

// ── Public API ──────────────────────────────────────────────────────────────

export async function importSourceBooks(
  userId: string,
  campaignId: string,
  sources: string[],
  onProgress?: (progress: ContentImportProgress) => void,
): Promise<Array<{ source: string; counts: Record<string, number> }>> {
  await assertIsDm(userId, campaignId);

  const dataDir = getDataDir();
  if (!dataDir) {
    throw new BadRequestError(
      '5etools data directory not configured. Set FIVETOOLS_DATA_DIR env var.',
    );
  }

  // Resolve source names from books/adventures manifests for record-keeping
  const books = readJsonFile<{ book: Array<{ id: string; name: string }> }>(
    join(dataDir, 'books.json'),
  );
  const adventures = readJsonFile<{ adventure: Array<{ id: string; name: string }> }>(
    join(dataDir, 'adventures.json'),
  );
  const sourceNameMap = new Map<string, string>();
  for (const b of books?.book ?? []) sourceNameMap.set(b.id, b.name);
  for (const a of adventures?.adventure ?? []) sourceNameMap.set(a.id, a.name);

  const results: Array<{ source: string; counts: Record<string, number> }> = [];

  for (const source of sources) {
    const counts: Record<string, number> = {};

    const spellCount = await importSpells(campaignId, dataDir, source, onProgress);
    if (spellCount > 0) counts.spell = spellCount;

    const monsterCount = await importMonsters(campaignId, dataDir, source, onProgress);
    if (monsterCount > 0) counts.monster = monsterCount;

    const itemCount = await importItems(campaignId, dataDir, source, onProgress);
    if (itemCount > 0) counts.item = itemCount;

    const baseItemCount = await importBaseItems(campaignId, dataDir, source, onProgress);
    if (baseItemCount > 0) counts.base_item = baseItemCount;

    const raceCount = await importRaces(campaignId, dataDir, source, onProgress);
    if (raceCount > 0) counts.race = raceCount;

    const bgCount = await importBackgrounds(campaignId, dataDir, source, onProgress);
    if (bgCount > 0) counts.background = bgCount;

    const featCount = await importFeats(campaignId, dataDir, source, onProgress);
    if (featCount > 0) counts.feat = featCount;

    const conditionCount = await importConditions(campaignId, dataDir, source, onProgress);
    if (conditionCount > 0) counts.condition = conditionCount;

    const optFeatCount = await importOptionalFeatures(campaignId, dataDir, source, onProgress);
    if (optFeatCount > 0) counts.optional_feature = optFeatCount;

    const classCount = await importClasses(campaignId, dataDir, source, onProgress);
    if (classCount > 0) counts.class = classCount;

    if (Object.keys(counts).length > 0) {
      const db = getDb();
      await db
        .insert(campaignContentSources)
        .values({
          campaignId,
          source,
          sourceName: sourceNameMap.get(source) ?? source,
          sourceGroup: getCoreSourceGroup(source),
          contentCounts: counts,
        })
        .onConflictDoUpdate({
          target: [campaignContentSources.campaignId, campaignContentSources.source],
          set: {
            contentCounts: counts,
            importedAt: new Date(),
            sourceName: sourceNameMap.get(source) ?? source,
          },
        });
    }

    results.push({ source, counts });
  }

  return results;
}

export async function importFromUpload(
  userId: string,
  campaignId: string,
  fileContent: string,
  source: string,
): Promise<{ counts: Record<string, number> }> {
  await assertIsDm(userId, campaignId);

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(fileContent) as Record<string, unknown>;
  } catch {
    throw new BadRequestError('Invalid JSON file');
  }

  const db = getDb();
  const counts: Record<string, number> = {};

  // Detect and import each content type present in the uploaded file
  const importType = async (
    key: string,
    contentType: ContentType,
    normalizer: (item: Record<string, unknown>) => Record<string, unknown>,
  ) => {
    const rawItems = parsed[key];
    if (!Array.isArray(rawItems) || rawItems.length === 0) return;

    const items = (rawItems as Array<Record<string, unknown>>).filter(
      (item) => !source || !item.source || item.source === source,
    );
    if (items.length === 0) return;

    let processed = 0;
    for (let i = 0; i < items.length; i += BATCH) {
      const batch = items.slice(i, i + BATCH);
      const rows = batch.map((item) => ({
        campaignId,
        contentType,
        source: String(item.source ?? source),
        name: String(item.name ?? ''),
        data: normalizer(item) as Record<string, unknown>,
        isSrd: !!(item.srd || item.srd52 || item.basicRules || item.basicRules2024),
      }));

      await db
        .insert(campaignContent)
        .values(rows)
        .onConflictDoUpdate({
          target: [
            campaignContent.campaignId,
            campaignContent.contentType,
            campaignContent.name,
            campaignContent.source,
          ],
          set: { data: sql`excluded.data`, updatedAt: new Date() },
        });

      processed += batch.length;
    }
    counts[contentType] = processed;
  };

  const emptyClassMap = new Map<string, string[]>();
  await importType('spell', 'spell', (s) => normalizeSpell(s, emptyClassMap));
  await importType('monster', 'monster', normalizeMonster);
  await importType('item', 'item', normalizeItem);
  await importType('baseitem', 'base_item', normalizeItem);
  await importType('race', 'race', normalizeRace);
  await importType('background', 'background', normalizeBackground);
  await importType('feat', 'feat', normalizeFeat);
  await importType('condition', 'condition', normalizeCondition);
  await importType('disease', 'condition', normalizeCondition);
  await importType('optionalfeature', 'optional_feature', normalizeOptionalFeature);
  await importType('class', 'class', normalizeClass);

  if (Object.keys(counts).length > 0) {
    await db
      .insert(campaignContentSources)
      .values({
        campaignId,
        source,
        sourceName: source,
        sourceGroup: getCoreSourceGroup(source),
        contentCounts: counts,
      })
      .onConflictDoUpdate({
        target: [campaignContentSources.campaignId, campaignContentSources.source],
        set: { contentCounts: counts, importedAt: new Date() },
      });
  }

  return { counts };
}

export async function getImportedSources(
  userId: string,
  campaignId: string,
): Promise<CampaignContentSource[]> {
  await assertCampaignMember(userId, campaignId);
  const db = getDb();

  const rows = await db.query.campaignContentSources.findMany({
    where: eq(campaignContentSources.campaignId, campaignId),
    orderBy: (t, { asc }) => [asc(t.sourceName)],
  });

  return rows.map((r) => ({
    id: r.id,
    campaignId: r.campaignId,
    source: r.source,
    sourceName: r.sourceName,
    sourceGroup: r.sourceGroup,
    importedAt: r.importedAt.toISOString(),
    contentCounts: (r.contentCounts ?? null) as Record<string, number> | null,
  }));
}

export async function browseContent(
  userId: string,
  campaignId: string,
  contentType: ContentType,
  query: ContentBrowseQuery,
): Promise<ContentListResponse> {
  await assertCampaignMember(userId, campaignId);
  const db = getDb();

  const page = query.page ?? 1;
  const limit = Math.min(query.limit ?? 50, 200);
  const offset = (page - 1) * limit;

  // Build WHERE conditions
  const conditions = [
    eq(campaignContent.campaignId, campaignId),
    eq(campaignContent.contentType, contentType),
  ];

  if (query.search) {
    conditions.push(ilike(campaignContent.name, `%${query.search}%`));
  }
  if (query.source) {
    conditions.push(eq(campaignContent.source, query.source));
  }

  // ── Type-specific JSONB filters ───────────────────────────────────────────
  // Monster filters
  if (contentType === 'monster') {
    if (query.crMin) {
      conditions.push(sql`(${campaignContent.data}->>'cr') = ${query.crMin}`);
    }
    if (query.crMax) {
      // crMax is used as exact filter when crMin is also set (range), otherwise exact match
      // For simplicity: when both crMin and crMax are set, use numeric comparison
      // CR values like '1/8','1/4','1/2' need special handling
      // Currently the UI sends crMin as an exact CR pick, so this is rarely used alone
    }
    if (query.monsterType) {
      conditions.push(sql`lower(${campaignContent.data}->>'type') = lower(${query.monsterType})`);
    }
  }

  // Item filters
  if (contentType === 'item' || contentType === 'base_item') {
    if (query.rarity) {
      conditions.push(sql`lower(${campaignContent.data}->>'rarity') = lower(${query.rarity})`);
    }
    if (query.itemType) {
      conditions.push(sql`lower(${campaignContent.data}->>'type') = lower(${query.itemType})`);
    }
    if (query.requiresAttunement) {
      conditions.push(sql`(${campaignContent.data}->>'requiresAttunement')::boolean = true`);
    }
  }

  // Spell filters
  if (contentType === 'spell') {
    if (query.level !== undefined) {
      conditions.push(sql`(${campaignContent.data}->>'level')::int = ${query.level}`);
    }
    if (query.school) {
      conditions.push(sql`lower(${campaignContent.data}->>'school') = lower(${query.school})`);
    }
    if (query.concentration) {
      conditions.push(sql`(${campaignContent.data}->>'concentration')::boolean = true`);
    }
    if (query.ritual) {
      conditions.push(sql`(${campaignContent.data}->>'ritual')::boolean = true`);
    }
    if (query.className) {
      // classes is stored as a JSONB array of strings
      conditions.push(sql`${campaignContent.data}->'classes' @> ${JSON.stringify([query.className])}::jsonb`);
    }
  }

  // Fetch with total count via window function
  const rows = await db
    .select({
      row: campaignContent,
      total: sql<number>`count(*) over()`.as('total'),
    })
    .from(campaignContent)
    .where(and(...conditions))
    .orderBy(campaignContent.name)
    .limit(limit)
    .offset(offset);

  const total = rows[0] ? Number(rows[0].total) : 0;
  const items = rows.map((r) => resolveContent(toContentDto(r.row)));

  return {
    items,
    total,
    page,
    limit,
    hasMore: offset + items.length < total,
  };
}

export async function getContentDetail(
  userId: string,
  campaignId: string,
  contentId: string,
): Promise<CampaignContentResolved> {
  await assertCampaignMember(userId, campaignId);
  const db = getDb();

  const row = await db.query.campaignContent.findFirst({
    where: and(
      eq(campaignContent.id, contentId),
      eq(campaignContent.campaignId, campaignId),
    ),
  });

  if (!row) throw new NotFoundError('Content not found');
  return resolveContent(toContentDto(row));
}

export async function upsertOverride(
  userId: string,
  campaignId: string,
  contentId: string,
  overrideData: Record<string, unknown>,
): Promise<CampaignContentResolved> {
  await assertIsDm(userId, campaignId);
  const db = getDb();

  const row = await db.query.campaignContent.findFirst({
    where: and(
      eq(campaignContent.id, contentId),
      eq(campaignContent.campaignId, campaignId),
    ),
  });
  if (!row) throw new NotFoundError('Content not found');

  const [updated] = await db
    .update(campaignContent)
    .set({ overrideData, updatedAt: new Date() })
    .where(eq(campaignContent.id, contentId))
    .returning();

  if (!updated) throw new Error('Failed to update content override');
  return resolveContent(toContentDto(updated));
}

export async function deleteOverride(
  userId: string,
  campaignId: string,
  contentId: string,
): Promise<CampaignContentResolved> {
  await assertIsDm(userId, campaignId);
  const db = getDb();

  const row = await db.query.campaignContent.findFirst({
    where: and(
      eq(campaignContent.id, contentId),
      eq(campaignContent.campaignId, campaignId),
    ),
  });
  if (!row) throw new NotFoundError('Content not found');

  const [updated] = await db
    .update(campaignContent)
    .set({ overrideData: null, updatedAt: new Date() })
    .where(eq(campaignContent.id, contentId))
    .returning();

  if (!updated) throw new Error('Failed to delete content override');
  return resolveContent(toContentDto(updated));
}

export async function removeSource(
  userId: string,
  campaignId: string,
  source: string,
): Promise<void> {
  await assertIsDm(userId, campaignId);
  const db = getDb();

  // Delete all content for this source in this campaign
  await db
    .delete(campaignContent)
    .where(
      and(eq(campaignContent.campaignId, campaignId), eq(campaignContent.source, source)),
    );

  // Remove the source record
  await db
    .delete(campaignContentSources)
    .where(
      and(
        eq(campaignContentSources.campaignId, campaignId),
        eq(campaignContentSources.source, source),
      ),
    );
}
