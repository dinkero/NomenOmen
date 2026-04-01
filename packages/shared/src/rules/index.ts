// ---------------------------------------------------------------------------
// Rules barrel — Milestones 1-2
// ---------------------------------------------------------------------------

export { abilityModifier, proficiencyBonus } from './abilities.js';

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
  cantripDiceCount,
  remainingSlots,
  hasSlotAvailable,
  canUpcast,
} from './spellcasting.js';
export type {
  SlotState,
  SpellSlotMap,
  SpellcastingClassEntry,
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
