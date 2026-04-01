// ---------------------------------------------------------------------------
// Constants barrel — Milestones 1-2
// ---------------------------------------------------------------------------

export {
  ABILITY_NAMES,
  ABILITY_ABBREVIATIONS,
  ABILITY_LABELS,
  DEFAULT_ABILITY_SCORE,
  MIN_ABILITY_SCORE,
  MAX_ABILITY_SCORE,
} from './ability-scores.js';
export type { AbilityName } from './ability-scores.js';

export { CLASS_NAMES, CLASS_HIT_DICE } from './classes.js';
export type { ClassName } from './classes.js';

export { RACE_NAMES, RACE_BASE_SPEED, RACE_SIZE } from './races.js';
export type { RaceName } from './races.js';

// ── Milestone 2 ────────────────────────────────────────────────────────────

export { SKILL_NAMES, SKILL_ABILITY, SKILL_SLUGS } from './skills.js';
export type { SkillName } from './skills.js';

export {
  SPELL_SCHOOLS,
  SPELL_SLOT_LEVELS,
  SPELL_COMPONENTS,
  CASTING_TIME_TYPES,
  SPELL_ATTACK_TYPES,
  AOE_SHAPES,
  SPELL_PROGRESSIONS,
  FULL_CASTER_SPELL_SLOTS,
  HALF_CASTER_SPELL_SLOTS,
  PACT_MAGIC_TABLE,
  SPELL_SOURCES,
  CANTRIP_SCALING_LEVELS,
} from './spells.js';
export type {
  SpellSchool,
  SpellSlotLevel,
  SpellComponent,
  CastingTimeType,
  SpellAttackType,
  AoeShape,
  SpellProgression,
  SpellSource,
} from './spells.js';

export {
  REST_TYPES,
  RECHARGE_TYPES,
  HIT_DIE_SIZES,
  LONG_REST_HIT_DICE_RECOVERY_DIVISOR,
  HIT_DIE_CON_MODIFIER_APPLIES,
} from './rest.js';
export type { RestType, RechargeType, HitDieSize } from './rest.js';

export {
  CURRENCY_TYPES,
  CURRENCY_LABELS,
  CURRENCY_ABBREVIATIONS,
  CURRENCY_TO_CP,
} from './currencies.js';
export type { CurrencyType } from './currencies.js';
