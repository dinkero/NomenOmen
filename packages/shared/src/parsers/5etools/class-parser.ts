import type { FivetoolsClass, FivetoolsSubclass } from './types.js';
import type { NormalizedClass, NormalizedSubclass } from './normalized-types.js';
import { entriesToText } from './entries.js';
import { isSrdContent } from './source-registry.js';

function parseClassFeatures(
  classFeatures?: Array<string | { classFeature: string; gainSubclassFeature?: boolean }>
): string[] {
  if (!classFeatures) return [];
  const result: string[] = [];
  for (const f of classFeatures) {
    if (typeof f === 'string') {
      result.push(f);
    } else {
      result.push(f.classFeature);
    }
  }
  return result;
}

/**
 * Parse a class feature string like "Action Surge|Fighter|PHB|2" into level.
 * Format: "name|className|source|level[|optionalExtra]"
 */
function extractLevelFromFeatureRef(featureRef: string): number {
  const parts = featureRef.split('|');
  const levelPart = parts[3];
  if (levelPart) {
    const level = parseInt(levelPart, 10);
    if (!isNaN(level)) return level;
  }
  return 1;
}

function extractNameFromFeatureRef(featureRef: string): string {
  return featureRef.split('|')[0] ?? featureRef;
}

export function parseClass(cls: FivetoolsClass): NormalizedClass {
  const featureRefs = parseClassFeatures(cls.classFeatures);

  // Build features array from feature references
  // Since we don't have the actual feature text here (it's in separate classFeature files),
  // we produce a list of {level, name, text: ''} entries as placeholders.
  // The server's content ingestion pipeline will populate text from classFeature data.
  const features: Array<{ level: number; name: string; text: string }> = featureRefs.map((ref) => ({
    level: extractLevelFromFeatureRef(ref),
    name: extractNameFromFeatureRef(ref),
    text: '',
  }));

  // Sort by level
  features.sort((a, b) => a.level - b.level);

  // Saving throws from proficiency list
  const abilityNames = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
  const savingThrows = cls.proficiency?.filter(p => abilityNames.includes(p.toLowerCase()));

  // Skill choices
  const skillChoicesRaw = cls.startingProficiencies?.skills;
  let skillChoices: { from: string[]; count: number } | undefined;
  if (skillChoicesRaw) {
    const from = skillChoicesRaw.choose?.from ?? skillChoicesRaw.from ?? [];
    const count = skillChoicesRaw.choose?.count ?? 2;
    skillChoices = { from, count };
  }

  return {
    name: cls.name,
    source: cls.source ?? 'Unknown',
    hitDie: cls.hd?.faces ?? 8,
    spellcastingAbility: cls.spellcastingAbility,
    casterProgression: cls.casterProgression,
    savingThrows: savingThrows && savingThrows.length > 0 ? savingThrows : undefined,
    armorProficiencies: cls.startingProficiencies?.armor && cls.startingProficiencies.armor.length > 0
      ? cls.startingProficiencies.armor
      : undefined,
    weaponProficiencies: cls.startingProficiencies?.weapons && cls.startingProficiencies.weapons.length > 0
      ? cls.startingProficiencies.weapons
      : undefined,
    toolProficiencies: cls.startingProficiencies?.tools && cls.startingProficiencies.tools.length > 0
      ? cls.startingProficiencies.tools
      : undefined,
    skillChoices,
    features,
    isSrd: isSrdContent(cls),
  };
}

export function parseSubclass(subclass: FivetoolsSubclass): NormalizedSubclass {
  // Subclass features are typically stored in separate subclassFeature files.
  // Build placeholder entries.
  const featureRefs = (subclass.subclassFeatures ?? []) as Array<string | unknown>;
  const features: Array<{ level: number; name: string; text: string }> = [];

  for (const ref of featureRefs) {
    if (typeof ref === 'string') {
      // Format: "name|className|subclassShortName|source|level"
      const parts = ref.split('|');
      const name = parts[0] ?? ref;
      const levelPart = parts[4];
      const level = levelPart ? parseInt(levelPart, 10) : 1;
      features.push({ level: isNaN(level) ? 1 : level, name, text: '' });
    }
  }

  features.sort((a, b) => a.level - b.level);

  return {
    name: subclass.name,
    shortName: subclass.shortName,
    source: subclass.source ?? 'Unknown',
    className: subclass.className,
    classSource: subclass.classSource ?? 'PHB',
    features,
    isSrd: isSrdContent(subclass),
  };
}

// Re-export for use in other parsers
export { entriesToText };
