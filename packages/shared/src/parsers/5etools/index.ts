// ── 5etools parser library ──────────────────────────────────────────────────
// Raw 5etools input types
export type {
  FivetoolsTime,
  FivetoolsDistance,
  FivetoolsRange,
  FivetoolsComponents,
  FivetoolsDuration,
  FivetoolsClassRef,
  FivetoolsScaling,
  FivetoolsSpell,
  FivetoolsMonsterAC,
  FivetoolsMonsterHP,
  FivetoolsMonsterSpeed,
  FivetoolsMonsterTrait,
  FivetoolsMonsterAction,
  FivetoolsMonsterSave,
  FivetoolsMonsterSkill,
  FivetoolsMonster,
  FivetoolsItem,
  FivetoolsBaseItem,
  FivetoolsClassFeature,
  FivetoolsSubclassFeature,
  FivetoolsSubclass,
  FivetoolsClass,
  FivetoolsRaceTrait,
  FivetoolsRace,
  FivetoolsBackground,
  FivetoolsFeat,
  FivetoolsCondition,
  FivetoolsOptionalFeature,
  FivetoolsDeity,
  FivetoolsSourceEntry,
  FivetoolsSpellSourceData,
} from './types.js';

// Normalized output types
export type {
  NormalizedSpell,
  NormalizedMonsterAbilities,
  NormalizedMonster,
  NormalizedItem,
  NormalizedClass,
  NormalizedSubclass,
  NormalizedRace,
  NormalizedBackground,
  NormalizedFeat,
  NormalizedCondition,
  NormalizedOptionalFeature,
  NormalizedDeity,
} from './normalized-types.js';

// Entries / tag utilities
export { entriesToStructured, entriesToText, stripTags } from './entries.js';

// Copy resolver
export { resolveCopies } from './copy-resolver.js';

// Source registry
export {
  KNOWN_SOURCES,
  getSourceName,
  getSourceGroup,
  isSrdContent,
} from './source-registry.js';

// Spell parser
export { parseSpell } from './spell-parser.js';

// Monster parser
export { parseMonster } from './monster-parser.js';

// Item parsers
export { parseItem, parseBaseItem } from './item-parser.js';

// Class parsers
export { parseClass, parseSubclass } from './class-parser.js';

// Race parser
export { parseRace } from './race-parser.js';

// Background parser
export { parseBackground } from './background-parser.js';

// Feat parser
export { parseFeat } from './feat-parser.js';

// Condition parser
export { parseCondition } from './condition-parser.js';

// Optional feature parser
export { parseOptionalFeature } from './optional-feature-parser.js';

// Deity parser
export { parseDeity } from './deity-parser.js';

// Spell source parser
export { buildSpellClassMap } from './spell-source-parser.js';

// Misc parsers
export { parseAction, parseVariantRule, parseDisease, parseHazard, parseTrap } from './misc-parsers.js';

// Language parser
export { parseLanguage } from './language-parser.js';
export type { NormalizedLanguage } from './language-parser.js';

// Object parser
export { parseObject } from './object-parser.js';
export type { NormalizedObject } from './object-parser.js';

// Bastion parser
export { parseBastion } from './bastion-parser.js';
export type { NormalizedBastion } from './bastion-parser.js';

// Cult & Boon parser
export { parseCult, parseBoon } from './cult-boon-parser.js';
export type { NormalizedCultBoon } from './cult-boon-parser.js';
