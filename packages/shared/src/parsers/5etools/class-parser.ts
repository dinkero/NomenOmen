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

// ── New extraction helpers (Phase A.2) ──────────────────────────────────────

/**
 * Parse optionalfeatureProgression from 5etools format.
 * Each entry: { featureType: "EI", progression: { "2": 2, "5": 3, ... } }
 * or: { featureType: "EI", progression: { "*": 1 } } (per-level)
 */
function parseOptionalFeatureProgression(
  ofp?: unknown[]
): NormalizedClass['optionalfeatureProgression'] | undefined {
  if (!ofp || ofp.length === 0) return undefined;

  const result: NonNullable<NormalizedClass['optionalfeatureProgression']> = [];

  for (const entry of ofp) {
    if (!entry || typeof entry !== 'object') continue;
    const e = entry as Record<string, unknown>;
    const featureType = typeof e['featureType'] === 'string' ? e['featureType'] : undefined;
    if (!featureType) continue;

    const progression: Record<string, number> = {};
    const progRaw = e['progression'];
    if (progRaw && typeof progRaw === 'object' && !Array.isArray(progRaw)) {
      for (const [key, val] of Object.entries(progRaw as Record<string, unknown>)) {
        if (typeof val === 'number') {
          progression[key] = val;
        }
      }
    }

    result.push({ featureType, progression });
  }

  return result.length > 0 ? result : undefined;
}

/**
 * Parse classTableGroups from 5etools format.
 * Each group: { title?: "...", colLabels: [...], rows: [[...], ...] }
 */
function parseClassTableGroups(
  ctg?: unknown[]
): NormalizedClass['classTableGroups'] | undefined {
  if (!ctg || ctg.length === 0) return undefined;

  const result: NonNullable<NormalizedClass['classTableGroups']> = [];

  for (const group of ctg) {
    if (!group || typeof group !== 'object') continue;
    const g = group as Record<string, unknown>;

    const title = typeof g['title'] === 'string' ? g['title'] : undefined;
    const colLabels = Array.isArray(g['colLabels'])
      ? (g['colLabels'] as unknown[]).map(l => String(l))
      : [];
    const rowsRaw = Array.isArray(g['rows']) ? g['rows'] as unknown[][] : [];
    const rows: (string | number)[][] = rowsRaw.map(row =>
      Array.isArray(row)
        ? row.map(cell => {
            if (typeof cell === 'number') return cell;
            if (typeof cell === 'string') return cell;
            // Some cells are objects like { type: "dice", ... } — stringify them
            if (cell && typeof cell === 'object') {
              const c = cell as Record<string, unknown>;
              if (c['type'] === 'dice' && typeof c['toRoll'] === 'object') {
                // Format as "XdY"
                const rolls = c['toRoll'] as Array<Record<string, unknown>> | undefined;
                if (Array.isArray(rolls) && rolls.length > 0) {
                  const die = rolls[0];
                  if (die) return `${die['number'] ?? 1}d${die['faces'] ?? '?'}`;
                }
              }
              return String(c['value'] ?? JSON.stringify(cell));
            }
            return String(cell);
          })
        : []
    );

    if (colLabels.length > 0) {
      result.push({ title, colLabels, rows });
    }
  }

  return result.length > 0 ? result : undefined;
}

/**
 * Parse multiclassing requirements and proficiencies gained from 5etools format.
 * Format: { requirements: { or: [{ str: 13, cha: 13 }] }, proficienciesGained: { armor: [...], ... } }
 * Or simpler: { requirements: { str: 13 }, proficienciesGained: { ... } }
 */
