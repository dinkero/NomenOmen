import type { FivetoolsRace, FivetoolsMonsterSpeed } from './types.js';
import type { NormalizedRace } from './normalized-types.js';
import { entriesToText } from './entries.js';
import { isSrdContent } from './source-registry.js';

const SIZE_MAP: Record<string, string> = {
  T: 'Tiny', S: 'Small', M: 'Medium', L: 'Large', H: 'Huge', G: 'Gargantuan', V: 'Varies',
  tiny: 'Tiny', small: 'Small', medium: 'Medium', large: 'Large',
  huge: 'Huge', gargantuan: 'Gargantuan', varies: 'Varies',
};

function parseSize(sizes?: string[]): string {
  if (!sizes || sizes.length === 0) return 'Medium';
  const s = sizes[0] ?? 'M';
  return SIZE_MAP[s] ?? SIZE_MAP[s.toLowerCase()] ?? s;
}

function parseSpeed(speed?: number | FivetoolsMonsterSpeed): number | Record<string, number> {
  if (speed === undefined) return 30;
  if (typeof speed === 'number') return speed;

  const result: Record<string, number> = {};

  const walk = speed.walk;
  if (typeof walk === 'number') result['walk'] = walk;
  else if (walk && typeof walk === 'object') result['walk'] = walk.number;

  const fly = speed.fly;
  if (typeof fly === 'number') result['fly'] = fly;
  else if (fly && typeof fly === 'object') result['fly'] = fly.number;

  if (typeof speed.swim === 'number') result['swim'] = speed.swim;
  if (typeof speed.climb === 'number') result['climb'] = speed.climb;
  if (typeof speed.burrow === 'number') result['burrow'] = speed.burrow;

  return Object.keys(result).length === 1 && result['walk'] !== undefined
    ? result['walk']
    : result;
}

/**
 * Parse ability bonuses from 5etools ability array.
 * Each element is like: { str: 2, dex: 1 } or { choose: { from: [...], count: 1, amount: 1 } }
 */
function parseAbilityBonuses(
  ability?: Array<Record<string, number | unknown>>
): Record<string, number> | undefined {
  if (!ability || ability.length === 0) return undefined;
  const result: Record<string, number> = {};

  for (const entry of ability) {
    for (const [key, val] of Object.entries(entry)) {
      if (key === 'choose') continue; // flexible ASI — skip for normalized form
      if (typeof val === 'number') {
        result[key] = val;
      }
    }
  }

  return Object.keys(result).length > 0 ? result : undefined;
}

/**
 * Parse languages from languageProficiencies array.
 * Each element is like: { common: true, elvish: true } or { anyStandard: 1 }
 */
function parseLanguages(
  langProfs?: Array<Record<string, boolean | number>>
): string[] | undefined {
  if (!langProfs || langProfs.length === 0) return undefined;
  const langs: string[] = [];

  for (const entry of langProfs) {
    for (const [key, val] of Object.entries(entry)) {
      if (key === 'anyStandard' || key === 'any') {
        const count = typeof val === 'number' ? val : 1;
        langs.push(count === 1 ? 'One language of your choice' : `${count} languages of your choice`);
      } else if (val === true) {
        langs.push(key.charAt(0).toUpperCase() + key.slice(1));
      }
    }
  }

  return langs.length > 0 ? langs : undefined;
}

/**
 * Extract traits from race entries.
 * 5etools races embed trait data in entries arrays, often as type "entries" with a name.
 */
function parseTraits(entries?: unknown[]): Array<{ name: string; text: string }> {
  if (!entries || entries.length === 0) return [];
  const traits: Array<{ name: string; text: string }> = [];

  for (const entry of entries) {
    if (typeof entry === 'object' && entry !== null) {
      const e = entry as Record<string, unknown>;
      const type = e['type'] as string | undefined;

      if ((type === 'entries' || type === 'entry') && e['name']) {
        const name = e['name'] as string;
        const subEntries = (e['entries'] as unknown[] | undefined) ?? [];
        const text = entriesToText(subEntries);
        traits.push({ name, text });
      }
    }
  }

  return traits;
}

export function parseRace(race: FivetoolsRace): NormalizedRace {
  if (!race || typeof race !== 'object') {
    return {
      name: 'Unknown',
      source: 'Unknown',
      size: 'Medium',
      speed: 30,
      traits: [],
      isSrd: false,
    };
  }

  return {
    name: race.name ?? 'Unknown',
    source: race.source ?? 'Unknown',
    size: parseSize(race.size),
    speed: parseSpeed(race.speed),
    abilityBonuses: parseAbilityBonuses(race.ability),
    darkvision: race.darkvision,
    languages: parseLanguages(race.languageProficiencies),
    traits: parseTraits(race.entries),
    isSrd: isSrdContent(race),
  };
}
