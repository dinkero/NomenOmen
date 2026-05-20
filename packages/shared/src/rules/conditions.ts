// ---------------------------------------------------------------------------
// Condition Effect Enforcement — D&D 5e (2024) — Phase C
// ---------------------------------------------------------------------------

export interface CombatModifiers {
  attackAdvantage: boolean;
  attackDisadvantage: boolean;
  attacksAgainstAdvantage: boolean;
  attacksAgainstDisadvantage: boolean;
  autoFailStrSaves: boolean;
  autoFailDexSaves: boolean;
  speedZero: boolean;
  canTakeActions: boolean;
  canTakeReactions: boolean;
  meleeAutoHitCrit: boolean;
  incapacitated: boolean;
}

export function defaultModifiers(): CombatModifiers {
  return {
    attackAdvantage: false,
    attackDisadvantage: false,
    attacksAgainstAdvantage: false,
    attacksAgainstDisadvantage: false,
    autoFailStrSaves: false,
    autoFailDexSaves: false,
    speedZero: false,
    canTakeActions: true,
    canTakeReactions: true,
    meleeAutoHitCrit: false,
    incapacitated: false,
  };
}

/** Get combined combat modifiers from a list of active conditions */
export function getModifiersFromConditions(conditions: string[]): CombatModifiers {
  const mods = defaultModifiers();
  const lc = conditions.map((c) => c.toLowerCase());

  for (const cond of lc) {
    switch (cond) {
      case 'blinded':
        mods.attackDisadvantage = true;
        mods.attacksAgainstAdvantage = true;
        break;
      case 'charmed':
        // Can't attack charmer — enforced separately
        break;
      case 'deafened':
        // Auto-fail hearing checks — enforced separately
        break;
      case 'frightened':
        mods.attackDisadvantage = true;
        break;
      case 'grappled':
        mods.speedZero = true;
        // 2024: also disadvantage on attacks vs non-grappler
        mods.attackDisadvantage = true;
        break;
      case 'incapacitated':
        mods.canTakeActions = false;
        mods.canTakeReactions = false;
        mods.incapacitated = true;
        break;
      case 'invisible':
        mods.attackAdvantage = true;
        mods.attacksAgainstDisadvantage = true;
        break;
      case 'paralyzed':
        mods.canTakeActions = false;
        mods.canTakeReactions = false;
        mods.incapacitated = true;
        mods.autoFailStrSaves = true;
        mods.autoFailDexSaves = true;
        mods.attacksAgainstAdvantage = true;
        mods.meleeAutoHitCrit = true;
        break;
      case 'petrified':
        mods.canTakeActions = false;
        mods.canTakeReactions = false;
        mods.incapacitated = true;
        mods.autoFailStrSaves = true;
        mods.autoFailDexSaves = true;
        mods.attacksAgainstAdvantage = true;
        mods.meleeAutoHitCrit = true;
        // Also: resistance to all damage, immune to poison/disease — enforced separately
        break;
      case 'poisoned':
        mods.attackDisadvantage = true;
        break;
      case 'prone':
        mods.attackDisadvantage = true;
        mods.attacksAgainstAdvantage = true; // melee only
        // Ranged attacks against have disadvantage — enforced separately
        break;
      case 'restrained':
        mods.speedZero = true;
        mods.attackDisadvantage = true;
        mods.attacksAgainstAdvantage = true;
        // Also disadvantage on DEX saves — handled in save resolution
        break;
      case 'stunned':
        mods.canTakeActions = false;
        mods.canTakeReactions = false;
        mods.incapacitated = true;
        mods.autoFailStrSaves = true;
        mods.autoFailDexSaves = true;
        mods.attacksAgainstAdvantage = true;
        break;
      case 'unconscious':
        mods.canTakeActions = false;
        mods.canTakeReactions = false;
        mods.incapacitated = true;
        mods.autoFailStrSaves = true;
        mods.autoFailDexSaves = true;
        mods.attacksAgainstAdvantage = true;
        mods.meleeAutoHitCrit = true;
        break;
    }
  }

  return mods;
}

/** Resolve advantage/disadvantage state for an attack (they cancel out) */
export function resolveAdvantageState(
  hasAdvantage: boolean,
  hasDisadvantage: boolean,
): 'normal' | 'advantage' | 'disadvantage' {
  if (hasAdvantage && hasDisadvantage) return 'normal';
  if (hasAdvantage) return 'advantage';
  if (hasDisadvantage) return 'disadvantage';
  return 'normal';
}

/** Calculate concentration check DC */
export function concentrationDC(damageTaken: number): number {
  return Math.max(10, Math.floor(damageTaken / 2));
}

/** Check if a condition breaks concentration */
export function breaksConcentration(condition: string): boolean {
  const breaking = ['incapacitated', 'paralyzed', 'petrified', 'stunned', 'unconscious'];
  return breaking.includes(condition.toLowerCase());
}

/** Get speed modifier from conditions (returns 0 if speed should be 0) */
export function getEffectiveSpeed(baseSpeed: number, conditions: string[]): number {
  const lc = conditions.map((c) => c.toLowerCase());
  if (
    lc.includes('grappled') ||
    lc.includes('restrained') ||
    lc.includes('paralyzed') ||
    lc.includes('petrified') ||
    lc.includes('stunned') ||
    lc.includes('unconscious')
  ) {
    return 0;
  }
  return baseSpeed;
}
