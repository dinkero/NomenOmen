import type { FivetoolsBackground } from './types.js';
import type { NormalizedBackground } from './normalized-types.js';
import { entriesToText } from './entries.js';
import { isSrdContent } from './source-registry.js';

/**
 * Parse skill proficiencies from 5etools background skillProficiencies array.
 * Format: [{ athletics: true, acrobatics: true }, { choose: { from: [...] } }]
 */
function parseSkillProficiencies(
  skillProfs?: Array<Record<string, boolean | { choose?: unknown }>>
): string[] | undefined {
  if (!skillProfs || skillProfs.length === 0) return undefined;
  const skills: string[] = [];

  for (const entry of skillProfs) {
    for (const [key, val] of Object.entries(entry)) {
      if (key === 'choose') {
        // "choose one of the following" — skip or note
        skills.push('One skill of your choice');
      } else if (val === true) {
        skills.push(key.charAt(0).toUpperCase() + key.slice(1));
      }
    }
  }

  return skills.length > 0 ? skills : undefined;
}

/**
 * Parse language proficiencies from 5etools languageProficiencies array.
 */
function parseLanguageProficiencies(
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
 * Parse tool proficiencies from 5etools toolProficiencies array.
 */
function parseToolProficiencies(
  toolProfs?: Array<Record<string, boolean>>
): string[] | undefined {
  if (!toolProfs || toolProfs.length === 0) return undefined;
  const tools: string[] = [];

  for (const entry of toolProfs) {
    for (const [key, val] of Object.entries(entry)) {
      if (key === 'anyArtisansTool' || key === 'any') {
        tools.push("One artisan's tool of your choice");
      } else if (val === true) {
        tools.push(key.charAt(0).toUpperCase() + key.slice(1));
      }
    }
  }

  return tools.length > 0 ? tools : undefined;
}

export function parseBackground(bg: FivetoolsBackground): NormalizedBackground {
  const entries = (bg.entries ?? []) as unknown[];
  const description = entriesToText(entries);

  return {
    name: bg.name,
    source: bg.source ?? 'Unknown',
    skillProficiencies: parseSkillProficiencies(bg.skillProficiencies),
    languageProficiencies: parseLanguageProficiencies(bg.languageProficiencies),
    toolProficiencies: parseToolProficiencies(bg.toolProficiencies),
    description,
    isSrd: isSrdContent(bg),
  };
}
