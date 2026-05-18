// ---------------------------------------------------------------------------
// PDF Import service — Milestone 2
// Pragmatic in-memory job store with structured placeholder parsing.
//
// Architecture:
//   POST   /characters/import-pdf            → create job, return jobId
//   GET    /characters/import-pdf/:jobId     → poll status + parsed preview
//   POST   /characters/import-pdf/:jobId/confirm → create Character from parsed data
//
// The parser is a structured stub that identifies common PDF character sheet
// fields by pattern matching. It produces a deterministic preview that a human
// (or automated test) can inspect before confirming the import.
// ---------------------------------------------------------------------------

import { randomUUID } from 'crypto';
import * as charactersService from './characters.service.js';
import * as depthService from './characters-depth.service.js';

// ── Job types ──────────────────────────────────────────────────────────────

export type JobStatus = 'pending' | 'processing' | 'done' | 'failed';

export interface ParsedSpell {
  name: string;
  source?: string;
  level: number; // 0 = cantrip
  prepared?: boolean;
  alwaysPrepared?: boolean;
  school?: string;
  castingTime?: string;
  range?: string;
  components?: string;
  duration?: string;
  concentration?: boolean;
  ritual?: boolean;
  description?: string;
}

export interface ParsedItem {
  name: string;
  quantity: number;
  type?: string;
  subType?: string;
  equipped?: boolean;
  attuned?: boolean;
  weight?: number;
  rarity?: string;
  description?: string;
}

export interface ParsedAttack {
  name: string;
  attackBonus: string;
  damage: string;
  damageType?: string;
  notes?: string;
  /** HeroDiary attack category → map to our attackType */
  category?: 'Melee' | 'Ranged';
  ability?: string;
  proficient?: boolean;
  magicBonus?: number;
  range?: string;
}

export interface ParsedSkillProficiency {
  skillName: string;
  proficient: boolean;
  expertise: boolean;
}

export interface ParsedResource {
  name: string;
  max: number;
  current: number;
  recharge: 'short_rest' | 'long_rest' | 'dawn' | 'none';
  source?: string;
}

export interface ParsedSpellSlot {
  level: number;
  total: number;
  used: number;
}

export interface ParsedCharacterPreview {
  name: string | null;
  race: string | null;
  background: string | null;
  alignment: string | null;
  className: string | null;
  level: number | null;
  experiencePoints: number | null;
  hitPointsMax: number | null;
  armorClass: number | null;
  speed: number | null;
  /** Full speed map (walk, swim, fly, climb) */
  speedMap?: { walk?: number; swim?: number; fly?: number; climb?: number };
  proficiencyBonus: number | null;
  initiativeBonus: number | null;
  /** Pact magic / spell slots extracted from spellSlotHeader fields */
  pactSlots?: Array<{ level: number; total: number }>;
  /** Standard spell slots per level */
  spellSlots?: ParsedSpellSlot[];
  /** Spellcasting ability (Charisma, Intelligence, Wisdom, etc.) */
  spellcastingAbility?: string;
  abilityScores: {
    strength: number | null;
    dexterity: number | null;
    constitution: number | null;
    intelligence: number | null;
    wisdom: number | null;
    charisma: number | null;
  };
  saveProficiencies: {
    strength: boolean;
    dexterity: boolean;
    constitution: boolean;
    intelligence: boolean;
    wisdom: boolean;
    charisma: boolean;
  };
  /** Extracted skill proficiencies (proficient/expertise per skill) */
  skillProficiencies: ParsedSkillProficiency[];
  /** Extracted spells from the spellbook page */
  spells: ParsedSpell[];
  /** Extracted features/traits */
  features: string[];
  /** Structured feature data from HeroDiary (name, description, actionType, source) */
  parsedFeatures?: Array<{
    name: string;
    description?: string;
    actionType?: 'action' | 'bonus_action' | 'reaction' | 'passive';
    source?: string;
    usesMax?: number;
    recharge?: 'short_rest' | 'long_rest' | 'dawn' | 'none';
  }>;
  /** Extracted equipment items */
  items: ParsedItem[];
  /** Extracted weapon attacks */
  attacks: ParsedAttack[];
  /** Extracted proficiency categories */
  proficiencies: string[];
  /** Currency amounts */
  currencies: { cp: number; sp: number; ep: number; gp: number; pp: number };
  /** Extracted resources (Bardic Inspiration, etc.) */
  resources?: ParsedResource[];
  /** Extracted defenses / immunities / resistances */
  defenses?: string[];
  /** Jack of All Trades flag */
  jackOfAllTrades?: boolean;
  /** Confidence score 0-1 indicating how well the PDF was parsed */
  parseConfidence: number;
  /** Human-readable warnings about fields that could not be extracted */
  warnings: string[];
}

export interface PdfImportJob {
  jobId: string;
  userId: string;
  status: JobStatus;
  fileName: string;
  createdAt: string;
  updatedAt: string;
  preview: ParsedCharacterPreview | null;
  error: string | null;
}

// ── In-memory store (scoped to server process lifetime) ───────────────────
// For production, this would be backed by Redis or a DB queue.

const jobStore = new Map<string, PdfImportJob>();

// ── D&D 5e field extraction patterns ──────────────────────────────────────

