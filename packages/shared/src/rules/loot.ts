// ---------------------------------------------------------------------------
// Loot Table Rules — D&D 5e — Phase E
// ---------------------------------------------------------------------------

// ── Dice helpers ────────────────────────────────────────────────────────────

/** Parse a dice expression like "5d6", "4d6*100" and roll it. */
function parseDice(expr: string): number {
  const match = expr.match(/^(\d+)d(\d+)(?:\*(\d+))?$/);
  if (!match) return 0;
  const [, countStr, sidesStr, multStr] = match;
  const count = Number(countStr);
  const sides = Number(sidesStr);
  const mult = multStr ? Number(multStr) : 1;
  let total = 0;
  for (let i = 0; i < count; i++) {
    total += Math.floor(Math.random() * sides) + 1;
  }
  return total * mult;
}

// ── Individual treasure by CR ───────────────────────────────────────────────

const INDIVIDUAL_TREASURE: Record<string, { cp?: string; sp?: string; ep?: string; gp?: string; pp?: string }[]> = {
  '0-4': [
    { cp: '5d6' },
    { sp: '4d6' },
    { ep: '3d6' },
    { gp: '3d6' },
  ],
  '5-10': [
    { cp: '4d6*100', ep: '1d6*10' },
    { sp: '6d6*10', gp: '2d6*10' },
    { ep: '3d6*10', gp: '2d6*10' },
    { gp: '4d6*10' },
  ],
  '11-16': [
    { sp: '4d6*100', gp: '1d6*100' },
    { ep: '1d6*100', gp: '1d6*100' },
    { gp: '2d6*100', pp: '2d6*10' },
    { gp: '2d6*100', pp: '2d6*10' },
  ],
  '17+': [
    { ep: '2d6*1000', gp: '8d6*100' },
    { gp: '1d6*1000', pp: '1d6*100' },
    { gp: '1d6*1000', pp: '2d6*100' },
    { pp: '2d6*1000' },
  ],
};

// ── Hoard treasure by CR ────────────────────────────────────────────────────

const HOARD_TREASURE: Record<string, { cp?: string; sp?: string; ep?: string; gp?: string; pp?: string }> = {
  '0-4':  { cp: '6d6*100', sp: '3d6*100', gp: '2d6*10' },
  '5-10': { cp: '2d6*100', sp: '2d6*1000', gp: '6d6*100', pp: '3d6*10' },
  '11-16': { gp: '4d6*1000', pp: '5d6*100' },
  '17+':  { gp: '12d6*1000', pp: '8d6*1000' },
};

// ── Types ───────────────────────────────────────────────────────────────────

export type LootTier = '0-4' | '5-10' | '11-16' | '17+';

export interface LootResult {
  cp: number;
  sp: number;
  ep: number;
  gp: number;
  pp: number;
  gems: Array<{ value: number; description: string }>;
  artObjects: Array<{ value: number; description: string }>;
  magicItems: string[];
}

// ── Tier helper ─────────────────────────────────────────────────────────────

export function getLootTier(cr: number): LootTier {
  if (cr <= 4) return '0-4';
  if (cr <= 10) return '5-10';
  if (cr <= 16) return '11-16';
  return '17+';
}

// ── Empty result helper ─────────────────────────────────────────────────────

function emptyResult(): LootResult {
  return { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0, gems: [], artObjects: [], magicItems: [] };
}

// ── Roll currencies from a row ──────────────────────────────────────────────

type CoinKey = 'cp' | 'sp' | 'ep' | 'gp' | 'pp';

function rollCoins(row: Partial<Record<CoinKey, string>>, result: LootResult): void {
  for (const key of ['cp', 'sp', 'ep', 'gp', 'pp'] as CoinKey[]) {
    if (row[key]) {
      result[key] += parseDice(row[key]!);
    }
  }
}

// ── Public API ──────────────────────────────────────────────────────────────

/** Roll individual treasure for a single creature of the given CR. */
export function rollIndividualTreasure(cr: number): LootResult {
  const tier = getLootTier(cr);
  const table = INDIVIDUAL_TREASURE[tier]!;
  const row = table[Math.floor(Math.random() * table.length)]!;
  const result = emptyResult();
  rollCoins(row, result);
  return result;
}

/** Roll hoard treasure for the given CR. */
export function rollHoardTreasure(cr: number): LootResult {
  const tier = getLootTier(cr);
  const row = HOARD_TREASURE[tier]!;
  const result = emptyResult();
  rollCoins(row, result);
  // TODO: Add gems, art objects, and magic item rolls per DMG tables
  return result;
}

/** Format a LootResult's coins as a readable string. */
export function formatCoins(loot: LootResult): string {
  const parts: string[] = [];
  if (loot.pp > 0) parts.push(`${loot.pp} pp`);
  if (loot.gp > 0) parts.push(`${loot.gp} gp`);
  if (loot.ep > 0) parts.push(`${loot.ep} ep`);
  if (loot.sp > 0) parts.push(`${loot.sp} sp`);
  if (loot.cp > 0) parts.push(`${loot.cp} cp`);
  return parts.length > 0 ? parts.join(', ') : 'Nothing';
}

/** Convert all coins to their gp equivalent for display. */
export function totalGpValue(loot: LootResult): number {
  return (
    loot.cp / 100 +
    loot.sp / 10 +
    loot.ep / 2 +
    loot.gp +
    loot.pp * 10
  );
}
