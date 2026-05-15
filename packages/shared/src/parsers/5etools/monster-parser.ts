import type {
  FivetoolsMonster,
  FivetoolsMonsterAC,
  FivetoolsMonsterAction,
  FivetoolsMonsterTrait,
} from './types.js';
import type { NormalizedMonster, NormalizedMonsterAbilities } from './normalized-types.js';
import { entriesToText } from './entries.js';
import { isSrdContent } from './source-registry.js';

function parseSize(sizes?: string[]): string {
  if (!sizes || sizes.length === 0) return 'Medium';
  const sizeMap: Record<string, string> = {
    T: 'Tiny',
    S: 'Small',
    M: 'Medium',
    L: 'Large',
    H: 'Huge',
    G: 'Gargantuan',
    V: 'Varies',
    // Also accept full names
    tiny: 'Tiny',
    small: 'Small',
    medium: 'Medium',
    large: 'Large',
    huge: 'Huge',
    gargantuan: 'Gargantuan',
    varies: 'Varies',
  };
  const size = sizes[0] ?? 'M';
  return sizeMap[size] ?? sizeMap[size.toLowerCase()] ?? size;
}

function parseType(type?: string | { type: string; tags?: string[] }): string {
  if (!type) return 'Unknown';
  if (typeof type === 'string') return type;
  const base = type.type;
  const tags = type.tags;
  if (tags && tags.length > 0) {
    return `${base} (${tags.join(', ')})`;
  }
  return base;
}

function parseAC(ac?: Array<number | FivetoolsMonsterAC>): { ac: number; acNote?: string } {
  if (!ac || ac.length === 0) return { ac: 10 };

  const first = ac[0];
  if (first === undefined) return { ac: 10 };

  if (typeof first === 'number') {
    return { ac: first };
  }

  const acObj = first as FivetoolsMonsterAC;
  const note = acObj.from ? acObj.from.join(', ') : acObj.condition;

  return { ac: acObj.ac, acNote: note };
}

function parseHP(hp?: { average?: number; formula?: string; special?: string }): {
  hp: number;
  hpFormula?: string;
} {
  if (!hp) return { hp: 0 };
  if (hp.special) return { hp: 0, hpFormula: hp.special };
  return { hp: hp.average ?? 0, hpFormula: hp.formula };
}

function parseSpeed(speed?: {
  walk?: number | { number: number; condition?: string };
  fly?: number | { number: number; condition?: string };
  swim?: number;
  climb?: number;
  burrow?: number;
  hover?: boolean;
}): Record<string, number | string> {
  if (!speed) return { walk: 30 };

  const result: Record<string, number | string> = {};

  if (speed.walk !== undefined) {
    if (typeof speed.walk === 'number') {
      result['walk'] = speed.walk;
    } else {
      result['walk'] = speed.walk.number;
      if (speed.walk.condition) {
        result['walkCondition'] = speed.walk.condition;
      }
    }
  }

  if (speed.fly !== undefined) {
    if (typeof speed.fly === 'number') {
      result['fly'] = speed.fly;
    } else {
      result['fly'] = speed.fly.number;
      if (speed.fly.condition) {
        result['flyCondition'] = speed.fly.condition;
      }
    }
    if (speed.hover) {
      result['hover'] = 'true';
    }
  }

  if (speed.swim !== undefined) result['swim'] = speed.swim;
  if (speed.climb !== undefined) result['climb'] = speed.climb;
  if (speed.burrow !== undefined) result['burrow'] = speed.burrow;

  return result;
}

function parseAbilities(monster: FivetoolsMonster): NormalizedMonsterAbilities {
  return {
    str: monster.str ?? 10,
    dex: monster.dex ?? 10,
    con: monster.con ?? 10,
    int: monster.int ?? 10,
    wis: monster.wis ?? 10,
    cha: monster.cha ?? 10,
  };
}

function parseSaves(save?: {
  str?: string; dex?: string; con?: string; int?: string; wis?: string; cha?: string;
}): Record<string, string> | undefined {
  if (!save) return undefined;
  const result: Record<string, string> = {};
  for (const [key, val] of Object.entries(save)) {
    if (val !== undefined) result[key] = val;
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

function parseSkills(skill?: { [key: string]: string | undefined }): Record<string, string> | undefined {
  if (!skill) return undefined;
  const result: Record<string, string> = {};
  for (const [key, val] of Object.entries(skill)) {
    if (val !== undefined) result[key] = val;
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

function parseDamageArray(
  arr?: Array<string | { immune?: string[]; resist?: string[]; vulnerable?: string[]; note?: string }>
): string[] | undefined {
  if (!arr || arr.length === 0) return undefined;
  const result: string[] = [];
  for (const item of arr) {
    if (typeof item === 'string') {
      result.push(item);
    } else {
      // Object with a damage list and optional note
      const list = (item as Record<string, unknown>);
      for (const key of ['immune', 'resist', 'vulnerable'] as const) {
        const val = list[key];
        if (Array.isArray(val)) {
          const note = list['note'] as string | undefined;
          if (note) {
            result.push(...(val as string[]).map((v: string) => `${v} (${note})`));
          } else {
            result.push(...(val as string[]));
          }
        }
      }
    }
  }
  return result.length > 0 ? result : undefined;
}

function parseCR(cr?: string | number | { cr: string }): string {
  if (cr === undefined || cr === null) return '0';
  if (typeof cr === 'string') return cr;
  if (typeof cr === 'number') return String(cr);
  return cr.cr;
}

function parseTraitList(
  traits?: Array<FivetoolsMonsterTrait | FivetoolsMonsterAction>
): Array<{ name: string; text: string }> | undefined {
  if (!traits || traits.length === 0) return undefined;
  const result = traits
    .filter((t) => t && t.name)
    .map((t) => ({
      name: t.name ?? 'Unknown',
      text: entriesToText((t.entries ?? []) as unknown[]),
    }));
  return result.length > 0 ? result : undefined;
}

export function parseMonster(monster: FivetoolsMonster): NormalizedMonster {
  const { ac, acNote } = parseAC(monster.ac);
  const { hp, hpFormula } = parseHP(monster.hp);

  return {
    name: monster.name,
    source: monster.source ?? 'Unknown',
    size: parseSize(monster.size),
    type: parseType(monster.type),
    ac,
    acNote,
    hp,
    hpFormula,
    speed: parseSpeed(monster.speed),
    abilities: parseAbilities(monster),
    savingThrows: parseSaves(monster.save),
    skills: parseSkills(monster.skill),
    senses: monster.senses && monster.senses.length > 0 ? monster.senses : undefined,
    passivePerception: monster.passive,
    immunities: parseDamageArray(monster.immune as Array<string | { immune: string[]; note?: string }>),
    resistances: parseDamageArray(monster.resist as Array<string | { resist: string[]; note?: string }>),
    vulnerabilities: parseDamageArray(monster.vulnerable as Array<string | { vulnerable: string[]; note?: string }>),
    conditionImmunities: monster.conditionImmune && monster.conditionImmune.length > 0
      ? monster.conditionImmune
      : undefined,
    languages: monster.languages && monster.languages.length > 0 ? monster.languages : undefined,
    cr: parseCR(monster.cr),
    traits: parseTraitList(monster.trait),
    actions: parseTraitList(monster.action),
    bonusActions: parseTraitList(monster.bonus),
    reactions: parseTraitList(monster.reaction),
    legendaryActions: parseTraitList(monster.legendary),
    isSrd: isSrdContent(monster),
  };
}
