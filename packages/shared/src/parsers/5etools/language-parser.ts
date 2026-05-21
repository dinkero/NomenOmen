// ---------------------------------------------------------------------------
// Language parser — 5etools languages.json — Phase F
// ---------------------------------------------------------------------------

import { entriesToText } from './entries.js';
import { isSrdContent } from './source-registry.js';

export interface NormalizedLanguage {
  name: string;
  source: string;
  type: 'standard' | 'exotic' | 'secret' | 'other';
  typicalSpeakers?: string[];
  script?: string;
  description: string;
  isSrd: boolean;
}

export function parseLanguage(lang: Record<string, unknown>): NormalizedLanguage {
  const entries = (lang['entries'] as unknown[]) ?? [];
  const typicalSpeakers = lang['typicalSpeakers'] as string[] | undefined;

  return {
    name: String(lang['name'] ?? 'Unknown'),
    source: String(lang['source'] ?? 'Unknown'),
    type: (lang['type'] as 'standard' | 'exotic' | 'secret') ?? 'other',
    typicalSpeakers,
    script: lang['script'] as string | undefined,
    description: entriesToText(entries),
    isSrd: isSrdContent(lang as Record<string, unknown> & { srd?: boolean }),
  };
}
