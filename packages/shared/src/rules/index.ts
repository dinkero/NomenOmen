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

// Encounters (Phase E)
export { crToXp, calculateBudget, analyzeEncounter } from './encounters.js';
export type { EncounterDifficulty, EncounterBudget, EncounterAnalysis } from './encounters.js';

// 2024 Rules (Phase D)
export { MAX_EXHAUSTION, getExhaustionEffects, applyExhaustionToRoll, applyExhaustionToSpeed } from './exhaustion.js';
export type { ExhaustionEffects } from './exhaustion.js';
export { isBloodied, bloodiedThreshold } from './bloodied.js';
export { grantsHeroicInspiration, useHeroicInspiration, heroicInspirationReroll } from './heroic-inspiration.js';
export { WEAPON_MASTERY_EFFECTS, getWeaponMastery, toppleDC } from './weapon-mastery.js';
export type { WeaponMasteryType, WeaponMasteryEffect } from './weapon-mastery.js';

// Death saves (Phase C)
export { initialDeathSaveState, resolveDeathSave, damageAtZeroHp, needsDeathSave } from './death-saves.js';
export type { DeathSaveState } from './death-saves.js';

// Conditions (Phase C)
export { defaultModifiers, getModifiersFromConditions, resolveAdvantageState, concentrationDC, breaksConcentration, getEffectiveSpeed } from './conditions.js';
export type { CombatModifiers } from './conditions.js';

// Loot tables (Phase E)
export { getLootTier, rollIndividualTreasure, rollHoardTreasure, formatCoins, totalGpValue } from './loot.js';
export type { LootTier, LootResult } from './loot.js';
