import type { FivetoolsSpellSourceData } from './types.js';

/**
 * Build a map of spell key → class names[] from 5etools sources.json data.
 *
 * The sources.json (spells/sources.json in 5etools-mirror) has structure:
 * {
 *   "spell": {
 *     "Fireball": {
 *       "PHB": {
 *         "Sorcerer": ["Fireball"],
 *         "Wizard": ["Fireball"]
 *       }
 *     }
 *   }
 * }
 *
 * We output a Map keyed by "spellname||source" → string[] of class names.
 *
 * Note: The actual sources.json format varies between 5etools versions.
 * This parser handles both the older "fromClassList" format and the direct source→class format.
 */
export function buildSpellClassMap(sourcesData: FivetoolsSpellSourceData): Map<string, string[]> {
  const result = new Map<string, string[]>();

  if (!sourcesData.spell) return result;

  for (const [spellName, spellEntry] of Object.entries(sourcesData.spell)) {
    if (!spellEntry || typeof spellEntry !== 'object') continue;

    // spellEntry can be:
    // 1. { PHB: { Wizard: [...], Sorcerer: [...] } }  (source → class → list)
    // 2. { fromClassList: { Wizard: { PHB: [...] } } } (legacy)

    for (const [source, sourceVal] of Object.entries(spellEntry as Record<string, unknown>)) {
      if (source === 'fromClassList' || source === 'fromSubclass') {
        // Legacy format: { fromClassList: { ClassName: { source: [...] } } }
        if (sourceVal && typeof sourceVal === 'object') {
          for (const [className, classVal] of Object.entries(sourceVal as Record<string, unknown>)) {
            if (classVal && typeof classVal === 'object') {
              // classVal: { PHB: [...], XGE: [...] }
              for (const [spellSource] of Object.entries(classVal as Record<string, unknown>)) {
                const key = makeKey(spellName, spellSource);
                addToMap(result, key, className);
              }
            }
          }
        }
        continue;
      }

      // Direct format: source → { ClassName: [...] }
      if (sourceVal && typeof sourceVal === 'object') {
        for (const [className] of Object.entries(sourceVal as Record<string, unknown>)) {
          const key = makeKey(spellName, source);
          addToMap(result, key, className);
        }
      }
    }
  }

  return result;
}

function makeKey(spellName: string, source: string): string {
  return `${spellName.toLowerCase()}||${source.toLowerCase()}`;
}

function addToMap(map: Map<string, string[]>, key: string, className: string): void {
  const existing = map.get(key);
  if (existing) {
    if (!existing.includes(className)) {
      existing.push(className);
    }
  } else {
    map.set(key, [className]);
  }
}
