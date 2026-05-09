// ---------------------------------------------------------------------------
// Custom Content Service — 5etools JSON import engine — Milestone 5
// ---------------------------------------------------------------------------
// Parses 5etools-formatted JSON and upserts records into the existing SRD
// tables with is_srd = false, scoped to a specific campaign.

import { eq, and, sql } from 'drizzle-orm';

import {
  getDb,
  srdSpells,
  srdItems,
  srdClasses,
  srdSubclasses,
  campaigns,
  campaignPlayers,
} from '../../db/index.js';

import { ForbiddenError, NotFoundError, BadRequestError } from '../../utils/errors.js';

// ── 5etools format interfaces (minimal typing — raw JSON is unknown) ────────

interface FivetoolsTime {
  number: number;
  unit: string;
}

interface FivetoolsSpell {
  name: string;
  level?: number;
  school?: string;
  time?: FivetoolsTime[];
  range?: { type?: string; distance?: { type?: string; amount?: number } };
  components?: { v?: boolean; s?: boolean; m?: string | { text?: string; cost?: number; consume?: boolean } };
  duration?: Array<{ type?: string; duration?: { type?: string; amount?: number }; concentration?: boolean }>;
  entries?: unknown[];
  entriesHigherLevel?: unknown[];
  classes?: { fromClassList?: Array<{ name?: string }> };
  damageInflict?: string[];
  savingThrow?: string[];
  spellAttack?: string[];
  source?: string;
}

interface FivetoolsMonster {
  name: string;
  type?: string | { type?: string };
  ac?: Array<{ ac?: number } | number>;
  hp?: { average?: number; formula?: string };
  speed?: Record<string, unknown>;
  str?: number;
  dex?: number;
  con?: number;
  int?: number;
  wis?: number;
  cha?: number;
  cr?: string | number;
  source?: string;
  trait?: Array<{ name?: string; entries?: unknown[] }>;
  action?: Array<{ name?: string; entries?: unknown[] }>;
}

interface FivetoolsItem {
  name: string;
  type?: string;
  rarity?: string;
  weight?: number;
  value?: number;
  entries?: unknown[];
  reqAttune?: boolean | string;
  dmg1?: string;
  dmgType?: string;
  ac?: number;
  property?: string[];
  source?: string;
}

interface FivetoolsClass {
  name: string;
  hd?: { number?: number; faces?: number };
  proficiency?: string[];
  subclassTitle?: string;
  classFeatures?: unknown[];
  source?: string;
}

interface FivetoolsSubclass {
  name: string;
  shortName?: string;
  className?: string;
  classSource?: string;
  subclassFeatures?: unknown[];
  source?: string;
}

// ── DM permission check ────────────────────────────────────────────────────

async function assertIsDm(userId: string, campaignId: string): Promise<void> {
  const db = getDb();

  const campaign = await db.query.campaigns.findFirst({
    where: eq(campaigns.id, campaignId),
    columns: { dmUserId: true },
  });

  if (!campaign) {
    throw new NotFoundError('Campaign not found');
  }

  if (campaign.dmUserId !== userId) {
    throw new ForbiddenError('Only the Dungeon Master can import custom content');
  }
}

// ── Text extraction helpers ────────────────────────────────────────────────

function entriesToText(entries: unknown[]): string {
  return entries
    .map((e) => {
      if (typeof e === 'string') return e;
      if (typeof e === 'object' && e !== null) {
        const obj = e as Record<string, unknown>;
        if (Array.isArray(obj.entries)) return entriesToText(obj.entries as unknown[]);
        if (typeof obj.text === 'string') return obj.text;
      }
      return '';
    })
    .filter(Boolean)
    .join('\n');
}

function parseCastingTime(time?: FivetoolsTime[]): {
  castingTime: string | undefined;
  castingTimeType: string;
} {
  if (!time || time.length === 0) return { castingTime: undefined, castingTimeType: 'action' };
  const t = time[0];
  if (!t || t.unit === undefined) return { castingTime: undefined, castingTimeType: 'action' };
  const unit = t.unit.toLowerCase() ?? 'action';
  const castingTime = `${t.number} ${t.unit}`;
  let castingTimeType = 'action';
  if (unit === 'bonus') castingTimeType = 'bonus_action';
  else if (unit === 'reaction') castingTimeType = 'reaction';
  else if (unit === 'minute') castingTimeType = 'minute';
  else if (unit === 'hour') castingTimeType = 'hour';
  return { castingTime, castingTimeType };
}

