import type { FivetoolsCondition } from './types.js';
import type { NormalizedCondition } from './normalized-types.js';
import { entriesToText } from './entries.js';
import { isSrdContent } from './source-registry.js';

export function parseCondition(condition: FivetoolsCondition): NormalizedCondition {
  const entries = (condition.entries ?? []) as unknown[];
  const description = entriesToText(entries);

  return {
    name: condition.name,
    source: condition.source ?? 'Unknown',
    description,
    isSrd: isSrdContent(condition),
  };
}
