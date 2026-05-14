import type { FivetoolsDeity } from './types.js';
import type { NormalizedDeity } from './normalized-types.js';
import { entriesToText } from './entries.js';
import { isSrdContent } from './source-registry.js';

export function parseDeity(deity: FivetoolsDeity): NormalizedDeity {
  const entries = (deity.entries ?? []) as unknown[];
  const description = entriesToText(entries);

  return {
    name: deity.name,
    source: deity.source ?? 'Unknown',
    pantheon: deity.pantheon,
    alignment: deity.alignment && deity.alignment.length > 0 ? deity.alignment : undefined,
    domains: deity.domains && deity.domains.length > 0 ? deity.domains : undefined,
    symbol: deity.symbol,
    description,
    isSrd: isSrdContent(deity),
  };
}
