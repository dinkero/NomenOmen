// ---------------------------------------------------------------------------
// Cult & Boon parser — 5etools cultsboons.json — Phase F
// ---------------------------------------------------------------------------

import { entriesToText } from './entries.js';
import { isSrdContent } from './source-registry.js';

export interface NormalizedCultBoon {
  name: string;
  source: string;
  type: 'cult' | 'boon';
  description: string;
  isSrd: boolean;
}

export function parseCult(cult: Record<string, unknown>): NormalizedCultBoon {
  const entries = (cult['entries'] as unknown[]) ?? [];
  return {
    name: String(cult['name'] ?? 'Unknown'),
    source: String(cult['source'] ?? 'Unknown'),
    type: 'cult',
    description: entriesToText(entries),
    isSrd: isSrdContent(cult as Record<string, unknown> & { srd?: boolean }),
  };
}

export function parseBoon(boon: Record<string, unknown>): NormalizedCultBoon {
  const entries = (boon['entries'] as unknown[]) ?? [];
  return {
    name: String(boon['name'] ?? 'Unknown'),
    source: String(boon['source'] ?? 'Unknown'),
    type: 'boon',
    description: entriesToText(entries),
    isSrd: isSrdContent(boon as Record<string, unknown> & { srd?: boolean }),
  };
}
