// ---------------------------------------------------------------------------
// Rules barrel — Milestones 1-2
// ---------------------------------------------------------------------------

export { abilityModifier, proficiencyBonus } from './abilities.js';

// ── Character Creator / Multiclassing rules ─────────────────────────────────

export {
  RACE_DEFAULTS,
  getRaceDefaults,
} from './races.js';
export type { RaceDefaults } from './races.js';

export {
  CLASS_PROFICIENCIES,
  MULTICLASS_PREREQUISITES,
  meetsMulticlassPrerequisite,
  multiclassPrerequisiteLabel,
  getClassProficiencies,
} from './classes.js';
export type { ClassProficiencies, MulticlassPrerequisite } from './classes.js';

// ── Milestone 2 ────────────────────────────────────────────────────────────

export {
  skillAbilityModifier,
  skillBonus,
  allSkillBonuses,
  governingAbility,
  passiveScore,
} from './skills.js';
export type { AbilityScores, SkillEntry } from './skills.js';

export {
  spellAttackBonus,
  spellSaveDC,
  fullCasterSlots,
  halfCasterSlots,
  pactMagicSlots,
  effectiveCasterLevel,
  multiclassSpellSlots,
  maxPreparedSpells,
  maxPreparedSpellsForClass,
  cantripDiceCount,
  remainingSlots,
  hasSlotAvailable,
  canUpcast,
  getSpellSlotsForLevel,
  getMulticlassSpellSlots,
  getWarlockSlots,
  getSpellPrepType,
  maxCantripsKnown,
  highestSpellLevel,
  canRitualCast,
  getSpellcastingAbility,
} from './spellcasting.js';
export type {
  SlotState,
  SpellSlotMap,
  SpellcastingClassEntry,
  SpellPrepType,
} from './spellcasting.js';

export {
  spendHitDice,
  rechargeShortRestResources,
  applyShortRest,
  longRestHitDiceRecovery,
  recoverHitDiceAfterLongRest,
  rechargeLongRestResources,
  applyLongRest,
  recoverPactSlots,
  rechargeDawnResources,
  availableHitDice,
  rechargesOnRest,
} from './rest.js';
export type {
  ResourceEntry,
  HitPointState,
  HitDiceState,
  ShortRestResult,
  LongRestResult,
} from './rest.js';
