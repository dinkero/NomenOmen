import type { FivetoolsSpell } from './types.js';
import type { NormalizedSpell } from './normalized-types.js';
import { entriesToText } from './entries.js';
import { isSrdContent } from './source-registry.js';

// School abbreviation → full name
const SCHOOL_MAP: Record<string, string> = {
  A: 'Abjuration',
  C: 'Conjuration',
  D: 'Divination',
  E: 'Enchantment',
  V: 'Evocation',
  I: 'Illusion',
  N: 'Necromancy',
  T: 'Transmutation',
  // Also accept full names
  abjuration: 'Abjuration',
  conjuration: 'Conjuration',
  divination: 'Divination',
  enchantment: 'Enchantment',
  evocation: 'Evocation',
  illusion: 'Illusion',
  necromancy: 'Necromancy',
  transmutation: 'Transmutation',
};

function parseSchool(school?: string): string {
  if (!school) return 'Unknown';
  return SCHOOL_MAP[school] ?? SCHOOL_MAP[school.toLowerCase()] ?? school;
}

function parseCastingTime(time?: Array<{ number: number; unit: string }>): string {
  if (!time || time.length === 0) return 'Unknown';
  const t = time[0];
  if (!t) return 'Unknown';

  const n = t.number;
  const unit = t.unit.toLowerCase();

  switch (unit) {
    case 'action':
      return n === 1 ? '1 action' : `${n} actions`;
    case 'bonus':
    case 'bonusaction':
    case 'bonus action':
      return n === 1 ? '1 bonus action' : `${n} bonus actions`;
    case 'reaction':
      return '1 reaction';
    case 'minute':
      return n === 1 ? '1 minute' : `${n} minutes`;
    case 'hour':
      return n === 1 ? '1 hour' : `${n} hours`;
    case 'day':
      return n === 1 ? '1 day' : `${n} days`;
    case 'special':
      return 'Special';
    default:
      return `${n} ${t.unit}`;
  }
}

function parseRange(range?: { type: string; distance?: { type: string; amount?: number } }): string {
  if (!range) return 'Unknown';

  const type = range.type?.toLowerCase() ?? '';

  switch (type) {
    case 'self':
      // "Self" with no distance is just "Self"
      // With distance, it describes a radius/area emanating from self
      if (range.distance) {
        const dist = range.distance;
        const amount = dist.amount ?? 0;
        const distType = dist.type?.toLowerCase() ?? '';
        // 5etools uses distance.type to describe the unit (feet/miles) for point distances,
        // but for self-area, distance is just the size. Format: "Self (X-foot radius)"
        if (distType === 'feet') return `Self (${amount}-foot radius)`;
        if (distType === 'miles') return `Self (${amount}-mile radius)`;
        return `Self (${amount} ${dist.type})`;
      }
      return 'Self';
    case 'touch':
      return 'Touch';
    case 'sight':
      return 'Sight';
    case 'unlimited':
      return 'Unlimited';
    case 'special':
      return 'Special';
    case 'point': {
      const dist = range.distance;
      if (!dist) return 'Unknown';
      const distType = dist.type?.toLowerCase() ?? '';
      if (distType === 'feet') return `${dist.amount ?? 0} feet`;
      if (distType === 'miles') return dist.amount === 1 ? '1 mile' : `${dist.amount ?? 0} miles`;
      return `${dist.amount ?? 0} ${dist.type}`;
    }
    case 'line':
    case 'cone':
    case 'cube':
    case 'sphere':
    case 'hemisphere':
    case 'cylinder': {
      const dist = range.distance;
      if (!dist) return `Self (${type})`;
      return `Self (${dist.amount ?? 0}-foot ${type})`;
    }
    case 'radius': {
      const dist = range.distance;
      if (!dist) return 'Self (radius)';
      const distType = dist.type?.toLowerCase() ?? 'feet';
      if (distType === 'feet') return `Self (${dist.amount ?? 0}-foot radius)`;
      return `Self (${dist.amount ?? 0} ${dist.type} radius)`;
    }
    default: {
      const dist = range.distance;
      if (dist) {
        const distType = dist.type?.toLowerCase() ?? '';
        if (distType === 'feet') return `${dist.amount ?? 0} feet`;
        if (distType === 'miles') return dist.amount === 1 ? '1 mile' : `${dist.amount ?? 0} miles`;
        return `${dist.amount ?? 0} ${dist.type}`;
      }
      return type ? type.charAt(0).toUpperCase() + type.slice(1) : 'Unknown';
    }
  }
}

