// ---------------------------------------------------------------------------
// fivetools-to-character — Convert raw 5e.tools JSON objects into the internal
// character CRUD input types used by the NomenOmen API.
//
// This is a CLIENT-ONLY utility used by ImportJsonModal.
// It uses the shared 5etools parser library for entry text conversion.
// ---------------------------------------------------------------------------

import type {
  CreateAttackInput,
  CreateFeatureInput,
  CreateResourceInput,
  AddItemInput,
  AddSpellInput,
} from '../types';

// Import from the shared 5etools parser barrel
import { entriesToText, stripTags } from '@nomenomen/shared/parsers/5etools';

export type ImportableType = 'spell' | 'item' | 'attack' | 'feature' | 'resource';

export interface ParsedImportResult {
  items: Array<AddSpellInput | AddItemInput | CreateAttackInput | CreateFeatureInput | CreateResourceInput>;
  names: string[];
  skipped: number;
}

// ── 5etools spell JSON shape (minimal) ────────────────────────────────────

interface RawSpell {
  name?: string;
  source?: string;
  level?: number;
  school?: string;
  time?: Array<{ number: number; unit: string }>;
  range?: unknown;
  components?: { v?: boolean; s?: boolean; m?: unknown };
  duration?: Array<{ type: string; duration?: { type?: string; amount?: number }; concentration?: boolean }>;
  entries?: unknown[];
  entriesHigherLevel?: Array<{ name?: string; entries?: unknown[] }>;
  classes?: { fromClassList?: Array<{ name: string }>; fromClassListVariant?: Array<{ name: string }> };
  damageInflict?: string[];
  savingThrow?: string[];
  ritual?: boolean;
}

// ── 5etools item/weapon JSON shape (minimal) ──────────────────────────────

interface RawItem {
  name?: string;
  source?: string;
  type?: string;
  rarity?: string;
  weight?: number;
  value?: number;
  entries?: unknown[];
  reqAttune?: boolean | string;
  weapon?: boolean;
  weaponCategory?: string;
  dmg1?: string;
  dmg2?: string;
  dmgType?: string;
  property?: string[];
  range?: string;
  ac?: number;
  armor?: boolean;
}

// ── 5etools feat / optional feature JSON shape (minimal) ──────────────────

interface RawFeat {
  name?: string;
  source?: string;
  entries?: unknown[];
  prerequisite?: unknown[];
  ability?: unknown;
}

// ── School map ────────────────────────────────────────────────────────────

const SCHOOL_MAP: Record<string, string> = {
  A: 'Abjuration', C: 'Conjuration', D: 'Divination', E: 'Enchantment',
  V: 'Evocation', I: 'Illusion', N: 'Necromancy', T: 'Transmutation',
};

// ── Damage type map ───────────────────────────────────────────────────────

const DMG_TYPE_MAP: Record<string, string> = {
  A: 'acid', B: 'bludgeoning', C: 'cold', F: 'fire', O: 'force',
  L: 'lightning', N: 'necrotic', P: 'piercing', I: 'poison', Y: 'psychic',
  R: 'radiant', S: 'slashing', T: 'thunder',
};

// ── Converters ────────────────────────────────────────────────────────────

/**
 * Convert a 5etools spell JSON into an AddSpellInput.
 *
 * NOTE: AddSpellInput requires a `spellId` (UUID) that references srd_spells.
 * Since we can't know the DB UUID from just JSON, we store the spell name
 * in the `spellId` field — the caller (MapPage) is responsible for looking up
 * the actual UUID from the SRD spell list, or falling back to custom import.
 */
function convertSpell(raw: RawSpell): { input: AddSpellInput; name: string } | null {
  const name = raw.name?.trim();
  if (!name) return null;

  return {
    input: {
      spellId: name, // Placeholder — caller resolves to real UUID
      known: true,
      prepared: true,
      source: 'other',
    },
    name,
  };
}