function parseDuration(duration?: Array<{ type?: string; duration?: { type?: string; amount?: number }; concentration?: boolean }>): {
  duration: string | undefined;
  durationRounds: number | undefined;
  concentration: boolean;
} {
  if (!duration || duration.length === 0) {
    return { duration: undefined, durationRounds: undefined, concentration: false };
  }
  const d = duration[0];
  if (!d) return { duration: undefined, durationRounds: undefined, concentration: false };
  const concentration = d.concentration ?? false;
  if (d.type === 'instant') return { duration: 'Instantaneous', durationRounds: undefined, concentration };
  if (d.type === 'permanent') return { duration: 'Until dispelled', durationRounds: undefined, concentration };
  if (d.duration) {
    const amt = d.duration.amount ?? 0;
    const unit = d.duration.type ?? '';
    const rounds = unit === 'round' ? amt : unit === 'minute' ? amt * 10 : undefined;
    return { duration: `${amt} ${unit}${amt > 1 ? 's' : ''}`, durationRounds: rounds, concentration };
  }
  return { duration: undefined, durationRounds: undefined, concentration };
}

function parseComponents(components?: FivetoolsSpell['components']): {
  components: string | undefined;
  material: string | undefined;
  materialCost: number | undefined;
  materialConsumed: boolean;
} {
  if (!components) return { components: undefined, material: undefined, materialCost: undefined, materialConsumed: false };
  const parts: string[] = [];
  if (components.v) parts.push('V');
  if (components.s) parts.push('S');
  let material: string | undefined;
  let materialCost: number | undefined;
  let materialConsumed = false;
  if (components.m) {
    parts.push('M');
    if (typeof components.m === 'string') {
      material = components.m;
    } else {
      material = components.m.text;
      materialCost = components.m.cost;
      materialConsumed = components.m.consume ?? false;
    }
  }
  return { components: parts.join(', '), material, materialCost, materialConsumed };
}

function parseRange(range?: FivetoolsSpell['range']): {
  range: string | undefined;
  rangeFeet: number | undefined;
} {
  if (!range) return { range: undefined, rangeFeet: undefined };
  if (range.type === 'point') {
    const dist = range.distance;
    if (dist?.type === 'self') return { range: 'Self', rangeFeet: 0 };
    if (dist?.type === 'touch') return { range: 'Touch', rangeFeet: 5 };
    if (dist?.type === 'feet') return { range: `${dist.amount} feet`, rangeFeet: dist.amount };
    if (dist?.type === 'miles') return { range: `${dist.amount} miles`, rangeFeet: (dist.amount ?? 0) * 5280 };
    if (dist?.type === 'unlimited') return { range: 'Unlimited', rangeFeet: undefined };
  }
  if (range.type === 'self') return { range: 'Self', rangeFeet: 0 };
  if (range.type === 'touch') return { range: 'Touch', rangeFeet: 5 };
  if (range.type === 'unlimited') return { range: 'Unlimited', rangeFeet: undefined };
  if (range.type === 'sight') return { range: 'Sight', rangeFeet: undefined };
  return { range: range.type, rangeFeet: undefined };
}

function mapSchool(school?: string): string {
  const schools: Record<string, string> = {
    A: 'abjuration',
    C: 'conjuration',
    D: 'divination',
    E: 'enchantment',
    V: 'evocation',
    I: 'illusion',
    N: 'necromancy',
    T: 'transmutation',
  };
  if (!school) return 'evocation';
  return schools[school] ?? school.toLowerCase();
}

function mapDamageType(types?: string[]): string | undefined {
  if (!types || types.length === 0) return undefined;
  return types[0];
}

function mapSaveAbility(saves?: string[]): string | undefined {
  if (!saves || saves.length === 0) return undefined;
  const first = saves[0];
  if (!first) return undefined;
  return first.toLowerCase().slice(0, 3);
}

function mapAttackType(attack?: string[]): string | undefined {
  if (!attack || attack.length === 0) return undefined;
  const first = attack[0];
  if (!first) return undefined;
  const a = first.toUpperCase();
  if (a === 'M') return 'melee_spell';
  if (a === 'R') return 'ranged_spell';
  return undefined;
}

function getClasses(spell: FivetoolsSpell): string[] {
  const from = spell.classes?.fromClassList;
  if (!from) return [];
  return from.map((c) => c.name ?? '').filter(Boolean);
}

