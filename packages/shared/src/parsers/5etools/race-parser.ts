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

// ── New extraction helpers (Phase A.1) ──────────────────────────────────────

/**
 * Parse skill proficiencies from 5etools skillProficiencies array.
 * Each element can be `{ athletics: true, acrobatics: true }` for fixed skills,
 * or `{ choose: { from: ["athletics", "acrobatics"], count: 2 } }` for choices.
 */
function parseSkillProficiencies(
  skillProfs?: Array<Record<string, boolean | { choose?: { from?: string[]; count?: number } }>>
): { fixed?: string[]; choices?: { from: string[]; count: number } } | undefined {
  if (!skillProfs || skillProfs.length === 0) return undefined;

  const fixed: string[] = [];
  let choices: { from: string[]; count: number } | undefined;

  for (const entry of skillProfs) {
    for (const [key, val] of Object.entries(entry)) {
      if (key === 'choose' && val && typeof val === 'object' && !Array.isArray(val)) {
        const chooseObj = val as { from?: string[]; count?: number };
        if (chooseObj.from && chooseObj.from.length > 0) {
          choices = {
            from: chooseObj.from,
            count: chooseObj.count ?? 1,
          };
        }
      } else if (val === true) {
        fixed.push(key);
      }
    }
  }

  if (fixed.length === 0 && !choices) return undefined;
  return {
    fixed: fixed.length > 0 ? fixed : undefined,
    choices,
  };
}

/**
 * Parse weapon proficiencies from 5etools weaponProficiencies array.
 * Each element: `{ longsword: true, shortsword: true }` or `{ martial: true }`
 */
function parseWeaponProficiencies(
  weaponProfs?: Array<Record<string, boolean | string>>
): string[] | undefined {
  if (!weaponProfs || weaponProfs.length === 0) return undefined;
  const result: string[] = [];

  for (const entry of weaponProfs) {
    for (const [key, val] of Object.entries(entry)) {
      if (val === true || typeof val === 'string') {
        result.push(key);
      }
    }
  }

  return result.length > 0 ? result : undefined;
}

/**
 * Parse tool proficiencies from 5etools toolProficiencies array.
 * Each element: `{ "thieves' tools": true }` or `{ artisan: true }`
 */
function parseToolProficiencies(
  toolProfs?: Array<Record<string, boolean | string>>
): string[] | undefined {
  if (!toolProfs || toolProfs.length === 0) return undefined;
  const result: string[] = [];

  for (const entry of toolProfs) {
    for (const [key, val] of Object.entries(entry)) {
      if (val === true || typeof val === 'string') {
        result.push(key);
      }
    }
  }

  return result.length > 0 ? result : undefined;
}

/**
 * Parse damage resistances from 5etools resist array.
 * Elements can be plain strings ("fire") or objects ({ resist: ["fire", "cold"], note: "..." }).
 */
function parseDamageResistances(
  resist?: Array<string | { resist: string[]; note?: string; cond?: boolean }>
): string[] | undefined {
  if (!resist || resist.length === 0) return undefined;
  const result: string[] = [];

  for (const entry of resist) {
    if (typeof entry === 'string') {
      result.push(entry);
    } else if (entry && typeof entry === 'object' && 'resist' in entry) {
      result.push(...entry.resist);
    }
  }

  return result.length > 0 ? result : undefined;
}

/**
 * Parse damage immunities from 5etools immune array.
 * Same structure as resist.
 */
function parseDamageImmunities(
  immune?: Array<string | { immune: string[]; note?: string }>
): string[] | undefined {
  if (!immune || immune.length === 0) return undefined;
  const result: string[] = [];

  for (const entry of immune) {
    if (typeof entry === 'string') {
      result.push(entry);
    } else if (entry && typeof entry === 'object' && 'immune' in entry) {
      result.push(...entry.immune);
    }
  }

  return result.length > 0 ? result : undefined;
}

/**
 * Parse creature type from 5etools creatureTypes array.
 * Returns the first type found (e.g. "Fey", "Construct", "Humanoid").
 */
