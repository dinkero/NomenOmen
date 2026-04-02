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

// ── Job types ──────────────────────────────────────────────────────────────

export type JobStatus = 'pending' | 'processing' | 'done' | 'failed';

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
  abilityScores: {
    strength: number | null;
    dexterity: number | null;
    constitution: number | null;
    intelligence: number | null;
    wisdom: number | null;
    charisma: number | null;
  };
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
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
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
    'Lawful Good', 'Neutral Good', 'Chaotic Good',
    'Lawful Neutral', 'True Neutral', 'Chaotic Neutral',
    'Lawful Evil', 'Neutral Evil', 'Chaotic Evil',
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
    'Artificer', 'Barbarian', 'Bard', 'Cleric', 'Druid', 'Fighter',
    'Monk', 'Paladin', 'Ranger', 'Rogue', 'Sorcerer',
    'Warlock', 'Wizard', 'Blood Hunter',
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
  return {
    strength:     extractIntField(text, /strength[\s:]+(\d+)/i),
    dexterity:    extractIntField(text, /dexterity[\s:]+(\d+)/i),
    constitution: extractIntField(text, /constitution[\s:]+(\d+)/i),
    intelligence: extractIntField(text, /intelligence[\s:]+(\d+)/i),
    wisdom:       extractIntField(text, /wisdom[\s:]+(\d+)/i),
    charisma:     extractIntField(text, /charisma[\s:]+(\d+)/i),
  };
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
export function parseCharacterSheetText(
  text: string,
  fileName: string,
): ParsedCharacterPreview {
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
    extractIntField(text, /(?:class|warlock|wizard|fighter|rogue|cleric|bard|druid|paladin|ranger|barbarian|monk|sorcerer|warlock|artificer)\s+(\d+)/i);
  if (!level) warnings.push('Could not extract level from PDF');

  const experiencePoints = extractIntField(
    text,
    /(?:experience\s+points?|exp|xp)[\s:]+(\d+)/i,
  );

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
    warnings.push(
      `Could not extract ability scores: ${missingAbilities.join(', ')}`,
    );
  }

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
    abilityScores,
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
 * Get an existing job by ID.
 * Returns null if the job does not exist.
 */
export function getImportJob(
  userId: string,
  jobId: string,
): PdfImportJob | null {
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
    strength: (overrides.abilityScores?.strength ?? p.abilityScores.strength ?? 10),
    dexterity: (overrides.abilityScores?.dexterity ?? p.abilityScores.dexterity ?? 10),
    constitution: (overrides.abilityScores?.constitution ?? p.abilityScores.constitution ?? 10),
    intelligence: (overrides.abilityScores?.intelligence ?? p.abilityScores.intelligence ?? 10),
    wisdom: (overrides.abilityScores?.wisdom ?? p.abilityScores.wisdom ?? 10),
    charisma: (overrides.abilityScores?.charisma ?? p.abilityScores.charisma ?? 10),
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

  // Apply level, HP, AC if extracted
  if (level !== undefined || hitPointsMax !== undefined || armorClass !== undefined) {
    const updates: Parameters<typeof charactersService.updateCharacter>[2] = {};
    if (level !== undefined) updates.level = level;
    if (hitPointsMax !== undefined) {
      updates.hitPointsMax = hitPointsMax;
      updates.hitPointsCurrent = hitPointsMax;
    }
    if (armorClass !== undefined) updates.armorClass = armorClass;

    if (Object.keys(updates).length > 0) {
      await charactersService.updateCharacter(userId, result.character.id, updates);
    }
  }

  // Mark job as consumed (prevent double-confirm)
  job.status = 'failed';
  job.error = 'Job already confirmed — character created';
  job.updatedAt = new Date().toISOString();

  // Return the fresh character detail
  return charactersService.getCharacter(userId, result.character.id);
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
