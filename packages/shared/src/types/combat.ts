// ---------------------------------------------------------------------------
// Combat Engine types — Phase C
// ---------------------------------------------------------------------------

// ── Attack Resolution ──────────────────────────────────────────────────────

export type AdvantageState = 'normal' | 'advantage' | 'disadvantage';

export interface AttackRoll {
  attackerId: string;
  targetId: string;
  attackBonus: number;
  damageExpression: string;  // e.g. "2d6+4"
  damageType: string;        // e.g. "slashing", "fire"
  advantageState: AdvantageState;
  isCritical?: boolean;
  weaponName?: string;
}

export interface AttackResult {
  attackerId: string;
  targetId: string;
  roll: number;           // natural d20 result
  total: number;          // roll + attackBonus + modifiers
  targetAC: number;
  hit: boolean;
  critical: boolean;
  fumble: boolean;        // natural 1
  damage?: {
    total: number;
    type: string;
    applied: number;      // after resistances/immunities
    resisted: boolean;
    immune: boolean;
  };
  weaponName?: string;
  advantageState: AdvantageState;
}

// ── Damage Application ─────────────────────────────────────────────────────

export interface DamageApplication {
  targetId: string;
  amount: number;
  type: string;
  source: string;  // attacker name or effect name
  applied: number; // actual HP change after resistances
  newHp: number;
  newTempHp: number;
  isDown: boolean; // target at 0 HP
  isInstantKill: boolean; // massive damage
}

// ── Death Saves ────────────────────────────────────────────────────────────

export interface DeathSaveState {
  characterId: string;
  successes: number; // 0-3
  failures: number;  // 0-3
  stable: boolean;
  dead: boolean;
}

export interface DeathSaveRoll {
  characterId: string;
  roll: number; // d20 result
}

export interface DeathSaveResult {
  characterId: string;
  roll: number;
  isSuccess: boolean;
  isCriticalSuccess: boolean; // nat 20
  isCriticalFailure: boolean; // nat 1
  failureCount: number; // after this roll
  state: DeathSaveState;
}

// ── Concentration ──────────────────────────────────────────────────────────

export interface ConcentrationCheck {
  casterId: string;
  spellName: string;
  damageTaken: number;
  dc: number; // max(10, damage / 2)
  roll: number;
  modifier: number;
  total: number;
  success: boolean;
}

export interface ConcentrationState {
  casterId: string;
  spellName: string;
  spellId?: string;
}

// ── Condition Modifiers ────────────────────────────────────────────────────

export interface CombatModifiers {
  attackAdvantage: boolean;
  attackDisadvantage: boolean;
  attacksAgainstAdvantage: boolean;
  attacksAgainstDisadvantage: boolean;
  autoFailStrSaves: boolean;
  autoFailDexSaves: boolean;
  speed: number; // modifier to speed (can be negative or 0 for "speed = 0")
  speedZero: boolean;
  canTakeActions: boolean;
  canTakeReactions: boolean;
  meleeAutoCrit: boolean; // attacks against are auto-crits in melee
  incapacitated: boolean;
}

// ── Combat State ───────────────────────────────────────────────────────────

export interface CombatantState {
  id: string; // token or character ID
  name: string;
  initiative: number;
  hp: number;
  maxHp: number;
  tempHp: number;
  ac: number;
  conditions: string[];
  concentration?: ConcentrationState;
  deathSaves?: DeathSaveState;
  isPlayer: boolean;
}

export interface CombatState {
  active: boolean;
  round: number;
  turnIndex: number;
  combatants: CombatantState[];
}
