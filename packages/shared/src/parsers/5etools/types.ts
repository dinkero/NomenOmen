// Raw 5etools JSON types (minimal, covers the fields we actually parse)

export interface FivetoolsTime { number: number; unit: string; }
export interface FivetoolsDistance { type: string; amount?: number; }
export interface FivetoolsRange { type: string; distance?: FivetoolsDistance; }
export interface FivetoolsComponents { v?: boolean; s?: boolean; m?: string | { text?: string; cost?: number; consume?: boolean }; }
export interface FivetoolsDuration { type: string; duration?: { type?: string; amount?: number }; concentration?: boolean; }
export interface FivetoolsClassRef { name: string; source?: string; }
export interface FivetoolsScaling { label?: string; entries?: unknown[]; }

export interface FivetoolsSpell {
  name: string;
  source?: string;
  level?: number;
  school?: string;
  time?: FivetoolsTime[];
  range?: FivetoolsRange;
  components?: FivetoolsComponents;
  duration?: FivetoolsDuration[];
  entries?: unknown[];
  entriesHigherLevel?: Array<{ name?: string; entries?: unknown[] }>;
  classes?: { fromClassList?: FivetoolsClassRef[]; fromClassListVariant?: FivetoolsClassRef[] };
  damageInflict?: string[];
  savingThrow?: string[];
  spellAttack?: string[];
  conditionInflict?: string[];
  ritual?: boolean;
  srd?: boolean;
  srd52?: boolean;
  basicRules?: boolean;
  basicRules2024?: boolean;
  _copy?: { name: string; source?: string; _mod?: Record<string, unknown> };
}

export interface FivetoolsMonsterAC { ac: number; from?: string[]; condition?: string; }
export interface FivetoolsMonsterHP { average?: number; formula?: string; special?: string; }
export interface FivetoolsMonsterSpeed {
  walk?: number | { number: number; condition?: string };
  fly?: number | { number: number; condition?: string };
  swim?: number;
  climb?: number;
  burrow?: number;
  hover?: boolean;
}
export interface FivetoolsMonsterTrait { name: string; entries: unknown[]; }
export interface FivetoolsMonsterAction { name: string; entries: unknown[]; }
export interface FivetoolsMonsterSave { str?: string; dex?: string; con?: string; int?: string; wis?: string; cha?: string; }
export interface FivetoolsMonsterSkill { perception?: string; stealth?: string; athletics?: string; [key: string]: string | undefined; }

export interface FivetoolsMonster {
  name: string;
  source?: string;
  size?: string[];
  type?: string | { type: string; tags?: string[] };
  ac?: Array<number | FivetoolsMonsterAC>;
  hp?: FivetoolsMonsterHP;
  speed?: FivetoolsMonsterSpeed;
  str?: number; dex?: number; con?: number; int?: number; wis?: number; cha?: number;
  save?: FivetoolsMonsterSave;
  skill?: FivetoolsMonsterSkill;
  senses?: string[];
  passive?: number;
  immune?: Array<string | { immune: string[]; note?: string }>;
  resist?: Array<string | { resist: string[]; note?: string }>;
  vulnerable?: Array<string | { vulnerable: string[]; note?: string }>;
  conditionImmune?: string[];
  languages?: string[];
  cr?: string | number | { cr: string };
  trait?: FivetoolsMonsterTrait[];
  action?: FivetoolsMonsterAction[];
  bonus?: FivetoolsMonsterAction[];
  reaction?: FivetoolsMonsterAction[];
  legendary?: FivetoolsMonsterAction[];
  legendaryGroup?: { name: string; source: string };
  srd?: boolean;
  srd52?: boolean;
  basicRules?: boolean;
  basicRules2024?: boolean;
  _copy?: { name: string; source?: string; _mod?: Record<string, unknown> };
}

export interface FivetoolsItem {
  name: string;
  source?: string;
  type?: string;
  rarity?: string;
  weight?: number;
  value?: number;
  entries?: unknown[];
  reqAttune?: boolean | string;
  dmg1?: string;
  dmg2?: string;
  dmgType?: string;
  ac?: number;
  property?: string[];
  baseItem?: string;
  tier?: string;
  wondrous?: boolean;
  staff?: boolean;
  weapon?: boolean;
  ammunition?: boolean;
  firearm?: boolean;
  packContents?: unknown[];
  containerCapacity?: unknown;
  srd?: boolean;
  srd52?: boolean;
  basicRules?: boolean;
  basicRules2024?: boolean;
  _copy?: { name: string; source?: string; _mod?: Record<string, unknown> };
}

export interface FivetoolsBaseItem {
  name: string;
  source?: string;
  type?: string;
  weight?: number;
  value?: number;
  dmg1?: string;
  dmg2?: string;
  dmgType?: string;
  ac?: number;
  property?: string[];
  weaponCategory?: string;
  entries?: unknown[];
  srd?: boolean;
  srd52?: boolean;
}

