// ---------------------------------------------------------------------------
// Object parser — 5etools objects.json — Phase F
// Siege weapons, animated objects, etc.
// ---------------------------------------------------------------------------

import { entriesToText } from './entries.js';
import { isSrdContent } from './source-registry.js';

export interface NormalizedObject {
  name: string;
  source: string;
  size: string;
  ac: number;
  hp: number;
  speed?: number;
  immunities?: string[];
  description: string;
  isSrd: boolean;
}

export function parseObject(obj: Record<string, unknown>): NormalizedObject {
  const entries = (obj['entries'] as unknown[]) ?? [];
  const acRaw = obj['ac'];
  const ac = typeof acRaw === 'number' ? acRaw : (typeof acRaw === 'object' && acRaw !== null ? ((acRaw as Record<string, unknown>)['ac'] as number ?? 10) : 10);

  return {
    name: String(obj['name'] ?? 'Unknown'),
    source: String(obj['source'] ?? 'Unknown'),
    size: String(obj['size'] ?? 'Large'),
    ac,
    hp: (obj['hp'] as number) ?? 0,
    speed: obj['speed'] as number | undefined,
    immunities: obj['immune'] as string[] | undefined,
    description: entriesToText(entries),
    isSrd: isSrdContent(obj as Record<string, unknown> & { srd?: boolean }),
  };
}