function convertItem(raw: RawItem): { input: AddItemInput; name: string } | null {
  const name = raw.name?.trim();
  if (!name) return null;

  const entries = (raw.entries ?? []) as unknown[];
  const desc = entries.length > 0 ? safeEntriesToText(entries) : undefined;

  return {
    input: {
      customName: name,
      quantity: 1,
      equipped: false,
      notes: desc ? desc.slice(0, 500) : undefined,
    },
    name,
  };
}

function convertAttack(raw: RawItem): { input: CreateAttackInput; name: string } | null {
  const name = raw.name?.trim();
  if (!name) return null;

  // Only convert weapons
  const isWeapon = raw.weapon || ['S', 'M', 'R'].includes(raw.type ?? '');
  if (!isWeapon) return null;

  const isRanged = raw.type === 'R' || raw.range != null;
  const dmgType = raw.dmgType ? (DMG_TYPE_MAP[raw.dmgType] ?? raw.dmgType.toLowerCase()) : undefined;

  // Infer ability from weapon category
  let ability: 'str' | 'dex' = 'str';
  if (isRanged) ability = 'dex';
  // Finesse weapons can use either — default to str
  if (raw.property?.some((p) => p.startsWith('F'))) ability = 'str';

  return {
    input: {
      name,
      attackType: isRanged ? 'ranged_weapon' : 'melee_weapon',
      ability,
      proficient: true,
      magicBonus: 0,
      damageDice: raw.dmg1 ?? undefined,
      damageType: dmgType,
      damageAbility: ability,
      reachRange: raw.range ?? (isRanged ? undefined : '5 ft'),
      notes: raw.dmg2 ? `Versatile: ${raw.dmg2}` : undefined,
    },
    name,
  };
}

function convertFeature(raw: RawFeat): { input: CreateFeatureInput; name: string } | null {
  const name = raw.name?.trim();
  if (!name) return null;

  const entries = (raw.entries ?? []) as unknown[];
  const desc = entries.length > 0 ? safeEntriesToText(entries) : undefined;

  return {
    input: {
      name,
      description: desc?.slice(0, 2000),
      source: 'feat',
    },
    name,
  };
}

function convertResource(raw: RawFeat): { input: CreateResourceInput; name: string } | null {
  const name = raw.name?.trim();
  if (!name) return null;

  // Resources are limited-use things — by default create with max 1, user can edit
  return {
    input: {
      name,
      max: 1,
      current: 1,
      recharge: 'long_rest',
    },
    name,
  };
}

// ── Safe entriesToText wrapper ─────────────────────────────────────────────

function safeEntriesToText(entries: unknown[]): string {
  try {
    return entriesToText(entries);
  } catch {
    // Fallback: just stringify
    return entries
      .map((e) => {
        if (typeof e === 'string') return stripTags(e);
        if (typeof e === 'object' && e !== null && 'entries' in e) {
          return safeEntriesToText((e as { entries: unknown[] }).entries);
        }
        return '';
      })
      .filter(Boolean)
      .join('\n');
  }
}

// ── Main parse function ───────────────────────────────────────────────────

export function parseFiveToolsJson(
  data: unknown[],
  target: ImportableType,
): ParsedImportResult {
  const items: ParsedImportResult['items'] = [];
  const names: string[] = [];
  let skipped = 0;

  for (const raw of data) {
    if (!raw || typeof raw !== 'object') {
      skipped++;
      continue;
    }

    let result: { input: unknown; name: string } | null = null;

    switch (target) {
      case 'spell':
        result = convertSpell(raw as RawSpell);
        break;
      case 'item':
        result = convertItem(raw as RawItem);
        break;
      case 'attack':
        result = convertAttack(raw as RawItem);
        break;
      case 'feature':
        result = convertFeature(raw as RawFeat);
        break;
      case 'resource':
        result = convertResource(raw as RawFeat);
        break;
    }

    if (result) {
      items.push(result.input as ParsedImportResult['items'][0]);
      names.push(result.name);
    } else {
      skipped++;
    }
  }

  return { items, names, skipped };
}