function parseCreatureType(
  creatureTypes?: Array<{ type: string } | string>
): string | undefined {
  if (!creatureTypes || creatureTypes.length === 0) return undefined;

  const first = creatureTypes[0];
  if (typeof first === 'string') return first;
  if (first && typeof first === 'object' && 'type' in first) return first.type;
  return undefined;
}

/**
 * Parse innate spellcasting from 5etools additionalSpells array.
 * The structure varies but typically includes:
 *   { innate: { daily: { "1": ["spell"] }, "1e": ["spell"] }, ability: "cha" }
 *   { known: { "1": ["spell"] }, ability: "int" }
 */
function parseInnateSpellcasting(
  additionalSpells?: unknown[]
): NormalizedRace['innateSpellcasting'] | undefined {
  if (!additionalSpells || additionalSpells.length === 0) return undefined;

  const result: NonNullable<NormalizedRace['innateSpellcasting']> = [];

  for (const spellBlock of additionalSpells) {
    if (!spellBlock || typeof spellBlock !== 'object') continue;
    const block = spellBlock as Record<string, unknown>;
    const ability = typeof block['ability'] === 'string' ? block['ability'] : undefined;

    // Parse "innate" spells
    if (block['innate'] && typeof block['innate'] === 'object') {
      const innate = block['innate'] as Record<string, unknown>;
      for (const [freqKey, spells] of Object.entries(innate)) {
        if (!Array.isArray(spells)) continue;
        for (const spell of spells) {
          const spellName = typeof spell === 'string' ? spell : (spell as Record<string, unknown>)?.['name'] as string | undefined;
          if (!spellName) continue;

          // freqKey like "daily" contains sub-keys, or direct "1e", "2e", etc.
          if (freqKey === 'daily' && typeof spell === 'object') continue; // handled differently
          result.push({
            name: spellName,
            ability,
            atWill: freqKey === '0' || freqKey === 'rest' || freqKey === 'will',
            dailyUses: /^\d+e?$/.test(freqKey) ? parseInt(freqKey, 10) : undefined,
          });
        }
      }

      // Handle nested daily: { "1": [...], "2": [...] }
      if (innate['daily'] && typeof innate['daily'] === 'object') {
        const daily = innate['daily'] as Record<string, unknown>;
        for (const [usesKey, spells] of Object.entries(daily)) {
          if (!Array.isArray(spells)) continue;
          const uses = parseInt(usesKey, 10);
          for (const spell of spells) {
            const spellName = typeof spell === 'string' ? spell : (spell as Record<string, unknown>)?.['name'] as string | undefined;
            if (!spellName) continue;
            result.push({
              name: spellName,
              ability,
              dailyUses: isNaN(uses) ? undefined : uses,
            });
          }
        }
      }
    }

    // Parse "known" spells (level-keyed)
    if (block['known'] && typeof block['known'] === 'object') {
      const known = block['known'] as Record<string, unknown>;
      for (const [levelKey, spells] of Object.entries(known)) {
        if (!Array.isArray(spells)) continue;
        const level = parseInt(levelKey, 10);
        for (const spell of spells) {
          const spellName = typeof spell === 'string' ? spell : (spell as Record<string, unknown>)?.['name'] as string | undefined;
          if (!spellName) continue;
          result.push({
            name: spellName,
            level: isNaN(level) ? undefined : level,
            ability,
          });
        }
      }
    }
  }

  return result.length > 0 ? result : undefined;
}

/**
 * Parse subraces from 5etools subraces array.
 * Each subrace is a race-like object with name, source, ability, entries, etc.
 */