function parseMulticlassing(
  mc?: unknown
): NormalizedClass['multiclassing'] | undefined {
  if (!mc || typeof mc !== 'object') return undefined;
  const raw = mc as Record<string, unknown>;

  const result: NonNullable<NormalizedClass['multiclassing']> = {};

  // Parse requirements
  const reqRaw = raw['requirements'];
  if (reqRaw && typeof reqRaw === 'object') {
    const reqs: Record<string, number> = {};
    const reqObj = reqRaw as Record<string, unknown>;

    // Direct requirements: { str: 13 }
    const abilityNames = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
    for (const [key, val] of Object.entries(reqObj)) {
      if (abilityNames.includes(key) && typeof val === 'number') {
        reqs[key] = val;
      }
    }

    // Or-requirements: { or: [{ str: 13, cha: 13 }] }
    if (Array.isArray(reqObj['or'])) {
      for (const orEntry of reqObj['or']) {
        if (orEntry && typeof orEntry === 'object') {
          for (const [key, val] of Object.entries(orEntry as Record<string, unknown>)) {
            if (abilityNames.includes(key) && typeof val === 'number') {
              reqs[key] = val;
            }
          }
        }
      }
    }

    if (Object.keys(reqs).length > 0) {
      result.requirements = reqs;
    }
  }

  // Parse proficiencies gained
  const profRaw = raw['proficienciesGained'];
  if (profRaw && typeof profRaw === 'object') {
    const p = profRaw as Record<string, unknown>;
    const gained: NonNullable<NormalizedClass['multiclassing']>['proficienciesGained'] = {};

    if (Array.isArray(p['armor']) && p['armor'].length > 0) {
      gained.armor = p['armor'].map(String);
    }
    if (Array.isArray(p['weapons']) && p['weapons'].length > 0) {
      gained.weapons = p['weapons'].map(String);
    }
    if (Array.isArray(p['tools']) && p['tools'].length > 0) {
      gained.tools = p['tools'].map(String);
    }
    if (p['skills'] && typeof p['skills'] === 'object') {
      const sk = p['skills'] as Record<string, unknown>;
      const chooseObj = sk['choose'] as Record<string, unknown> | undefined;
      const from = Array.isArray(chooseObj?.['from'])
        ? (chooseObj['from'] as string[])
        : Array.isArray(sk['from'])
          ? (sk['from'] as string[])
          : [];
      const count = typeof chooseObj?.['count'] === 'number'
        ? chooseObj['count']
        : typeof sk['count'] === 'number'
          ? sk['count']
          : 1;
      if (from.length > 0) {
        gained.skills = { from, count };
      }
    }

    if (Object.keys(gained).length > 0) {
      result.proficienciesGained = gained;
    }
  }

  return Object.keys(result).length > 0 ? result : undefined;
}

/**
 * Parse starting equipment from 5etools format.
 * Format varies: { additionalFromBackground: true, default: [...], goldAlternative: "...", entries?: [...] }
 */
function parseStartingEquipment(
  se?: unknown
): NormalizedClass['startingEquipment'] | undefined {
  if (!se || typeof se !== 'object') return undefined;
  const raw = se as Record<string, unknown>;

  const result: NonNullable<NormalizedClass['startingEquipment']> = {};

  if (Array.isArray(raw['default']) && raw['default'].length > 0) {
    result.default = raw['default'].map(String);
  }
  if (typeof raw['goldAlternative'] === 'string') {
    result.goldAlternative = raw['goldAlternative'];
  }
  if (Array.isArray(raw['entries']) && raw['entries'].length > 0) {
    result.entries = raw['entries'] as unknown[];
  }

  return Object.keys(result).length > 0 ? result : undefined;
}

// ── Main parsers ────────────────────────────────────────────────────────────

export function parseClass(cls: FivetoolsClass): NormalizedClass {
  const featureRefs = parseClassFeatures(cls.classFeatures);

  // Build features array from feature references
  // Since we don't have the actual feature text here (it's in separate classFeature files),
  // we produce a list of {level, name, text: ''} entries as placeholders.
  // The server's content ingestion pipeline will populate text from classFeature data.
  const features: NormalizedClass['features'] = featureRefs.map((ref) => ({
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

  // Build base result
  const result: NormalizedClass = {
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

  // ── Enriched fields (Phase A.2) ─────────────────────────────────────────

  const ofp = parseOptionalFeatureProgression(cls.optionalfeatureProgression);
  if (ofp) result.optionalfeatureProgression = ofp;

  const ctg = parseClassTableGroups(cls.classTableGroups);
  if (ctg) result.classTableGroups = ctg;

  const mc = parseMulticlassing(cls.multiclassing);
  if (mc) result.multiclassing = mc;

  const se = parseStartingEquipment(cls.startingEquipment);
  if (se) result.startingEquipment = se;

  if (cls.cantripProgression && cls.cantripProgression.length > 0) {
    result.cantripProgression = cls.cantripProgression;
  }

  if (cls.spellsKnownProgression && cls.spellsKnownProgression.length > 0) {
    result.spellsKnownProgression = cls.spellsKnownProgression;
  }

  if (cls.subclassTitle) {
    result.subclassTitle = cls.subclassTitle;
  }

  return result;
}

export function parseSubclass(subclass: FivetoolsSubclass): NormalizedSubclass {
  // Subclass features are typically stored in separate subclassFeature files.
  // Build placeholder entries.
  const featureRefs = (subclass.subclassFeatures ?? []) as Array<string | unknown>;
  const features: NormalizedSubclass['features'] = [];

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
