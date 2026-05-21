// ---------------------------------------------------------------------------
// Bastion parser — 5etools bastions.json — Phase F
// 2024 DMG bastion facility management
// ---------------------------------------------------------------------------

import { entriesToText } from './entries.js';
import { isSrdContent } from './source-registry.js';

export interface NormalizedBastion {
  name: string;
  source: string;
  level?: number;
  type?: string;
  prerequisite?: string;
  description: string;
  isSrd: boolean;
}

export function parseBastion(bastion: Record<string, unknown>): NormalizedBastion {
  const entries = (bastion['entries'] as unknown[]) ?? [];
  const prereqRaw = bastion['prerequisite'];
  let prerequisite: string | undefined;
  if (Array.isArray(prereqRaw) && prereqRaw.length > 0) {
    const first = prereqRaw[0] as Record<string, unknown>;
    prerequisite = first['level'] ? `Level ${first['level']}` : undefined;
  }

  return {
    name: String(bastion['name'] ?? 'Unknown'),
    source: String(bastion['source'] ?? 'Unknown'),
    level: bastion['level'] as number | undefined,
    type: bastion['type'] as string | undefined,
    prerequisite,
    description: entriesToText(entries),
    isSrd: isSrdContent(bastion as Record<string, unknown> & { srd?: boolean }),
  };
}
