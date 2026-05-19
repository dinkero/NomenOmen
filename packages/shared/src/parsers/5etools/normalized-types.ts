// These are what gets stored in the campaign_content.data JSONB column

export interface NormalizedSpell {
  name: string;
  source: string;
  level: number;
  school: string;
  castingTime: string;
  range: string;
  components: string;
  duration: string;
  concentration: boolean;
  ritual: boolean;
  description: string;
  higherLevel?: string;
  classes: string[];
  damageTypes?: string[];
  savingThrows?: string[];
  conditions?: string[];
  isSrd: boolean;
}

export interface NormalizedMonsterAbilities {
  str: number; dex: number; con: number; int: number; wis: number; cha: number;
}

export interface NormalizedMonster {
  name: string;
  source: string;
  size: string;
  type: string;
  ac: number;
  acNote?: string;
  hp: number;
  hpFormula?: string;
  speed: Record<string, number | string>;
  abilities: NormalizedMonsterAbilities;
  savingThrows?: Record<string, string>;
  skills?: Record<string, string>;
  senses?: string[];
  passivePerception?: number;
  immunities?: string[];
  resistances?: string[];
  vulnerabilities?: string[];
  conditionImmunities?: string[];
  languages?: string[];
  cr: string;
  traits?: Array<{ name: string; text: string }>;
  actions?: Array<{ name: string; text: string }>;
  bonusActions?: Array<{ name: string; text: string }>;
  reactions?: Array<{ name: string; text: string }>;
  legendaryActions?: Array<{ name: string; text: string }>;
  isSrd: boolean;
}

export interface NormalizedItem {
  name: string;
  source: string;
  type: string;
  rarity: string;
  weight?: number;
  value?: number;
  description: string;
  requiresAttunement: boolean;
  damage?: string;
  damageType?: string;
  ac?: number;
  properties?: string[];
  baseItem?: string;
  tier?: string;
  isWeapon: boolean;
  isArmor: boolean;
  isSrd: boolean;
}

export interface NormalizedClass {
  name: string;
  source: string;
  hitDie: number;
  primaryAbility?: string;
  spellcastingAbility?: string;
  casterProgression?: string;
  savingThrows?: string[];
  armorProficiencies?: string[];
  weaponProficiencies?: string[];
  toolProficiencies?: string[];
  skillChoices?: { from: string[]; count: number };
  features: Array<{ level: number; name: string; text: string; entries?: unknown[]; isClassFeatureVariant?: boolean }>;
  isSrd: boolean;

  // Enriched fields (Phase A.2)
  optionalfeatureProgression?: Array<{
    featureType: string;
    progression: Record<string, number>;
  }>;
  classTableGroups?: Array<{
    title?: string;
    colLabels: string[];
    rows: (string | number)[][];
  }>;
  multiclassing?: {
    requirements?: Record<string, number>;
    proficienciesGained?: {
      armor?: string[];
      weapons?: string[];
      tools?: string[];
      skills?: { from: string[]; count: number };
    };
  };
  startingEquipment?: {
    default?: string[];
    goldAlternative?: string;
    entries?: unknown[];
  };
  cantripProgression?: number[];
  spellsKnownProgression?: number[];
  subclassTitle?: string;
  entriesJson?: unknown[];
}

export interface NormalizedSubclass {
  name: string;
  shortName?: string;
  source: string;
  className: string;
  classSource: string;
  features: Array<{ level: number; name: string; text: string; entries?: unknown[] }>;
  isSrd: boolean;
}

export interface NormalizedRace {
  name: string;
  source: string;
  size: string;
  speed: number | Record<string, number>;
  abilityBonuses?: Record<string, number>;
  darkvision?: number;
  languages?: string[];
  traits: Array<{ name: string; text: string }>;
  isSrd: boolean;

  // Enriched fields (Phase A.1)
  skillProficiencies?: string[];
  skillProficiencyChoices?: { from: string[]; count: number };
  weaponProficiencies?: string[];
  toolProficiencies?: string[];
  damageResistances?: string[];
  damageImmunities?: string[];
  conditionImmunities?: string[];
  creatureType?: string;
  innateSpellcasting?: Array<{
    name: string;
    level?: number;
    ability?: string;
    atWill?: boolean;
    dailyUses?: number;
  }>;
  subraces?: Array<{
    name: string;
    source: string;
    abilityBonuses?: Record<string, number>;
    traits?: Array<{ name: string; text: string; entries?: unknown[] }>;
    skillProficiencies?: string[];
    damageResistances?: string[];
    innateSpellcasting?: Array<{
      name: string;
      level?: number;
      ability?: string;
      atWill?: boolean;
      dailyUses?: number;
    }>;
  }>;
  entriesJson?: unknown[];
}

export interface NormalizedBackground {
  name: string;
  source: string;
  skillProficiencies?: string[];
  languageProficiencies?: string[];
  toolProficiencies?: string[];
  description: string;
  isSrd: boolean;
}

export interface NormalizedFeat {
  name: string;
  source: string;
  prerequisites?: string[];
  abilityScoreIncrease?: Record<string, number>;
  skillProficiencies?: string[];
  description: string;
  isSrd: boolean;
}

export interface NormalizedCondition {
  name: string;
  source: string;
  description: string;
  isSrd: boolean;
}

export interface NormalizedOptionalFeature {
  name: string;
  source: string;
  featureTypes: string[];
  prerequisites?: string[];
  description: string;
  isSrd: boolean;
}

export interface NormalizedDeity {
  name: string;
  source: string;
  pantheon?: string;
  alignment?: string[];
  domains?: string[];
  symbol?: string;
  description: string;
  isSrd: boolean;
}
