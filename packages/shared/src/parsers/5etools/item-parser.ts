import type { FivetoolsItem, FivetoolsBaseItem } from './types.js';
import type { NormalizedItem } from './normalized-types.js';
import { entriesToText } from './entries.js';
import { isSrdContent } from './source-registry.js';

// 5etools item type codes → display names
const ITEM_TYPE_MAP: Record<string, string> = {
  // Weapons
  S: 'Simple Melee Weapon',
  M: 'Martial Melee Weapon',
  R: 'Ranged Weapon',
  RD: 'Rod',
  ST: 'Staff',
  WD: 'Wand',
  // Armor
  LA: 'Light Armor',
  MA: 'Medium Armor',
  HA: 'Heavy Armor',
  SH: 'Shield',
  // Containers / gear
  P: 'Potion',
  SC: 'Scroll',
  RG: 'Ring',
  W: 'Wondrous Item',
  G: 'Adventuring Gear',
  AT: "Artisan's Tools",
  GS: 'Gaming Set',
  INS: 'Instrument',
  T: 'Tools',
  MNT: 'Mount',
  VEH: 'Vehicle',
  SHP: 'Ship',
  AF: 'Ammunition (Firearms)',
  A: 'Ammunition',
  EXP: 'Explosive',
  // Misc
  TG: 'Trade Good',
  FD: 'Food & Drink',
  '$': 'Currency',
  OTH: 'Other',
};

function resolveItemType(item: FivetoolsItem | FivetoolsBaseItem): string {
  const raw = item.type;
  if (!raw) {
    // Infer from flags
    if ('wondrous' in item && (item as FivetoolsItem).wondrous) return 'Wondrous Item';
    if ('staff' in item && (item as FivetoolsItem).staff) return 'Staff';
    return 'Other';
  }
  return ITEM_TYPE_MAP[raw] ?? raw;
}

function isWeapon(item: FivetoolsItem | FivetoolsBaseItem): boolean {
  if ('weapon' in item && (item as FivetoolsItem).weapon) return true;
  const t = item.type;
  if (!t) return false;
  return ['S', 'M', 'R', 'A', 'AF', 'EXP'].includes(t);
}

function isArmor(item: FivetoolsItem | FivetoolsBaseItem): boolean {
  const t = item.type;
  if (!t) return false;
  return ['LA', 'MA', 'HA', 'SH'].includes(t);
}

function parseDamage(item: FivetoolsItem | FivetoolsBaseItem): string | undefined {
  const dmg1 = item.dmg1;
  const dmg2 = item.dmg2;
  if (!dmg1) return undefined;
  if (dmg2) return `${dmg1} / ${dmg2}`;
  return dmg1;
}

function parseDamageType(item: FivetoolsItem | FivetoolsBaseItem): string | undefined {
  const typeMap: Record<string, string> = {
    A: 'acid', B: 'bludgeoning', C: 'cold', F: 'fire', O: 'force',
    L: 'lightning', N: 'necrotic', P: 'piercing', I: 'poison', Y: 'psychic',
    R: 'radiant', S: 'slashing', T: 'thunder',
  };
  const dt = item.dmgType;
  if (!dt) return undefined;
  return typeMap[dt] ?? dt.toLowerCase();
}

function requiresAttunement(item: FivetoolsItem): boolean {
  const ra = item.reqAttune;
  if (ra === undefined || ra === false) return false;
  if (ra === true) return true;
  // String like "by a spellcaster" — attunement required
  return typeof ra === 'string';
}

function parseDescription(item: FivetoolsItem | FivetoolsBaseItem): string {
  const entries = (item.entries ?? []) as unknown[];
  return entriesToText(entries);
}

export function parseItem(item: FivetoolsItem, baseItems?: Map<string, FivetoolsBaseItem>): NormalizedItem {
  // Resolve base item for weapon/armor stats if available
  let base: FivetoolsBaseItem | undefined;
  if (item.baseItem && baseItems) {
    // baseItem format: "longsword|phb" or just "longsword"
    const [baseName] = item.baseItem.split('|');
    base = baseName ? baseItems.get(baseName.toLowerCase()) : undefined;
  }

  const damage = parseDamage(item) ?? (base ? parseDamage(base) : undefined);
  const damageType = parseDamageType(item) ?? (base ? parseDamageType(base) : undefined);
  const ac = item.ac ?? base?.ac;
  const properties = item.property ?? base?.property;

  return {
    name: item.name,
    source: item.source ?? 'Unknown',
    type: resolveItemType(item),
    rarity: item.rarity ?? 'none',
    weight: item.weight,
    value: item.value,
    description: parseDescription(item),
    requiresAttunement: requiresAttunement(item),
    damage,
    damageType,
    ac,
    properties: properties && properties.length > 0 ? properties : undefined,
    baseItem: item.baseItem,
    tier: item.tier,
    isWeapon: isWeapon(item),
    isArmor: isArmor(item),
    isSrd: isSrdContent(item),
  };
}

export function parseBaseItem(item: FivetoolsBaseItem): NormalizedItem {
  return {
    name: item.name,
    source: item.source ?? 'Unknown',
    type: resolveItemType(item),
    rarity: 'none',
    weight: item.weight,
    value: item.value,
    description: parseDescription(item),
    requiresAttunement: false,
    damage: parseDamage(item),
    damageType: parseDamageType(item),
    ac: item.ac,
    properties: item.property && item.property.length > 0 ? item.property : undefined,
    isWeapon: isWeapon(item),
    isArmor: isArmor(item),
    isSrd: isSrdContent(item),
  };
}