function parseComponents(components?: {
  v?: boolean;
  s?: boolean;
  m?: string | { text?: string; cost?: number; consume?: boolean };
}): string {
  if (!components) return '';

  const parts: string[] = [];

  if (components.v) parts.push('V');
  if (components.s) parts.push('S');

  if (components.m !== undefined) {
    if (typeof components.m === 'string') {
      parts.push(`M (${components.m})`);
    } else if (typeof components.m === 'object') {
      const matText = components.m.text ?? '';
      parts.push(`M (${matText})`);
    } else {
      parts.push('M');
    }
  }

  return parts.join(', ');
}

function parseDuration(durations?: Array<{
  type: string;
  duration?: { type?: string; amount?: number };
  concentration?: boolean;
}>): { text: string; concentration: boolean } {
  if (!durations || durations.length === 0) {
    return { text: 'Instantaneous', concentration: false };
  }

  const d = durations[0];
  if (!d) return { text: 'Instantaneous', concentration: false };

  const concentration = d.concentration ?? false;
  const type = d.type.toLowerCase();

  let text: string;

  switch (type) {
    case 'instant':
    case 'instantaneous':
      text = 'Instantaneous';
      break;
    case 'timed': {
      const dur = d.duration;
      if (!dur) {
        text = 'Timed';
        break;
      }
      const durType = (dur.type ?? '').toLowerCase();
      const amount = dur.amount ?? 1;
      switch (durType) {
        case 'round':
          text = amount === 1 ? '1 round' : `${amount} rounds`;
          break;
        case 'minute':
          text = amount === 1 ? '1 minute' : `${amount} minutes`;
          break;
        case 'hour':
          text = amount === 1 ? '1 hour' : `${amount} hours`;
          break;
        case 'day':
          text = amount === 1 ? '1 day' : `${amount} days`;
          break;
        case 'year':
          text = amount === 1 ? '1 year' : `${amount} years`;
          break;
        default:
          text = `${amount} ${durType}`;
      }
      break;
    }
    case 'permanent':
      text = 'Until dispelled';
      break;
    case 'special':
      text = 'Special';
      break;
    case 'until_dispelled':
    case 'until dispelled':
      text = 'Until dispelled';
      break;
    default:
      text = type.charAt(0).toUpperCase() + type.slice(1);
  }

  if (concentration) {
    text = `${text} (concentration)`;
  }

  return { text, concentration };
}

function parseClasses(
  spell: FivetoolsSpell,
  classMapping?: Map<string, string[]>
): string[] {
  const classes: string[] = [];

  // From the spell's own class list
  if (spell.classes?.fromClassList) {
    for (const cls of spell.classes.fromClassList) {
      if (!classes.includes(cls.name)) {
        classes.push(cls.name);
      }
    }
  }
  if (spell.classes?.fromClassListVariant) {
    for (const cls of spell.classes.fromClassListVariant) {
      if (!classes.includes(cls.name)) {
        classes.push(cls.name);
      }
    }
  }

  // From the external class mapping (built from sources.json)
  if (classMapping) {
    const key = `${spell.name.toLowerCase()}||${(spell.source ?? '').toLowerCase()}`;
    const mapped = classMapping.get(key);
    if (mapped) {
      for (const cls of mapped) {
        if (!classes.includes(cls)) classes.push(cls);
      }
    }
  }

  return classes;
}

export function parseSpell(spell: FivetoolsSpell, classMapping?: Map<string, string[]>): NormalizedSpell {
  const { text: durationText, concentration } = parseDuration(spell.duration);

  const entries = (spell.entries ?? []) as unknown[];
  const description = entriesToText(entries);

  let higherLevel: string | undefined;
  if (spell.entriesHigherLevel && spell.entriesHigherLevel.length > 0) {
    const hlParts: string[] = [];
    for (const section of spell.entriesHigherLevel) {
      const sectionEntries = (section.entries ?? []) as unknown[];
      const text = entriesToText(sectionEntries);
      if (text) hlParts.push(text);
    }
    higherLevel = hlParts.join('\n\n') || undefined;
  }

  return {
    name: spell.name,
    source: spell.source ?? 'Unknown',
    level: spell.level ?? 0,
    school: parseSchool(spell.school),
    castingTime: parseCastingTime(spell.time),
    range: parseRange(spell.range),
    components: parseComponents(spell.components),
    duration: durationText,
    concentration,
    ritual: spell.ritual ?? false,
    description,
    higherLevel,
    classes: parseClasses(spell, classMapping),
    damageTypes: spell.damageInflict && spell.damageInflict.length > 0 ? spell.damageInflict : undefined,
    savingThrows: spell.savingThrow && spell.savingThrow.length > 0 ? spell.savingThrow : undefined,
    conditions: spell.conditionInflict && spell.conditionInflict.length > 0 ? spell.conditionInflict : undefined,
    isSrd: isSrdContent(spell),
  };
}