function parseSubraces(
  subraces?: unknown[]
): NormalizedRace['subraces'] | undefined {
  if (!subraces || subraces.length === 0) return undefined;

  const result: NonNullable<NormalizedRace['subraces']> = [];

  for (const sub of subraces) {
    if (!sub || typeof sub !== 'object') continue;
    const s = sub as Record<string, unknown>;

    const name = typeof s['name'] === 'string' ? s['name'] : 'Unknown';
    const source = typeof s['source'] === 'string' ? s['source'] : 'Unknown';

    // Ability bonuses
    const abilityBonuses = parseAbilityBonuses(
      Array.isArray(s['ability']) ? s['ability'] as Array<Record<string, number | unknown>> : undefined
    );

    // Traits from entries
    const entries = Array.isArray(s['entries']) ? s['entries'] as unknown[] : undefined;
    const traits = entries
      ? parseTraits(entries).map(t => ({ name: t.name, text: t.text, entries: undefined as unknown[] | undefined }))
      : undefined;
    // Attach raw entries to each trait where available
    if (traits && entries) {
      for (const trait of traits) {
        const match = entries.find(e => {
          if (typeof e === 'object' && e !== null) {
            const obj = e as Record<string, unknown>;
            return obj['name'] === trait.name;
          }
          return false;
        });
        if (match && typeof match === 'object') {
          const matchObj = match as Record<string, unknown>;
          trait.entries = Array.isArray(matchObj['entries']) ? matchObj['entries'] as unknown[] : undefined;
        }
      }
    }

    // Skill proficiencies
    const skillProfsRaw = Array.isArray(s['skillProficiencies'])
      ? s['skillProficiencies'] as Array<Record<string, boolean | { choose?: { from?: string[]; count?: number } }>>
      : undefined;
    const skillParsed = parseSkillProficiencies(skillProfsRaw);

    // Damage resistances
    const resistRaw = Array.isArray(s['resist'])
      ? s['resist'] as Array<string | { resist: string[]; note?: string; cond?: boolean }>
      : undefined;
    const damageResistances = parseDamageResistances(resistRaw);

    // Innate spellcasting
    const addSpellsRaw = Array.isArray(s['additionalSpells']) ? s['additionalSpells'] as unknown[] : undefined;
    const innateSpellcasting = parseInnateSpellcasting(addSpellsRaw);

    result.push({
      name,
      source,
      abilityBonuses,
      traits: traits && traits.length > 0 ? traits : undefined,
      skillProficiencies: skillParsed?.fixed,
      damageResistances,
      innateSpellcasting,
    });
  }

  return result.length > 0 ? result : undefined;
}

// ── Main parser ─────────────────────────────────────────────────────────────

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

  // Parse skill proficiencies (fixed and choices)
  const skillParsed = parseSkillProficiencies(race.skillProficiencies);

  // Build the enriched result
  const result: NormalizedRace = {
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

  // Enriched optional fields — only set when present
  if (skillParsed?.fixed) result.skillProficiencies = skillParsed.fixed;
  if (skillParsed?.choices) result.skillProficiencyChoices = skillParsed.choices;

  const weaponProfs = parseWeaponProficiencies(race.weaponProficiencies);
  if (weaponProfs) result.weaponProficiencies = weaponProfs;

  const toolProfs = parseToolProficiencies(race.toolProficiencies);
  if (toolProfs) result.toolProficiencies = toolProfs;

  const dmgResist = parseDamageResistances(race.resist);
  if (dmgResist) result.damageResistances = dmgResist;

  const dmgImmune = parseDamageImmunities(race.immune);
  if (dmgImmune) result.damageImmunities = dmgImmune;

  if (race.conditionImmune && race.conditionImmune.length > 0) {
    result.conditionImmunities = race.conditionImmune;
  }

  const creatureType = parseCreatureType(race.creatureTypes);
  if (creatureType) result.creatureType = creatureType;

  const innateSpells = parseInnateSpellcasting(race.additionalSpells);
  if (innateSpells) result.innateSpellcasting = innateSpells;

  const subraces = parseSubraces(race.subraces);
  if (subraces) result.subraces = subraces;

  // Store raw entries for downstream consumers (WS-3)
  if (race.entries && race.entries.length > 0) {
    result.entriesJson = race.entries;
  }

  return result;
}