/** Attempt to extract a character name from raw PDF text. */
function extractName(text: string): string | null {
  // Common pattern: "Character Name: Thorn Ashwood" or standalone line
  const match = text.match(/character\s+name[\s:]+([A-Za-z][A-Za-z' -]{1,48})/i);
  if (match?.[1]) return match[1].trim();
  // Fallback: first non-empty line that looks like a name (2 words, title case)
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  for (const line of lines.slice(0, 10)) {
    if (/^[A-Z][a-z]+ [A-Z][a-z]+$/.test(line)) return line;
  }
  return null;
}

function extractRace(text: string): string | null {
  const match = text.match(/(?:race|species)[\s:]+([A-Za-z][A-Za-z '-]{1,40})/i);
  return match?.[1]?.trim() ?? null;
}

function extractBackground(text: string): string | null {
  const match = text.match(/background[\s:]+([A-Za-z][A-Za-z '-]{1,40})/i);
  return match?.[1]?.trim() ?? null;
}

function extractAlignment(text: string): string | null {
  const alignments = [
    'Lawful Good',
    'Neutral Good',
    'Chaotic Good',
    'Lawful Neutral',
    'True Neutral',
    'Chaotic Neutral',
    'Lawful Evil',
    'Neutral Evil',
    'Chaotic Evil',
  ];
  for (const a of alignments) {
    if (text.toLowerCase().includes(a.toLowerCase())) return a;
  }
  return null;
}

function extractClassName(text: string): string | null {
  // D&D Beyond format: "Class: Warlock 5" or "Warlock 5" as the class+level field
  // Extract just the class name (strip trailing number/level)
  const classLevelMatch = text.match(/class[:\s]+([A-Za-z ]+?)\s+\d/i);
  if (classLevelMatch?.[1]) {
    return classLevelMatch[1].trim();
  }

  const classes = [
    'Artificer',
    'Barbarian',
    'Bard',
    'Cleric',
    'Druid',
    'Fighter',
    'Monk',
    'Paladin',
    'Ranger',
    'Rogue',
    'Sorcerer',
    'Warlock',
    'Wizard',
    'Blood Hunter',
  ];
  for (const cls of classes) {
    if (new RegExp(`\\b${cls}\\b`, 'i').test(text)) return cls;
  }
  return null;
}

function extractIntField(text: string, pattern: RegExp): number | null {
  const match = text.match(pattern);
  if (!match?.[1]) return null;
  const n = parseInt(match[1], 10);
  return isNaN(n) ? null : n;
}

function extractAbilityScores(text: string): ParsedCharacterPreview['abilityScores'] {
  // Try full names first, then abbreviations (STR 18, DEX 14, etc.)
  const byName = (name: string, abbr: string): number | null => {
    return (
      extractIntField(text, new RegExp(`${name}[\\s:]+?(\\d+)`, 'i')) ??
      extractIntField(text, new RegExp(`${abbr}[\\s:]+?(\\d+)`, 'i'))
    );
  };

  return {
    strength: byName('strength', 'str'),
    dexterity: byName('dexterity', 'dex'),
    constitution: byName('constitution', 'con'),
    intelligence: byName('intelligence', 'int'),
    wisdom: byName('wisdom', 'wis'),
    charisma: byName('charisma', 'cha'),
  };
}

/**
 * Extract speed from raw text.
 */
function extractSpeed(text: string): number | null {
  // "Speed: 30 ft" or "Speed 30" or "30 ft."
  const match = text.match(/speed[\s:]+?(\d+)\s*(?:ft|feet)?/i);
  return match?.[1] ? parseInt(match[1], 10) : null;
}

/**
 * Extract saving throw proficiencies from raw text.
 */
function extractSaveProficiencies(text: string): ParsedCharacterPreview['saveProficiencies'] {
  // Look for patterns like "Saving Throws: STR +5, CON +3"
  const savesMatch = text.match(
    /saving\s+throws?[\s:]+([^\n]+)/i,
  );
  const savesLine = savesMatch?.[1]?.toLowerCase() ?? '';

  return {
    strength: /\bstr\b/.test(savesLine) || /\bstrength\b/.test(savesLine),
    dexterity: /\bdex\b/.test(savesLine) || /\bdexterity\b/.test(savesLine),
    constitution: /\bcon\b/.test(savesLine) || /\bconstitution\b/.test(savesLine),
    intelligence: /\bint\b/.test(savesLine) || /\bintelligence\b/.test(savesLine),
    wisdom: /\bwis\b/.test(savesLine) || /\bwisdom\b/.test(savesLine),
    charisma: /\bcha\b/.test(savesLine) || /\bcharisma\b/.test(savesLine),
  };
}

/**
 * Extract proficiency bonus from raw text.
 */
function extractProficiencyBonus(text: string): number | null {
  const match = text.match(/proficiency\s+bonus[\s:]+?\+?(\d+)/i);
  return match?.[1] ? parseInt(match[1], 10) : null;
}

/**
 * Extract initiative bonus from raw text.
 */
function extractInitiativeBonus(text: string): number | null {
  const match = text.match(/initiative[\s:]+?([+-]?\d+)/i);
  return match?.[1] ? parseInt(match[1], 10) : null;
}

/**
 * Compute parse confidence (0-1) based on how many key fields were extracted.
 */
function computeConfidence(preview: ParsedCharacterPreview): number {
  const keyFields: Array<string | number | null> = [
    preview.name,
    preview.race,
    preview.className,
    preview.level,
    preview.hitPointsMax,
    preview.armorClass,
    preview.abilityScores.strength,
    preview.abilityScores.dexterity,
    preview.abilityScores.constitution,
    preview.abilityScores.intelligence,
    preview.abilityScores.wisdom,
    preview.abilityScores.charisma,
  ];
  const found = keyFields.filter((v) => v !== null).length;
  return Math.round((found / keyFields.length) * 100) / 100;
}

/**
 * Structured stub PDF parser.
 * Accepts raw text extracted from a PDF buffer (or the filename as fallback).
 * Returns a ParsedCharacterPreview.
 */
export function parseCharacterSheetText(text: string, fileName: string): ParsedCharacterPreview {
  const warnings: string[] = [];

  const name = extractName(text);
  if (!name) warnings.push('Could not extract character name from PDF');

  const race = extractRace(text);
  if (!race) warnings.push('Could not extract race from PDF');

  const background = extractBackground(text);
  if (!background) warnings.push('Could not extract background from PDF');

  const alignment = extractAlignment(text);
  if (!alignment) warnings.push('Could not extract alignment from PDF');

  const className = extractClassName(text);
  if (!className) warnings.push('Could not extract class from PDF');

  // Level can come from "Level: 5" or "Warlock 5" format (class + level)
  const level =
    extractIntField(text, /(?:^|\s)level[\s:]+(\d+)/im) ??
    extractIntField(
      text,
      /(?:class|warlock|wizard|fighter|rogue|cleric|bard|druid|paladin|ranger|barbarian|monk|sorcerer|warlock|artificer)\s+(\d+)/i,
    );
  if (!level) warnings.push('Could not extract level from PDF');

  const experiencePoints = extractIntField(text, /(?:experience\s+points?|exp|xp)[\s:]+(\d+)/i);

  const hitPointsMax = extractIntField(
    text,
    /(?:hit\s+points?\s+(?:maximum|max)|max(?:imum)?\s+hp|hp\s+max(?:imum)?)[\s:]+(\d+)/i,
  );
  if (!hitPointsMax) warnings.push('Could not extract max HP from PDF');

  const armorClass = extractIntField(text, /(?:armor\s+class|ac)[\s:]+(\d+)/i);
  if (!armorClass) warnings.push('Could not extract AC from PDF');

  const abilityScores = extractAbilityScores(text);
  const missingAbilities = Object.entries(abilityScores)
    .filter(([, v]) => v === null)
    .map(([k]) => k);
  if (missingAbilities.length > 0) {
    warnings.push(`Could not extract ability scores: ${missingAbilities.join(', ')}`);
  }

  const speed = extractSpeed(text);
  if (!speed) warnings.push('Could not extract speed from PDF');

  const saveProficiencies = extractSaveProficiencies(text);
  const proficiencyBonus = extractProficiencyBonus(text);
  const initiativeBonus = extractInitiativeBonus(text);

  const preview: ParsedCharacterPreview = {
    name,
    race,
    background,
    alignment,
    className,
    level,
    experiencePoints,
    hitPointsMax,
    armorClass,
    speed,
    proficiencyBonus,
    initiativeBonus,
    abilityScores,
    saveProficiencies,
    skillProficiencies: [],
    spells: [],
    features: [],
    items: [],
    attacks: [],
    proficiencies: [],
    currencies: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
    parseConfidence: 0, // computed below
    warnings,
  };

  preview.parseConfidence = computeConfidence(preview);

  // Add filename-level warning for very low confidence
  if (preview.parseConfidence < 0.3) {
    preview.warnings.unshift(
      `Low parse confidence (${Math.round(preview.parseConfidence * 100)}%) for "${fileName}". ` +
        'This may not be a standard D&D 5e character sheet.',
    );
  }

  return preview;
}

/**
 * D&D Beyond skill field mapping.
 * D&D Beyond PDF fields use patterns like "Skill Prof Acrobatics" for proficiency
 * checkmarks and "Skill Mod Acrobatics" for the modifier value.
 * Proficiency is indicated by a bullet "•" in the prof field.
 */
const DNDBEYOND_SKILL_MAP: Record<string, string> = {
  Acrobatics: 'Acrobatics',
  'Animal Handling': 'Animal_Handling',
  'AnimalHandling': 'Animal_Handling',
  Arcana: 'Arcana',
  Athletics: 'Athletics',
  Deception: 'Deception',
  History: 'History',
  Insight: 'Insight',
  Intimidation: 'Intimidation',
  Investigation: 'Investigation',
  Medicine: 'Medicine',
  Nature: 'Nature',
  Perception: 'Perception',
  Performance: 'Performance',
  Persuasion: 'Persuasion',
  Religion: 'Religion',
  'Sleight of Hand': 'Sleight_of_Hand',
  'SleightofHand': 'Sleight_of_Hand',
  Stealth: 'Stealth',
  Survival: 'Survival',
};

/**
 * Extract skill proficiencies from D&D Beyond AcroForm fields.
 * D&D Beyond PDFs typically store skills as:
 * - "SkillName Prof" = "•" when proficient
 * - "SkillName" = modifier value (e.g. "+3")
 * Various naming conventions are tried.
 */
function extractSkillsFromFields(fields: Map<string, string>): ParsedSkillProficiency[] {
  const skills: ParsedSkillProficiency[] = [];

  for (const [displayName, canonical] of Object.entries(DNDBEYOND_SKILL_MAP)) {
    // Try common D&D Beyond field patterns for proficiency markers
    const profPatterns = [
      `${displayName}Prof`,
      `${displayName} Prof`,
      `Skill Prof ${displayName}`,
      `Prof ${displayName}`,
    ];

    let proficient = false;
    let expertise = false;

    for (const pattern of profPatterns) {
      const val = fields.get(pattern)?.trim();
      if (val === '•' || val === '●' || val === 'x' || val === 'X' || val === '✓') {
        proficient = true;
      }
      // Check for expertise marker (double bullet or E)
      if (val === '••' || val === 'E' || val === '✦') {
        proficient = true;
        expertise = true;
      }
    }

    if (proficient) {
      skills.push({ skillName: canonical, proficient: true, expertise });
    }
  }

  return skills;
}

// ── Job lifecycle ──────────────────────────────────────────────────────────

/**
 * Create a new import job and immediately process it (synchronously, in-memory).
 * In a production queue architecture, the processing would be async.
 */
export async function createImportJob(
  userId: string,
  fileName: string,
  /** Raw text extracted from the PDF buffer by the route handler */
  pdfText: string,
): Promise<PdfImportJob> {
  const jobId = randomUUID();
  const now = new Date().toISOString();

  const job: PdfImportJob = {
    jobId,
    userId,
    status: 'processing',
    fileName,
    createdAt: now,
    updatedAt: now,
    preview: null,
    error: null,
  };

  jobStore.set(jobId, job);

  // Process synchronously (no async queue in Milestone 2)
  try {
    const preview = parseCharacterSheetText(pdfText, fileName);
    job.status = 'done';
    job.preview = preview;
  } catch (err) {
    job.status = 'failed';
    job.error = err instanceof Error ? err.message : String(err);
  }
  job.updatedAt = new Date().toISOString();

  return { ...job };
}

/**
 * Create an import job from D&D Beyond AcroForm fields — high-fidelity extraction.
 * This is the preferred path for PDFs that have form field data.
 */
export async function createImportJobFromFields(
  userId: string,
  fileName: string,
  fields: Map<string, string>,
): Promise<PdfImportJob> {
  const jobId = randomUUID();
  const now = new Date().toISOString();

  const job: PdfImportJob = {
    jobId,
    userId,
    status: 'processing',
    fileName,
    createdAt: now,
    updatedAt: now,
    preview: null,
    error: null,
  };

  jobStore.set(jobId, job);

  try {
    const warnings: string[] = [];

    // ── Core fields ──────────────────────────────────────────────────────
    const name = fields.get('CharacterName') ?? null;
    if (!name) warnings.push('No character name found');

    const race = fields.get('RACE') ?? null;
    const background = fields.get('BACKGROUND') ?? null;
    const classLevel = fields.get('CLASS  LEVEL') ?? '';
    const classMatch = classLevel.match(/^([A-Za-z ]+?)\s+(\d+)/);
    const className = classMatch?.[1]?.trim() ?? null;
    const level = classMatch?.[2] ? parseInt(classMatch[2], 10) : null;

    const alignment = fields.get('Alignment') ?? null;

    const str = parseInt(fields.get('STR') ?? '', 10) || null;
    const dex = parseInt(fields.get('DEX') ?? '', 10) || null;
    const con = parseInt(fields.get('CON') ?? '', 10) || null;
    const int = parseInt(fields.get('INT') ?? '', 10) || null;
    const wis = parseInt(fields.get('WIS') ?? '', 10) || null;
    const cha = parseInt(fields.get('CHA') ?? '', 10) || null;

    const ac = parseInt(fields.get('AC') ?? '', 10) || null;
    const maxHp = parseInt(fields.get('MaxHP') ?? '', 10) || null;
    const speedRaw = fields.get('Speed') ?? '';
    const speedNum = parseInt(speedRaw, 10) || null;
    const profBonus = parseInt((fields.get('ProfBonus') ?? '').replace('+', ''), 10) || null;
    const initBonus = parseInt((fields.get('Init') ?? '').replace('+', ''), 10) || null;

    // ── Save proficiencies ─────────────────────────────────────────────
    const saveProficiencies = {
      strength: fields.get('StrProf')?.trim() === '•',
      dexterity: fields.get('DexProf')?.trim() === '•',
      constitution: fields.get('ConProf')?.trim() === '•',
      intelligence: fields.get('IntProf')?.trim() === '•',
      wisdom: fields.get('WisProf')?.trim() === '•',
      charisma: fields.get('ChaProf')?.trim() === '•',
    };

    // ── Spells ────────────────────────────────────────────────────────
    // D&D Beyond PDFs use independent sequential indices for headers vs spells.
    // spellHeaderN = Nth section header (CANTRIPS, 1st LEVEL, etc.)
    // spellNameM = Mth spell in the global list across all levels.
    // Build a level-break table by scanning headers first, then assign
    // levels using the last header whose index ≤ spell index.
    // Since spell level is corrected by the SRD lookup on confirm,
    // this is display-only and we just need a reasonable heuristic.
    //
    // Strategy: collect all header indices → level mappings first,
    // then for each spell, find the largest header index ≤ spell index.
    const headerLevels: Array<{ idx: number; level: number }> = [];
    for (let hi = 0; hi < 20; hi++) {
      const header = fields.get(`spellHeader${hi}`);
      if (!header) continue;
      const lvlMatch = header.match(/(\d+)\s*(st|nd|rd|th)/i);
      headerLevels.push({
        idx: hi,
        level: lvlMatch?.[1] ? parseInt(lvlMatch[1], 10) : 0,
      });
    }

    const getSpellLevel = (spellIdx: number): number => {
      // Find the last header whose index ≤ spellIdx
      let level = 0;
      for (const h of headerLevels) {
        if (h.idx <= spellIdx) level = h.level;
      }
      return level;
    };

    const spells: ParsedSpell[] = [];
    for (let i = 0; i < 100; i++) {
      const spellName = fields.get(`spellName${i}`);
      if (!spellName) continue;
      spells.push({
        name: spellName,
        source: fields.get(`spellSource${i}`) ?? undefined,
        level: getSpellLevel(i),
        prepared:
          fields.get(`spellPrepared${i}`) === 'P' || fields.get(`spellPrepared${i}`) === 'O',
      });
    }

    // ── Pact Magic slots ─────────────────────────────────────────────
    // spellSlotHeaderN = "2 Pact OO" for pact magic slots
    const pactSlots: Array<{ level: number; total: number }> = [];
    for (let hi = 0; hi < 20; hi++) {
      const slotHeader = fields.get(`spellSlotHeader${hi}`);
      if (!slotHeader || !slotHeader.toLowerCase().includes('pact')) continue;
      // Parse "2 Pact OO" → total=2, level comes from header level
      const countMatch = slotHeader.match(/^(\d+)/);
      const headerLevel = headerLevels.find((h) => h.idx === hi)?.level ?? 0;
      if (countMatch?.[1]) {
        pactSlots.push({ level: headerLevel || 3, total: parseInt(countMatch[1], 10) });
      }
    }

    // ── Equipment ─────────────────────────────────────────────────────
    const items: ParsedItem[] = [];
    for (let i = 0; i < 50; i++) {
      const itemName = fields.get(`Eq Name${i}`);
      if (!itemName) continue;
      items.push({
        name: itemName,
        quantity: parseInt(fields.get(`Eq Qty${i}`) ?? '1', 10) || 1,
      });
    }

    // ── Attacks ───────────────────────────────────────────────────────
    // Attack field names: "Wpn Name" (first), "Wpn Name 2", "Wpn Name 3"...
    // Bonus: "Wpn1 AtkBonus", "Wpn2 AtkBonus " (trailing space variant)...
    const attacks: ParsedAttack[] = [];
    const wpnName1 = fields.get('Wpn Name');
    if (wpnName1) {
      const notes1 = fields.get('Wpn Notes 1') ?? '';
      // Extract range from notes e.g. "Range (20/60)" or "Thrown (Range 20/60)"
      const rangeMatch1 = notes1.match(/Range\s*\(([^)]+)\)/i);
      attacks.push({
        name: wpnName1,
        attackBonus: fields.get('Wpn1 AtkBonus') ?? '',
        damage: fields.get('Wpn1 Damage') ?? '',
        notes: notes1 || undefined,
      });
      void rangeMatch1; // stored in notes for display
    }
    for (let i = 2; i <= 10; i++) {
      const wName = fields.get(`Wpn Name ${i}`);
      if (!wName) continue;
      // Try several key variations for field names
      const atkBonus = fields.get(`Wpn${i} AtkBonus`) ?? fields.get(`Wpn${i} AtkBonus `) ?? '';
      const dmg = fields.get(`Wpn${i} Damage`) ?? fields.get(`Wpn${i} Damage `) ?? '';
      const notes = fields.get(`Wpn Notes ${i}`) ?? '';
      attacks.push({ name: wName, attackBonus: atkBonus, damage: dmg, notes: notes || undefined });
    }

    // ── Features/traits ──────────────────────────────────────────────
    // Merge all FeaturesTraits blocks into one, then split by feature using
    // "* FeatureName" pattern. Filter out empty and trivial entries.
    const rawFeatureBlocks: string[] = [];
    for (let i = 1; i <= 10; i++) {
      const text = fields.get(`FeaturesTraits${i}`);
      if (text?.trim()) rawFeatureBlocks.push(text.trim());
    }
    // Merge into a single block and split on individual feature entries
    const mergedFeatureText = rawFeatureBlocks.join('\n\n');
    const features: string[] = [];
    if (mergedFeatureText) {
      // Split on lines starting with "* FeatureName" (feature markers)
      const featureChunks = mergedFeatureText
        .split(/(?=\n\*\s+[A-Z])/g)
        .map((chunk) => chunk.trim())
        .filter((chunk) => {
          if (!chunk) return false;
          // Filter out chunks that are just section headers (=== ... ===) with no content
          const withoutHeaders = chunk.replace(/===.*===/g, '').trim();
          return withoutHeaders.length > 5;
        });
      features.push(...featureChunks.slice(0, 20)); // max 20 feature entries
    }

    // ── Proficiencies ────────────────────────────────────────────────
    const proficiencies: string[] = [];
    const profText = fields.get('ProficienciesLang') ?? '';
    if (profText) {
      // Parse sections: === ARMOR === \n Light Armor \n === WEAPONS === ...
      const sections = profText.split(/===\s*([^=]+)\s*===/).filter(Boolean);
      for (let i = 0; i < sections.length; i += 2) {
        const category = sections[i]?.trim();
        const items = sections[i + 1]?.trim();
        if (category && items) {
          proficiencies.push(
            `${category}: ${items
              .split('\n')
              .map((l) => l.trim())
              .filter(Boolean)
              .join(', ')}`,
          );
        }
      }
    }

    // ── Currencies ───────────────────────────────────────────────────
    const currencies = {
      cp: parseInt((fields.get('CP') ?? '0').replace(/,/g, ''), 10) || 0,
      sp: parseInt((fields.get('SP') ?? '0').replace(/,/g, ''), 10) || 0,
      ep: parseInt((fields.get('EP') ?? '0').replace(/,/g, ''), 10) || 0,
      gp: parseInt((fields.get('GP') ?? '0').replace(/,/g, ''), 10) || 0,
      pp: parseInt((fields.get('PP') ?? '0').replace(/,/g, ''), 10) || 0,
    };

    // ── Build preview ────────────────────────────────────────────────
    const preview: ParsedCharacterPreview = {
      name,
      race,
      background,
      alignment,
      className,
      level,
      experiencePoints: null,
      hitPointsMax: maxHp,
      armorClass: ac,
      speed: speedNum,
      proficiencyBonus: profBonus,
      initiativeBonus: initBonus,
      abilityScores: {
        strength: str,
        dexterity: dex,
        constitution: con,
        intelligence: int,
        wisdom: wis,
        charisma: cha,
      },
      saveProficiencies,
      skillProficiencies: extractSkillsFromFields(fields),
      spells,
      features,
      items,
      attacks,
      proficiencies,
      currencies,
      pactSlots: pactSlots.length > 0 ? pactSlots : undefined,
      parseConfidence: 0,
      warnings,
    };

    // Compute confidence based on core fields
    const keyFields = [name, race, className, level, maxHp, ac, str, dex, con, int, wis, cha];
    const found = keyFields.filter((v) => v !== null).length;
    preview.parseConfidence = Math.round((found / keyFields.length) * 100) / 100;

    job.status = 'done';
    job.preview = preview;
  } catch (err) {
    job.status = 'failed';
    job.error = err instanceof Error ? err.message : String(err);
  }
  job.updatedAt = new Date().toISOString();

  return { ...job };
}

// ── TipTap/ProseMirror rich text flattening ─────────────────────────────────
// HeroDiary uses TipTap JSON (ProseMirror schema) for all descriptions.
// We flatten it to plain text for display and storage.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function flattenTipTapDoc(doc: any): string {
  if (!doc) return '';
  if (typeof doc === 'string') return doc;

  // Handle simple text nodes
  if (doc.type === 'text') return doc.text ?? '';

  // Recursively flatten content
  const children: string[] = [];
  if (Array.isArray(doc.content)) {
    for (const child of doc.content) {
      children.push(flattenTipTapDoc(child));
    }
  }

  switch (doc.type) {
    case 'doc':
      return children.join('\n').trim();
    case 'paragraph':
      return children.join('');
    case 'bulletList':
    case 'orderedList':
      return children.map((c) => `  • ${c}`).join('\n');
    case 'listItem':
      return children.join('');
    case 'table':
      return children.join('\n');
    case 'tableRow':
      return children.join(' | ');
    case 'tableHeader':
    case 'tableCell':
      return children.join('');
    case 'hardBreak':
      return '\n';
    default:
      return children.join('');
  }
}

/**
 * Create an import job from a HeroDiary JSON export.
 * HeroDiary exports contain a rich JSON structure with full character data,
 * including spells under c.spellCasting.spells, features under c.features,
 * attacks under c.attacks, and resources under c.resources.
 */
export async function createImportJobFromHeroDiaryJson(
  userId: string,
  fileName: string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  json: Record<string, any>,
): Promise<PdfImportJob> {
  const jobId = randomUUID();
  const now = new Date().toISOString();

  const job: PdfImportJob = {
    jobId,
    userId,
    status: 'processing',
    fileName,
    createdAt: now,
    updatedAt: now,
    preview: null,
    error: null,
  };

  jobStore.set(jobId, job);

  try {
    const warnings: string[] = [];
    const c = json.character ?? {};

    // ── Core fields ─────────────────────────────────────────────────────
    const name: string | null = c.name ?? null;
    const race: string | null = c.species ?? c.race ?? null;
    const background: string | null = c.background ?? null;
    const alignment: string | null = c.alignment ?? null;

    // Classes — HeroDiary stores classes under c.classes.classes[]
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const classes: Array<{ name: string; level: number; hitDice?: string }> = c.classes?.classes ?? [];
    const primaryClass = classes[0];
    const className: string | null = primaryClass?.name ?? null;
    const level: number | null = primaryClass?.level ?? null;

    // Ability scores — stored under c.abilities.values[]
    const abilities: Array<{
      name: string;
      score: number;
      skills: Array<{ name: string; skillLevel: string }>;
    }> = c.abilities?.values ?? [];
    const getAbility = (aName: string) =>
      abilities.find((a) => a.name.toLowerCase() === aName.toLowerCase())?.score ?? null;

    const str = getAbility('Strength');
    const dex = getAbility('Dexterity');
    const con = getAbility('Constitution');
    const int = getAbility('Intelligence');
    const wis = getAbility('Wisdom');
    const cha = getAbility('Charisma');

    // Save proficiencies from ability.skills where name === "Saving Throws"
    const getSaveProficient = (aName: string) => {
      const ab = abilities.find((a) => a.name.toLowerCase() === aName.toLowerCase());
      return ab?.skills.find((s) => s.name === 'Saving Throws')?.skillLevel === 'proficient';
    };
    const saveProficiencies = {
      strength: getSaveProficient('Strength'),
      dexterity: getSaveProficient('Dexterity'),
      constitution: getSaveProficient('Constitution'),
      intelligence: getSaveProficient('Intelligence'),
      wisdom: getSaveProficient('Wisdom'),
      charisma: getSaveProficient('Charisma'),
    };

    // AC, HP, speed
    // HeroDiary may store armorClass as 0 when it's calculated dynamically from equipment
    // modifiers. In that case we should try to calculate from armor items.
    let ac: number | null = c.armorClass > 0 ? c.armorClass : null;

    // If AC is 0, try to compute from item modifiers
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    if (ac === null && Array.isArray(c.inventory?.items)) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      for (const item of c.inventory.items as any[]) {
        if (item.equipped && Array.isArray(item.modifiers)) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          for (const mod of item.modifiers as any[]) {
            if (mod.target === 'Armor' && mod.type === 'Base') {
              const dexMod = dex !== null ? Math.floor((dex - 10) / 2) : 0;
              // Light armor: base + dex mod
              if (item.subType?.includes('Light')) {
                ac = (mod.value ?? 0) + dexMod;
              } else if (item.subType?.includes('Medium')) {
                ac = (mod.value ?? 0) + Math.min(dexMod, 2);
              } else {
                ac = mod.value ?? 0;
              }
            }
          }
        }
      }
    }

    const rawTotalHp = c.health?.totalHitPoints ?? 0;
    const rawCurrentHp = c.health?.currentHitPoints ?? 0;
    const maxHp: number | null = (rawTotalHp > 0 ? rawTotalHp : rawCurrentHp) || null;
    const speedWalk: number | null = c.speed?.walk > 0 ? c.speed.walk : null;

    // Full speed map
    const speedMap: { walk?: number; swim?: number; fly?: number; climb?: number } = {};
    if (c.speed?.walk > 0) speedMap.walk = c.speed.walk;
    if (c.speed?.swim > 0) speedMap.swim = c.speed.swim;
    if (c.speed?.fly > 0) speedMap.fly = c.speed.fly;
    if (c.speed?.climb > 0) speedMap.climb = c.speed.climb;

    // Jack of All Trades
    const jackOfAllTrades: boolean = c.abilities?.jackOfAllTrades === true;

    // ── Items ──────────────────────────────────────────────────────────
    // HeroDiary items have rich data: type, subType, equipped, attuned,
    // weight, rarity, description (TipTap doc), modifiers, etc.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rawItems: any[] = c.inventory?.items ?? [];
    const items: ParsedItem[] = rawItems.map((i) => ({
      name: i.name ?? 'Unknown Item',
      quantity: i.quantity ?? 1,
      type: i.type ?? undefined,
      subType: i.subType ?? undefined,
      equipped: i.equipped ?? false,
      attuned: i.attuned ?? false,
      weight: i.weight ?? undefined,
      rarity: i.rarity !== 'none' ? i.rarity : undefined,
      description: i.description ? flattenTipTapDoc(i.description) : undefined,
    }));

    // ── Currencies ────────────────────────────────────────────────────
    const cur = c.inventory?.currency ?? {};
    const currencies = {
      cp: cur.copper ?? 0,
      sp: cur.silver ?? 0,
      ep: cur.electrum ?? 0,
      gp: cur.gold ?? 0,
      pp: cur.platinum ?? 0,
    };

    // ── Proficiencies ─────────────────────────────────────────────────
    const rawProf = c.proficiencies ?? {};
    const proficiencies: string[] = [];
    if (rawProf.weapons?.length) proficiencies.push(`Weapons: ${rawProf.weapons.join(', ')}`);
    if (rawProf.armor?.length) proficiencies.push(`Armor: ${rawProf.armor.join(', ')}`);
    if (rawProf.tools?.length) proficiencies.push(`Tools: ${rawProf.tools.join(', ')}`);
    if (rawProf.languages?.length) proficiencies.push(`Languages: ${rawProf.languages.join(', ')}`);

    // ── Skill proficiencies ───────────────────────────────────────────
    // HeroDiary stores skills under each ability block.
    const HERO_DIARY_SKILL_MAP: Record<string, string> = {
      Acrobatics: 'Acrobatics',
      'Animal Handling': 'Animal_Handling',
      Arcana: 'Arcana',
      Athletics: 'Athletics',
      Deception: 'Deception',
      History: 'History',
      Insight: 'Insight',
      Intimidation: 'Intimidation',
      Investigation: 'Investigation',
      Medicine: 'Medicine',
      Nature: 'Nature',
      Perception: 'Perception',
      Performance: 'Performance',
      Persuasion: 'Persuasion',
      Religion: 'Religion',
      'Sleight of Hand': 'Sleight_of_Hand',
      Stealth: 'Stealth',
      Survival: 'Survival',
    };
    const skillProficiencies: ParsedSkillProficiency[] = [];
    for (const ab of abilities) {
      for (const sk of ab.skills ?? []) {
        if (sk.name === 'Saving Throws') continue;
        const canonical = HERO_DIARY_SKILL_MAP[sk.name];
        if (!canonical) continue;
        if (sk.skillLevel === 'proficient' || sk.skillLevel === 'expertise') {
          skillProficiencies.push({
            skillName: canonical,
            proficient: true,
            expertise: sk.skillLevel === 'expertise',
          });
        }
      }
    }

    // ── Attacks ─────────────────────────────────────────────────────────
    // HeroDiary stores attacks under c.attacks[] with full details:
    // name, category (Melee/Ranged), range, ability, proficient,
    // damage (dice), damageType, magicalModifier, etc.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rawAttacks: any[] = c.attacks ?? [];
    const attacks: ParsedAttack[] = rawAttacks.map((a) => {
      const atkAbility = a.ability ?? 'Strength';
      const abilityScore = getAbility(atkAbility);
      const abilityMod = abilityScore !== null ? Math.floor((abilityScore - 10) / 2) : 0;
      const profBonus = level !== null ? Math.floor((level - 1) / 4) + 2 : 2;
      const magicMod = (a.magicalModifier ?? 0) + (a.customAttackModifier ?? 0);
      const totalAtkBonus = abilityMod + (a.proficient ? profBonus : 0) + magicMod;

      return {
        name: a.name ?? 'Unknown Attack',
        attackBonus: (totalAtkBonus >= 0 ? '+' : '') + totalAtkBonus,
        damage: a.damage ?? '1d4',
        damageType: a.damageType ?? undefined,
        category: a.category === 'Ranged' ? 'Ranged' as const : 'Melee' as const,
        ability: atkAbility,
        proficient: a.proficient ?? true,
        magicBonus: a.magicalModifier ?? 0,
        range: a.range ?? undefined,
        notes: a.description ? flattenTipTapDoc(a.description) : undefined,
      };
    });

    // ── Features ──────────────────────────────────────────────────────
    // HeroDiary stores features under c.features[] with rich data:
    // name, description (TipTap doc), actionCategory, featureCategory, tracking, etc.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rawFeatures: any[] = c.features ?? [];
    const features: string[] = [];
    const parsedFeatures: ParsedCharacterPreview['parsedFeatures'] = [];

    // Map HeroDiary actionCategory to our actionType enum
    const mapActionCategory = (cat: string): 'action' | 'bonus_action' | 'reaction' | 'passive' | undefined => {
      switch (cat) {
        case 'Action': return 'action';
        case 'Bonus Action': return 'bonus_action';
        case 'Reaction': return 'reaction';
        case 'None': return 'passive';
        default: return undefined;
      }
    };

    // Map HeroDiary featureCategory to our source string
    const mapFeatureSource = (cat: string): string => {
      switch (cat) {
        case 'Species Trait': return 'race';
        case 'Class Feature': return 'class';
        case 'Feat': return 'feat';
        default: return 'other';
      }
    };

    for (const feat of rawFeatures) {
      const featureName = feat.name ?? 'Unknown Feature';
      const description = feat.description ? flattenTipTapDoc(feat.description) : undefined;
      const actionType = mapActionCategory(feat.actionCategory ?? 'None');
      const source = mapFeatureSource(feat.featureCategory ?? '');

      // Extract tracking info for uses
      let usesMax: number | undefined;
      let recharge: 'short_rest' | 'long_rest' | 'dawn' | 'none' | undefined;
      if (feat.tracking) {
        // For "Charisma Modifier" variant, compute from ability score
        if (feat.tracking.variant === 'Charisma Modifier') {
          usesMax = cha !== null ? Math.max(1, Math.floor((cha - 10) / 2)) : undefined;
        } else if (feat.tracking.variant === 'Number') {
          usesMax = feat.tracking.value ?? undefined;
        }
        // Determine recharge from restoreOn array
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const restoreOn: any[] = feat.tracking.restoreOn ?? [];
        if (restoreOn.some((r) => r.restoreOn === 'Short Rest')) {
          recharge = 'short_rest';
        } else if (restoreOn.some((r) => r.restoreOn === 'Long Rest')) {
          recharge = 'long_rest';
        } else if (restoreOn.some((r) => r.restoreOn === 'Dawn')) {
          recharge = 'dawn';
        }
      }

      // Build human-readable string for the features array
      const featureStr = description
        ? `* ${featureName}\n${description}`
        : `* ${featureName}`;
      features.push(featureStr);

      // Structured feature data
      parsedFeatures.push({
        name: featureName,
        description: description?.slice(0, 2000),
        actionType,
        source,
        usesMax,
        recharge,
      });
    }

    // ── Resources ──────────────────────────────────────────────────────
    // HeroDiary resources are separate from features — things like
    // "Misty Step - EL", "Bardic Inspiration" uses, item charges, etc.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rawResources: any[] = c.resources ?? [];
    const resources: ParsedResource[] = [];
    for (const res of rawResources) {
      const resName = res.name ?? 'Unknown Resource';
      const tracking = res.tracking;
      if (!tracking) continue;

      let max = tracking.value ?? 1;
      if (tracking.variant === 'Charisma Modifier' && cha !== null) {
        max = Math.max(1, Math.floor((cha - 10) / 2));
      }

      let recharge: 'short_rest' | 'long_rest' | 'dawn' | 'none' = 'none';
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const restoreOn: any[] = tracking.restoreOn ?? [];
      if (restoreOn.some((r) => r.restoreOn === 'Short Rest')) {
        recharge = 'short_rest';
      } else if (restoreOn.some((r) => r.restoreOn === 'Long Rest')) {
        recharge = 'long_rest';
      } else if (restoreOn.some((r) => r.restoreOn === 'Dawn')) {
        recharge = 'dawn';
      }

      resources.push({
        name: resName,
        max,
        current: max - (tracking.expended ?? 0),
        recharge,
      });
    }

    // ── Defenses ──────────────────────────────────────────────────────
    const defenses: string[] = Array.isArray(c.defenses) ? c.defenses.filter((d: unknown) => typeof d === 'string' && d.length > 0) : [];

    // ── Spells from HeroDiary ─────────────────────────────────────────
    // HeroDiary stores spells under c.spellCasting.spells[] with full data:
    // name, level, school, castingTime, range, components, duration,
    // concentration, ritual, prepared, alwaysPrepared, description (TipTap), etc.
    // Also supports older format: c.spellbook?.spells or c.spells
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rawSpells: any[] = c.spellCasting?.spells ?? c.spellbook?.spells ?? c.spells ?? [];
    const hdSpells: ParsedSpell[] = rawSpells.map((s) => ({
      name: s.name ?? 'Unknown Spell',
      level: s.level ?? 0,
      prepared: s.prepared ?? false,
      alwaysPrepared: s.alwaysPrepared ?? false,
      school: s.school ?? undefined,
      castingTime: s.castingTime ?? undefined,
      range: s.range ?? undefined,
      components: s.components ?? undefined,
      duration: s.duration ?? undefined,
      concentration: s.concentration ?? false,
      ritual: s.ritual ?? false,
      description: s.description ? flattenTipTapDoc(s.description) : undefined,
    }));

    // ── Spell slots ────────────────────────────────────────────────────
    // HeroDiary stores spell slots under c.spellCasting.slots with keys
    // "level1" through "level9", each having totalLongRest, currentLongRest,
    // totalShortRest, currentShortRest.
    const spellSlots: ParsedSpellSlot[] = [];
    if (c.spellCasting?.slots) {
      for (let lvl = 1; lvl <= 9; lvl++) {
        const slot = c.spellCasting.slots[`level${lvl}`];
        if (slot && (slot.totalLongRest > 0 || slot.totalShortRest > 0)) {
          spellSlots.push({
            level: lvl,
            total: (slot.totalLongRest ?? 0) + (slot.totalShortRest ?? 0),
            used: ((slot.totalLongRest ?? 0) - (slot.currentLongRest ?? 0)) +
                  ((slot.totalShortRest ?? 0) - (slot.currentShortRest ?? 0)),
          });
        }
      }
    }

    // Spellcasting ability
    const spellcastingAbility: string | undefined = c.spellCasting?.ability ?? undefined;

    const preview: ParsedCharacterPreview = {
      name,
      race,
      background,
      alignment,
      className,
      level,
      experiencePoints: null,
      hitPointsMax: maxHp,
      armorClass: ac,
      speed: speedWalk,
      speedMap: Object.keys(speedMap).length > 0 ? speedMap : undefined,
      proficiencyBonus: null,
      initiativeBonus: c.initiative ?? null,
      abilityScores: {
        strength: str,
        dexterity: dex,
        constitution: con,
        intelligence: int,
        wisdom: wis,
        charisma: cha,
      },
      saveProficiencies,
      skillProficiencies,
      spells: hdSpells,
      spellSlots: spellSlots.length > 0 ? spellSlots : undefined,
      spellcastingAbility,
      features,
      parsedFeatures,
      items,
      attacks,
      proficiencies,
      currencies,
      resources: resources.length > 0 ? resources : undefined,
      defenses: defenses.length > 0 ? defenses : undefined,
      jackOfAllTrades: jackOfAllTrades || undefined,
      parseConfidence: 0,
      warnings,
    };

    const keyFields = [name, race, className, level, maxHp, ac, str, dex, con, int, wis, cha];
    const found = keyFields.filter((v) => v !== null).length;
    preview.parseConfidence = Math.round((found / keyFields.length) * 100) / 100;

    if (!name) warnings.push('No character name found in JSON');

    job.status = 'done';
    job.preview = preview;
  } catch (err) {
    job.status = 'failed';
    job.error = err instanceof Error ? err.message : String(err);
  }
  job.updatedAt = new Date().toISOString();

  return { ...job };
}

/**
 * Get an existing job by ID.
 * Returns null if the job does not exist.
 */
export function getImportJob(userId: string, jobId: string): PdfImportJob | null {
  const job = jobStore.get(jobId);
  if (!job) return null;
  if (job.userId !== userId) return null; // do not leak other users' jobs
  return { ...job };
}

/**
 * Confirm an import job: create a Character record from the parsed preview.
 * Requires the job to be in "done" status.
 *
 * @returns The created CharacterDetailResponse.
 */
export async function confirmImportJob(
  userId: string,
  jobId: string,
  /** Caller may override or supplement parsed fields before confirming */
  overrides: {
    name?: string;
    race?: string;
    background?: string;
    alignment?: string;
    className?: string;
    level?: number;
    hitPointsMax?: number;
    armorClass?: number;
    abilityScores?: {
      strength?: number;
      dexterity?: number;
      constitution?: number;
      intelligence?: number;
      wisdom?: number;
      charisma?: number;
    };
  },
) {
  const job = jobStore.get(jobId);
  if (!job || job.userId !== userId) {
    throw new Error('Import job not found');
  }
  if (job.status !== 'done') {
    throw new Error(`Import job is not ready (status: ${job.status})`);
  }
  if (!job.preview) {
    throw new Error('Import job has no parsed preview');
  }

  const p = job.preview;

  // Merge parsed values with caller overrides
  const name = overrides.name ?? p.name ?? 'Unnamed Character';
  const race = overrides.race ?? p.race ?? undefined;
  const background = overrides.background ?? p.background ?? undefined;
  const alignment = overrides.alignment ?? p.alignment ?? undefined;
  const className = overrides.className ?? p.className ?? undefined;
  const level = overrides.level ?? p.level ?? undefined;
  const hitPointsMax = overrides.hitPointsMax ?? p.hitPointsMax ?? undefined;
  const armorClass = overrides.armorClass ?? p.armorClass ?? undefined;

  const mergedAbilityScores = {
    strength: overrides.abilityScores?.strength ?? p.abilityScores.strength ?? 10,
    dexterity: overrides.abilityScores?.dexterity ?? p.abilityScores.dexterity ?? 10,
    constitution: overrides.abilityScores?.constitution ?? p.abilityScores.constitution ?? 10,
    intelligence: overrides.abilityScores?.intelligence ?? p.abilityScores.intelligence ?? 10,
    wisdom: overrides.abilityScores?.wisdom ?? p.abilityScores.wisdom ?? 10,
    charisma: overrides.abilityScores?.charisma ?? p.abilityScores.charisma ?? 10,
  };

  // Create the character via the existing service
  const result = await charactersService.createCharacter(userId, {
    name,
    race,
    background,
    alignment,
    className,
    abilityScores: mergedAbilityScores,
  });

  // Apply level, HP, AC, speed, proficiencyBonus, initiativeBonus if extracted
  const updates: Parameters<typeof charactersService.updateCharacter>[2] = {};
  if (level !== undefined) updates.level = level;
  if (hitPointsMax !== undefined) {
    updates.hitPointsMax = hitPointsMax;
    updates.hitPointsCurrent = hitPointsMax;
  }
  if (armorClass !== undefined) updates.armorClass = armorClass;
  if (p.speedMap?.walk) {
    updates.speed = { walk: p.speedMap.walk, ...p.speedMap };
  } else if (p.speed !== null) {
    updates.speed = { walk: p.speed };
  }
  if (p.proficiencyBonus !== null) updates.proficiencyBonus = p.proficiencyBonus;
  if (p.initiativeBonus !== null) updates.initiativeBonus = p.initiativeBonus;
  // Apply save proficiencies from preview (map plain ability keys to SaveProficiencyMap keys)
  updates.saveProficiencies = {
    strengthSaveProficient: p.saveProficiencies.strength,
    dexteritySaveProficient: p.saveProficiencies.dexterity,
    constitutionSaveProficient: p.saveProficiencies.constitution,
    intelligenceSaveProficient: p.saveProficiencies.intelligence,
    wisdomSaveProficient: p.saveProficiencies.wisdom,
    charismaSaveProficient: p.saveProficiencies.charisma,
  };

  if (Object.keys(updates).length > 0) {
    await charactersService.updateCharacter(userId, result.character.id, updates);
  }

  const characterId = result.character.id;

  // ── Fix class level in character_classes (createCharacter defaults to 1) ──
  if (level !== undefined && level > 1 && className) {
    try {
      const db = (await import('../../db/index.js')).getDb();
      const dbModule = await import('../../db/index.js');
      const { eq } = await import('drizzle-orm');
      await db
        .update(dbModule.characterClasses)
        .set({ level })
        .where(eq(dbModule.characterClasses.characterId, characterId));
    } catch {
      // Non-fatal
    }
  }

  // ── Skill proficiencies ─────────────────────────────────────────────────
  if (p.skillProficiencies.length > 0) {
    try {
      await depthService.upsertSkills(userId, characterId, {
        skills: p.skillProficiencies.map((sp) => ({
          skillName: sp.skillName,
          proficient: sp.proficient,
          expertise: sp.expertise,
        })),
      });
    } catch {
      // Non-fatal
    }
  }

  // ── Spells — look up by name in the SRD, then add to character ──────────
  if (p.spells.length > 0) {
    const db = (await import('../../db/index.js')).getDb();
    const { srdSpells } = await import('../../db/index.js');
    const { ilike } = await import('drizzle-orm');
    for (const spell of p.spells) {
      try {
        // Strip suffixes like " - EL", " - Smocze Oko (3 ładunki)" for SRD lookup
        const cleanName = spell.name
          .replace(/\s*-\s*(EL|Smocze Oko|[^)]*\([^)]*\)).*$/i, '')
          .trim();

        // Find SRD spell by clean name (case-insensitive)
        const srdSpell = await db.query.srdSpells.findFirst({
          where: ilike(srdSpells.name, cleanName),
        });
        if (!srdSpell) continue; // Spell not in SRD — skip

        await depthService.addSpell(userId, characterId, {
          spellId: srdSpell.id,
          prepared: spell.prepared ?? false,
          alwaysPrepared: spell.alwaysPrepared ?? false,
          inSpellbook: true,
          known: true,
          source: spell.source ?? undefined,
        });
      } catch {
        // Skip spells that already exist or fail
      }
    }
  }

  // ── Features ───────────────────────────────────────────────────────────
  // Prefer structured parsedFeatures (from HeroDiary) over raw feature text blocks.
  if (p.parsedFeatures && p.parsedFeatures.length > 0) {
    for (const feat of p.parsedFeatures) {
      try {
        await depthService.createFeature(userId, characterId, {
          name: feat.name.slice(0, 80),
          description: feat.description?.slice(0, 2000) || undefined,
          source: feat.source ?? 'other',
          actionType: feat.actionType ?? undefined,
          usesMax: feat.usesMax ?? undefined,
          recharge: feat.recharge ?? undefined,
        });
      } catch {
        // Skip duplicates / errors
      }
    }
  } else {
    // Fallback: parse from raw feature text blocks (PDF import path)
    for (const featureText of p.features) {
      const trimmed = featureText.trim();
      if (!trimmed || trimmed.length < 3) continue;
      const nameMatch = trimmed.match(/^\*?\s*([^\n•]+?)(?:\s+•[^\n]*)?(?:\n|$)/);
      const featureName =
        nameMatch?.[1]
          ?.trim()
          .replace(/^[|=\s*]+/, '')
          .replace(/[|=\s*]+$/, '') ?? trimmed.slice(0, 80);
      if (!featureName || featureName.length < 2) continue;
      const featureDesc = trimmed.slice(trimmed.indexOf('\n') + 1).trim() || undefined;
      try {
        await depthService.createFeature(userId, characterId, {
          name: featureName.slice(0, 80),
          description: featureDesc?.slice(0, 2000) || undefined,
          source: 'class',
        });
      } catch {
        // Skip duplicates / errors
      }
    }
  }

  // ── Items ──────────────────────────────────────────────────────────────
  for (const item of p.items) {
    try {
      await depthService.addItem(userId, characterId, {
        customName: item.name,
        quantity: item.quantity,
        equipped: item.equipped ?? false,
        attuned: item.attuned ?? false,
        notes: item.description?.slice(0, 500) || undefined,
      });
    } catch {
      // Skip
    }
  }

  // ── Attacks ────────────────────────────────────────────────────────────
  for (const attack of p.attacks) {
    try {
      // If we have structured data from HeroDiary, use it directly
      if (attack.category || attack.ability) {
        const abilityMap: Record<string, 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha'> = {
          Strength: 'str', Dexterity: 'dex', Constitution: 'con',
          Intelligence: 'int', Wisdom: 'wis', Charisma: 'cha',
        };
        const attackTypeMap: Record<string, 'melee_weapon' | 'ranged_weapon'> = {
          Melee: 'melee_weapon', Ranged: 'ranged_weapon',
        };

        await depthService.createAttack(userId, characterId, {
          name: attack.name,
          attackType: attackTypeMap[attack.category ?? 'Melee'] ?? 'melee_weapon',
          ability: abilityMap[attack.ability ?? 'Strength'] ?? 'str',
          proficient: attack.proficient ?? true,
          magicBonus: attack.magicBonus ?? 0,
          damageDice: attack.damage,
          damageType: attack.damageType ?? undefined,
          reachRange: attack.range ?? undefined,
          notes: attack.notes ?? undefined,
        });
      } else {
        // Fallback: parse from damage string "1d4+2 Piercing"
        const dmgParts = attack.damage.split(' ');
        const damageDice = dmgParts[0] ?? '1d4';
        const damageType = attack.damageType ?? (dmgParts.slice(1).join(' ') || undefined);
        await depthService.createAttack(userId, characterId, {
          name: attack.name,
          damageDice,
          damageType,
          notes: attack.notes,
          proficient: true,
        });
      }
    } catch {
      // Skip
    }
  }

  // ── Resources ─────────────────────────────────────────────────────────
  if (p.resources?.length) {
    for (const res of p.resources) {
      try {
        await depthService.createResource(userId, characterId, {
          name: res.name,
          max: res.max,
          current: res.current,
          recharge: res.recharge,
        });
      } catch {
        // Skip
      }
    }
  }

  // ── Proficiencies ──────────────────────────────────────────────────────
  for (const prof of p.proficiencies) {
    try {
      await depthService.addProficiency(userId, characterId, {
        type: 'other',
        name: prof,
      });
    } catch {
      // Skip
    }
  }

  // ── Spell slots (standard + pact magic) ────────────────────────────────
  // Prefer spellSlots from the preview (HeroDiary format) over pactSlots
  const slotsToCreate = p.spellSlots ?? p.pactSlots?.map((s) => ({ ...s, used: 0 }));
  if (slotsToCreate?.length) {
    const db = (await import('../../db/index.js')).getDb();
    const { characterSpellSlots } = await import('../../db/index.js');
    for (const slot of slotsToCreate) {
      try {
        await db
          .insert(characterSpellSlots)
          .values({ characterId, slotLevel: slot.level, total: slot.total, used: slot.used ?? 0 })
          .onConflictDoUpdate({
            target: [characterSpellSlots.characterId, characterSpellSlots.slotLevel],
            set: { total: slot.total, used: slot.used ?? 0 },
          });
      } catch {
        // Skip
      }
    }
  }

  // ── Currencies ─────────────────────────────────────────────────────────
  const { cp, sp, ep, gp, pp } = p.currencies;
  if (cp > 0 || sp > 0 || ep > 0 || gp > 0 || pp > 0) {
    try {
      await depthService.updateCurrencies(userId, characterId, {
        copper: p.currencies.cp,
        silver: p.currencies.sp,
        electrum: p.currencies.ep,
        gold: p.currencies.gp,
        platinum: p.currencies.pp,
      });
    } catch {
      // Try to create the currency record if it doesn't exist yet
      try {
        const db = (await import('../../db/index.js')).getDb();
        const { characterCurrencies } = await import('../../db/index.js');
        await db
          .insert(characterCurrencies)
          .values({
            characterId,
            copper: cp,
            silver: sp,
            electrum: ep,
            gold: gp,
            platinum: pp,
          })
          .onConflictDoUpdate({
            target: [characterCurrencies.characterId],
            set: { copper: cp, silver: sp, electrum: ep, gold: gp, platinum: pp },
          });
      } catch {
        // Skip entirely
      }
    }
  }

  // Mark job as consumed (prevent double-confirm)
  job.status = 'failed';
  job.error = 'Job already confirmed — character created';
  job.updatedAt = new Date().toISOString();

  // Return the fresh character detail
  return charactersService.getCharacter(userId, characterId);
}

// ── Store cleanup utility (used in tests / health checks) ─────────────────

/** Remove jobs older than `maxAgeMs` milliseconds. */
export function pruneOldJobs(maxAgeMs = 30 * 60 * 1000): number {
  const cutoff = Date.now() - maxAgeMs;
  let removed = 0;
  for (const [id, job] of jobStore.entries()) {
    if (new Date(job.createdAt).getTime() < cutoff) {
      jobStore.delete(id);
      removed++;
    }
  }
  return removed;
}
