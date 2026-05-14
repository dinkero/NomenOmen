import type { FivetoolsOptionalFeature } from './types.js';
import type { NormalizedOptionalFeature } from './normalized-types.js';
import { entriesToText } from './entries.js';
import { isSrdContent } from './source-registry.js';

/**
 * Parse prerequisites from the optional feature's prerequisite array.
 * Uses the same format as feat prerequisites.
 */
function parsePrerequisites(prereqs?: Array<Record<string, unknown>>): string[] | undefined {
  if (!prereqs || prereqs.length === 0) return undefined;
  const result: string[] = [];

  for (const prereq of prereqs) {
    const parts: string[] = [];

    for (const [key, val] of Object.entries(prereq)) {
      switch (key) {
        case 'level': {
          if (typeof val === 'number') {
            parts.push(`${val}th level`);
          } else if (val && typeof val === 'object') {
            const levelObj = val as Record<string, unknown>;
            const level = levelObj['level'] as number | undefined;
            const cls = levelObj['class'] as Record<string, unknown> | undefined;
            const className = cls ? (cls['name'] as string | undefined) : undefined;
            if (level !== undefined) {
              parts.push(className ? `${level}th level ${className}` : `${level}th level`);
            }
          }
          break;
        }
        case 'pact': {
          if (typeof val === 'string') {
            parts.push(`Pact of the ${val.charAt(0).toUpperCase() + val.slice(1)}`);
          }
          break;
        }
        case 'patron': {
          if (typeof val === 'string') {
            parts.push(`${val} patron`);
          }
          break;
        }
        case 'spellcasting':
        case 'spellcasting2020': {
          if (val === true) parts.push('Spellcasting or Pact Magic feature');
          break;
        }
        case 'feature': {
          if (Array.isArray(val)) {
            parts.push((val as string[]).join(' or ') + ' feature');
          } else if (typeof val === 'string') {
            parts.push(`${val} feature`);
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
          break;
      }
    }

    if (parts.length > 0) {
      result.push(parts.join(', '));
    }
  }

  return result.length > 0 ? result : undefined;
}

export function parseOptionalFeature(feature: FivetoolsOptionalFeature): NormalizedOptionalFeature {
  const entries = (feature.entries ?? []) as unknown[];
  const description = entriesToText(entries);

  return {
    name: feature.name,
    source: feature.source ?? 'Unknown',
    featureTypes: feature.featureType ?? [],
    prerequisites: parsePrerequisites(feature.prerequisite),
    description,
    isSrd: isSrdContent(feature),
  };
}