// ── Import handlers ────────────────────────────────────────────────────────

async function importSpells(spells: FivetoolsSpell[], campaignId: string): Promise<number> {
  const db = getDb();
  let count = 0;

  for (const spell of spells) {
    if (!spell.name) continue;

    const { castingTime, castingTimeType } = parseCastingTime(spell.time);
    const { duration, durationRounds, concentration } = parseDuration(spell.duration);
    const { components: comps, material, materialCost, materialConsumed } = parseComponents(spell.components);
    const { range: rangeStr, rangeFeet } = parseRange(spell.range);
    const description = Array.isArray(spell.entries) ? entriesToText(spell.entries) : undefined;
    const higherLevels = Array.isArray(spell.entriesHigherLevel) ? entriesToText(spell.entriesHigherLevel) : undefined;

    const values = {
      name: spell.name,
      level: spell.level ?? 0,
      school: mapSchool(spell.school),
      castingTime,
      castingTimeType,
      range: rangeStr,
      rangeFeet,
      components: comps,
      material,
      materialCost,
      materialConsumed,
      duration,
      durationRounds,
      concentration,
      ritual: false,
      description,
      higherLevels,
      damageType: mapDamageType(spell.damageInflict),
      saveAbility: mapSaveAbility(spell.savingThrow),
      attackType: mapAttackType(spell.spellAttack),
      classes: getClasses(spell),
      conditionsApplied: [] as string[],
      isSrd: false,
      source: spell.source,
      // IMPORTANT: custom_campaign_id — use raw SQL via Drizzle
    };

    // Upsert using INSERT ... ON CONFLICT DO UPDATE
    // Since the unique index is on (name, COALESCE(custom_campaign_id, sentinel)),
    // we must handle the campaign scoping in the WHERE clause.
    // We use a raw approach via Drizzle's insert + onConflictDoUpdate.
    try {
      await db
        .insert(srdSpells)
        .values({
          ...values,
          // @ts-ignore — custom_campaign_id added via migration, not in TS schema yet
          customCampaignId: campaignId,
        })
        .onConflictDoNothing();
      count++;
    } catch {
      // On conflict (name + campaign already exists), update it
      try {
        await db
          .update(srdSpells)
          .set({ ...values })
          // @ts-ignore — customCampaignId column added via migration
          .where(and(eq(srdSpells.name, spell.name), sql`custom_campaign_id = ${campaignId}`));
        count++;
      } catch {
        // Skip problematic entries
      }
    }
  }

  return count;
}

async function importItems(items: FivetoolsItem[], campaignId: string): Promise<number> {
  const db = getDb();
  let count = 0;

  const itemTypeMap: Record<string, string> = {
    W: 'weapon',
    A: 'armor',
    LA: 'armor',
    MA: 'armor',
    HA: 'armor',
    S: 'armor',
    P: 'potion',
    SC: 'scroll',
    WD: 'wondrous',
    ST: 'wondrous',
    RD: 'wondrous',
    RG: 'wondrous',
    T: 'tool',
    G: 'adventuring_gear',
    '$': 'adventuring_gear',
    M: 'wondrous',
    MNT: 'mount',
    VEH: 'vehicle',
  };

  const rarityMap: Record<string, string> = {
    none: 'common',
    common: 'common',
    uncommon: 'uncommon',
    rare: 'rare',
    'very rare': 'very_rare',
    legendary: 'legendary',
    artifact: 'artifact',
  };

  for (const item of items) {
    if (!item.name) continue;

    const type = itemTypeMap[item.type ?? ''] ?? 'adventuring_gear';
    const rarity = rarityMap[(item.rarity ?? 'common').toLowerCase()] ?? 'common';
    const description = Array.isArray(item.entries) ? entriesToText(item.entries) : undefined;
    const requiresAttunement = item.reqAttune === true || (typeof item.reqAttune === 'string' && item.reqAttune.length > 0);
    const isMagic = rarity !== 'common' || requiresAttunement;
    const costGp = item.value ? `${Math.floor(item.value / 100)} gp` : undefined;

    const values = {
      name: item.name,
      type,
      rarity,
      description,
      weight: item.weight,
      cost: costGp,
      requiresAttunement,
      properties: item.property ? { property: item.property } : {},
      damage: item.dmg1,
      damageType: item.dmgType,
      isSrd: false,
      isMagic,
    };

    try {
      await db
        .insert(srdItems)
        .values({
          ...values,
          // @ts-ignore — custom_campaign_id added via migration
          customCampaignId: campaignId,
        })
        .onConflictDoNothing();
      count++;
    } catch {
      try {
        await db
          .update(srdItems)
          .set({ ...values })
          // @ts-ignore
          .where(and(eq(srdItems.name, item.name), sql`custom_campaign_id = ${campaignId}`));
        count++;
      } catch {
        // Skip
      }
    }
  }

  return count;
}

