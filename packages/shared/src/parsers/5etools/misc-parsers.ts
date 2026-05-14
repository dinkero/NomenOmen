import { entriesToText } from './entries.js';
import { isSrdContent } from './source-registry.js';

type SrdEntity = {
  srd?: boolean;
  srd52?: boolean;
  basicRules?: boolean;
  basicRules2024?: boolean;
};

type SimpleResult = {
  name: string;
  source: string;
  description: string;
  isSrd: boolean;
};

/**
 * Parse an action (e.g., from actions.json).
 * Simple passthrough that converts entries to text.
 */
export function parseAction(
  entity: { name: string; source?: string; entries?: unknown[] } & SrdEntity
): SimpleResult {
  const entries = (entity.entries ?? []) as unknown[];
  return {
    name: entity.name,
    source: entity.source ?? 'Unknown',
    description: entriesToText(entries),
    isSrd: isSrdContent(entity),
  };
}

/**
 * Parse a variant rule (e.g., from variantrules.json).
 * Simple passthrough that converts entries to text.
 */
export function parseVariantRule(
  entity: { name: string; source?: string; entries?: unknown[] } & SrdEntity
): SimpleResult {
  const entries = (entity.entries ?? []) as unknown[];
  return {
    name: entity.name,
    source: entity.source ?? 'Unknown',
    description: entriesToText(entries),
    isSrd: isSrdContent(entity),
  };
}

/**
 * Parse a disease (from conditionsdiseases.json diseases array).
 */
export function parseDisease(
  entity: { name: string; source?: string; entries?: unknown[] } & SrdEntity
): SimpleResult {
  const entries = (entity.entries ?? []) as unknown[];
  return {
    name: entity.name,
    source: entity.source ?? 'Unknown',
    description: entriesToText(entries),
    isSrd: isSrdContent(entity),
  };
}

/**
 * Parse a hazard (from trapshazards.json).
 */
export function parseHazard(
  entity: { name: string; source?: string; entries?: unknown[] } & SrdEntity
): SimpleResult {
  const entries = (entity.entries ?? []) as unknown[];
  return {
    name: entity.name,
    source: entity.source ?? 'Unknown',
    description: entriesToText(entries),
    isSrd: isSrdContent(entity),
  };
}

/**
 * Parse a trap (from trapshazards.json).
 */
export function parseTrap(
  entity: { name: string; source?: string; entries?: unknown[] } & SrdEntity
): SimpleResult {
  const entries = (entity.entries ?? []) as unknown[];
  return {
    name: entity.name,
    source: entity.source ?? 'Unknown',
    description: entriesToText(entries),
    isSrd: isSrdContent(entity),
  };
}