export interface FivetoolsClassFeature {
  name: string;
  source?: string;
  className: string;
  classSource?: string;
  level: number;
  entries?: unknown[];
  isClassFeatureVariant?: boolean;
}

export interface FivetoolsSubclassFeature {
  name: string;
  source?: string;
  className: string;
  classSource?: string;
  subclassShortName: string;
  subclassSource?: string;
  level: number;
  entries?: unknown[];
}

export interface FivetoolsSubclass {
  name: string;
  source?: string;
  shortName?: string;
  className: string;
  classSource?: string;
  subclassFeatures?: unknown[];
  srd?: boolean;
  srd52?: boolean;
  basicRules?: boolean;
  basicRules2024?: boolean;
}

export interface FivetoolsClass {
  name: string;
  source?: string;
  hd?: { number: number; faces: number };
  proficiency?: string[];
  spellcastingAbility?: string;
  casterProgression?: string;
  cantripProgression?: number[];
  spellsKnownProgression?: number[];
  classFeatures?: Array<string | { classFeature: string; gainSubclassFeature?: boolean }>;
  subclasses?: FivetoolsSubclass[];
  subclassTitle?: string;
  startingProficiencies?: {
    armor?: string[];
    weapons?: string[];
    tools?: string[];
    skills?: { choose?: { from?: string[]; count?: number }; from?: string[] };
  };
  startingEquipment?: unknown;
  multiclassing?: unknown;
  optionalfeatureProgression?: unknown[];
  classTableGroups?: unknown[];
  spellsKnownProgressionFixed?: unknown[];
  preparedSpells?: unknown;
  fluff?: unknown[];
  srd?: boolean;
  srd52?: boolean;
  basicRules?: boolean;
  basicRules2024?: boolean;
}

export interface FivetoolsRaceTrait {
  name: string;
  entries?: unknown[];
  skillProficiencies?: unknown[];
}

export interface FivetoolsRace {
  name: string;
  source?: string;
  size?: string[];
  speed?: number | FivetoolsMonsterSpeed;
  ability?: Array<Record<string, number | unknown>>;
  darkvision?: number;
  languageProficiencies?: Array<Record<string, boolean | number>>;
  entries?: unknown[];
  traitTags?: string[];
  skillProficiencies?: Array<Record<string, boolean | { choose?: { from?: string[]; count?: number } }>>;
  weaponProficiencies?: Array<Record<string, boolean | string>>;
  toolProficiencies?: Array<Record<string, boolean | string>>;
  resist?: Array<string | { resist: string[]; note?: string; cond?: boolean }>;
  immune?: Array<string | { immune: string[]; note?: string }>;
  conditionImmune?: string[];
  creatureTypes?: Array<{ type: string } | string>;
  additionalSpells?: unknown[];
  subraces?: unknown[];
  srd?: boolean;
  srd52?: boolean;
  basicRules?: boolean;
  basicRules2024?: boolean;
  _copy?: { name: string; source?: string; _mod?: Record<string, unknown> };
}

export interface FivetoolsBackground {
  name: string;
  source?: string;
  skillProficiencies?: Array<Record<string, boolean | { choose?: unknown }>>;
  languageProficiencies?: Array<Record<string, boolean | number>>;
  toolProficiencies?: Array<Record<string, boolean>>;
  startingEquipment?: unknown[];
  entries?: unknown[];
  srd?: boolean;
  srd52?: boolean;
  basicRules?: boolean;
  basicRules2024?: boolean;
  _copy?: { name: string; source?: string; _mod?: Record<string, unknown> };
}

export interface FivetoolsFeat {
  name: string;
  source?: string;
  prerequisite?: Array<Record<string, unknown>>;
  ability?: Array<Record<string, number>>;
  skillProficiencies?: Array<Record<string, boolean>>;
  entries?: unknown[];
  srd?: boolean;
  srd52?: boolean;
  basicRules?: boolean;
  basicRules2024?: boolean;
  _copy?: { name: string; source?: string; _mod?: Record<string, unknown> };
}

export interface FivetoolsCondition {
  name: string;
  source?: string;
  entries?: unknown[];
  srd?: boolean;
  srd52?: boolean;
  basicRules?: boolean;
  basicRules2024?: boolean;
}

export interface FivetoolsOptionalFeature {
  name: string;
  source?: string;
  featureType?: string[];
  prerequisite?: Array<Record<string, unknown>>;
  entries?: unknown[];
  srd?: boolean;
  srd52?: boolean;
  basicRules?: boolean;
  basicRules2024?: boolean;
}

export interface FivetoolsDeity {
  name: string;
  source?: string;
  pantheon?: string;
  alignment?: string[];
  domains?: string[];
  symbol?: string;
  entries?: unknown[];
  srd?: boolean;
  srd52?: boolean;
}

export interface FivetoolsSourceEntry {
  spells?: { [className: string]: { [classSource: string]: string[] } };
}

export interface FivetoolsSpellSourceData {
  spell?: { [spellName: string]: FivetoolsSourceEntry };
}