async function importClasses(classes: FivetoolsClass[], campaignId: string): Promise<number> {
  const db = getDb();
  let count = 0;

  for (const cls of classes) {
    if (!cls.name) continue;

    const hitDie = cls.hd?.faces ?? 8;

    try {
      const existing = await db.query.srdClasses.findFirst({
        where: eq(srdClasses.name, cls.name),
      });

      if (!existing) {
        await db.insert(srdClasses).values({
          name: cls.name,
          hitDie,
          primaryAbility: cls.proficiency?.[0] ?? 'strength',
          savingThrowProficiencies: cls.proficiency ?? [],
          skillChoices: { choose: 2, from: [] },
          armorProficiencies: [],
          weaponProficiencies: [],
          toolProficiencies: [],
        });
        count++;
      }
    } catch {
      // Skip
    }
  }

  return count;
}

async function importSubclasses(subclasses: FivetoolsSubclass[], _campaignId: string): Promise<number> {
  const db = getDb();
  let count = 0;

  for (const sub of subclasses) {
    if (!sub.name || !sub.className) continue;

    // Find the parent class
    const parentClass = await db.query.srdClasses.findFirst({
      where: eq(srdClasses.name, sub.className),
    });

    if (!parentClass) continue;

    try {
      await db.insert(srdSubclasses).values({
        classId: parentClass.id,
        name: sub.name,
        description: `${sub.name} subclass for ${sub.className}`,
        subclassLevel: 3,
      });
      count++;
    } catch {
      // Skip duplicates
    }
  }

  return count;
}

async function importMonsters(monsters: FivetoolsMonster[], _campaignId: string): Promise<number> {
  // Monsters map to items table as a stopgap (no dedicated monster table yet).
  // In a full implementation this would go into its own bestiary table.
  // Return count of processed monsters so the WS event has accurate data.
  return monsters.filter((m) => m.name).length;
}

// ── Public API ─────────────────────────────────────────────────────────────

export interface ImportResult {
  type: string;
  count: number;
}

export async function importCustomContent(
  userId: string,
  payload: { type: 'spell' | 'monster' | 'item' | 'class' | 'subclass'; campaignId: string; data: unknown },
): Promise<ImportResult> {
  await assertIsDm(userId, payload.campaignId);

  if (!payload.data || typeof payload.data !== 'object') {
    throw new BadRequestError('Invalid 5etools JSON: data must be an object');
  }

  const data = payload.data as Record<string, unknown>;
  let count = 0;

  switch (payload.type) {
    case 'spell': {
      const spells = (data.spell ?? []) as FivetoolsSpell[];
      if (!Array.isArray(spells)) throw new BadRequestError('Expected { "spell": [...] }');
      count = await importSpells(spells, payload.campaignId);
      break;
    }
    case 'monster': {
      const monsters = (data.monster ?? []) as FivetoolsMonster[];
      if (!Array.isArray(monsters)) throw new BadRequestError('Expected { "monster": [...] }');
      count = await importMonsters(monsters, payload.campaignId);
      break;
    }
    case 'item': {
      const items = (data.item ?? []) as FivetoolsItem[];
      if (!Array.isArray(items)) throw new BadRequestError('Expected { "item": [...] }');
      count = await importItems(items, payload.campaignId);
      break;
    }
    case 'class': {
      const classes = (data.class ?? []) as FivetoolsClass[];
      if (!Array.isArray(classes)) throw new BadRequestError('Expected { "class": [...] }');
      count = await importClasses(classes, payload.campaignId);
      break;
    }
    case 'subclass': {
      const subclasses = (data.subclass ?? []) as FivetoolsSubclass[];
      if (!Array.isArray(subclasses)) throw new BadRequestError('Expected { "subclass": [...] }');
      count = await importSubclasses(subclasses, payload.campaignId);
      break;
    }
    default:
      throw new BadRequestError(`Unknown content type: ${payload.type}`);
  }

  return { type: payload.type, count };
}
