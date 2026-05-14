import type { FivetoolsFeat } from './types.js';
import type { NormalizedFeat } from './normalized-types.js';
import { entriesToText } from './entries.js';
import { isSrdContent } from './source-registry.js';

/**
 * Parse the complex prerequisite array used by 5etools feats.
 * Each array element can contain:
 *   - { ability: [{ str: 13 }] }            → "Strength 13"
 *   - { level: { level: 4 } }               → "4th level"
 *   - { proficiency: [{ armor: "medium" }]} → "Proficiency with medium armor"
 *   - { spellcasting: true }                → "Spellcasting feature"
 *   - { feature: ["Extra Attack"] }         → "Extra Attack feature"
 *   - { item: ["Pact of the Blade"] }       → "Pact of the Blade"
 *   - { race: [{ name: "Elf" }] }           → "Elf"
 *   - { background: [{ name: "Acolyte" }] } → "Acolyte background"
 *   - { other: "some text" }                → "some text"
 */
function parsePrerequisites(prereqs?: Array<Record<string, unknown>>): string[] | undefined {
  if (!prereqs || prereqs.length === 0) return undefined;

  const result: string[] = [];

  for (const prereq of prereqs) {
    const parts: string[] = [];

    for (const [key, val] of Object.entries(prereq)) {
      switch (key) {
        case 'ability': {
          // [{ str: 13 }, { dex: 13 }] → "Strength 13 or Dexterity 13"
          if (Array.isArray(val)) {
            const abilityParts: string[] = [];
            for (const abilityEntry of val as Array<Record<string, number>>) {
              for (const [abilityKey, score] of Object.entries(abilityEntry)) {
                const abilityName = ABILITY_NAMES[abilityKey.toLowerCase()] ?? abilityKey;
                abilityParts.push(`${abilityName} ${score}`);
              }
            }
            parts.push(abilityParts.join(' or '));
          }
          break;
        }

        case 'level': {
          if (typeof val === 'number') {
            parts.push(`${ordinal(val)} level`);
          } else if (val && typeof val === 'object') {
            const levelObj = val as Record<string, unknown>;
            const level = levelObj['level'] as number | undefined ?? levelObj['exact'] as number | undefined;
            if (level !== undefined) {
              const cls = levelObj['class'] as Record<string, unknown> | undefined;
              const className = cls ? (cls['name'] as string | undefined) : undefined;
              if (className) {
                parts.push(`${ordinal(level)} level ${className}`);
              } else {
                parts.push(`${ordinal(level)} level`);
              }
            }
          }
          break;
        }

        case 'proficiency': {
          if (Array.isArray(val)) {
            for (const profEntry of val as Array<Record<string, unknown>>) {
              const armorKey = profEntry['armor'] as string | undefined;
              const weaponKey = profEntry['weapon'] as string | undefined;
              if (armorKey) parts.push(`Proficiency with ${armorKey} armor`);
              if (weaponKey) parts.push(`Proficiency with ${weaponKey} weapons`);
            }
          }
          break;
        }

        case 'spellcasting': {
          if (val === true) {
            parts.push('Spellcasting or Pact Magic feature');
          }
          break;
        }

        case 'spellcasting2020': {
          if (val === true) {
            parts.push('Spellcasting or Pact Magic feature');
          }
          break;
        }

        case 'feature': {
          if (Array.isArray(val)) {
            for (const feat of val as string[]) {
              parts.push(`${feat} feature`);
            }
          } else if (typeof val === 'string') {
            parts.push(`${val} feature`);
          }
          break;
        }

        case 'item': {
          if (Array.isArray(val)) {
            parts.push((val as string[]).join(' or '));
          }
          break;
        }

        case 'race': {
          if (Array.isArray(val)) {
            const raceParts: string[] = [];
            for (const raceEntry of val as Array<Record<string, unknown>>) {
              const raceName = raceEntry['name'] as string | undefined;
              const subrace = raceEntry['subrace'] as string | undefined;
              if (raceName) {
                raceParts.push(subrace ? `${raceName} (${subrace})` : raceName);
              }
            }
            if (raceParts.length > 0) parts.push(raceParts.join(' or '));
          }
          break;
        }

        case 'background': {
          if (Array.isArray(val)) {
            const bgParts: string[] = [];
            for (const bgEntry of val as Array<Record<string, unknown>>) {
              const bgName = bgEntry['name'] as string | undefined;
              if (bgName) bgParts.push(`${bgName} background`);
            }
            if (bgParts.length > 0) parts.push(bgParts.join(' or '));
          }
          break;
        }

        case 'other':
        case 'otherSummary': {
          if (typeof val === 'string') {
            parts.push(val);
          } else if (val && typeof val === 'object') {
            const summary = (val as Record<string, unknown>)['entry'] as string | undefined;
            if (summary) parts.push(summary);
          }
          break;
        }

        case 'psionics': {
          if (val === true) parts.push('Psionic Talent feature');
          break;
        }

        case 'class': {
          if (Array.isArray(val)) {
            for (const classEntry of val as Array<Record<string, unknown>>) {
              const className = classEntry['name'] as string | undefined;
              if (className) parts.push(`${className} class`);
            }
          }
          break;
        }

        default:
          // Unknown prerequisite type — skip
          break;
      }
    }

    if (parts.length > 0) {
      result.push(parts.join(', '));
    }
  }

  return result.length > 0 ? result : undefined;
}

/**
 * Parse ability score increases from the feat's ability array.
 * Format: [{ str: 1 }, { con: 1 }] or [{ choose: { from: [...], amount: 1 } }]
 */
function parseAbilityScoreIncrease(
  ability?: Array<Record<string, number>>
): Record<string, number> | undefined {
  if (!ability || ability.length === 0) return undefined;
  const result: Record<string, number> = {};

  for (const entry of ability) {
    for (const [key, val] of Object.entries(entry)) {
      if (key === 'choose') continue;
      if (typeof val === 'number') {
        result[key] = val;
      }
    }
  }

  return Object.keys(result).length > 0 ? result : undefined;
}

/**
 * Parse skill proficiencies from the feat's skillProficiencies array.
 */
function parseSkillProficiencies(
  skillProfs?: Array<Record<string, boolean>>
): string[] | undefined {
  if (!skillProfs || skillProfs.length === 0) return undefined;
  const skills: string[] = [];

  for (const entry of skillProfs) {
    for (const [key, val] of Object.entries(entry)) {
      if (key === 'choose') {
        skills.push('One skill of your choice');
      } else if (val === true) {
        skills.push(key.charAt(0).toUpperCase() + key.slice(1));
      }
    }
  }

  return skills.length > 0 ? skills : undefined;
}

const ABILITY_NAMES: Record<string, string> = {
  str: 'Strength', dex: 'Dexterity', con: 'Constitution',
  int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma',
};

function ordinal(n: number): string {
  const suffix = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (suffix[(v - 20) % 10] ?? suffix[v] ?? suffix[0] ?? 'th');
}

export function parseFeat(feat: FivetoolsFeat): NormalizedFeat {
  const entries = (feat.entries ?? []) as unknown[];
  const description = entriesToText(entries);

  return {
    name: feat.name,
    source: feat.source ?? 'Unknown',
    prerequisites: parsePrerequisites(feat.prerequisite),
    abilityScoreIncrease: parseAbilityScoreIncrease(feat.ability),
    skillProficiencies: parseSkillProficiencies(feat.skillProficiencies),
    description,
    isSrd: isSrdContent(feat),
  };
}
