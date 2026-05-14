// ---------------------------------------------------------------------------
// Content Library Zod schemas — 5etools campaign content system
// ---------------------------------------------------------------------------

import { z } from 'zod';

export const contentTypeSchema = z.enum([
  'spell', 'monster', 'item', 'base_item', 'class', 'subclass',
  'class_feature', 'subclass_feature', 'race', 'background', 'feat',
  'condition', 'optional_feature', 'deity', 'action', 'variant_rule',
  'vehicle', 'trap_hazard', 'reward', 'loot_table', 'encounter_table',
]);

export const contentImportRequestSchema = z.object({
  sources: z.array(z.string().min(1)).min(1).max(50),
});

export const contentBrowseQuerySchema = z.object({
  search: z.string().max(200).optional(),
  source: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  // Spell filters
  level: z.coerce.number().int().min(0).max(9).optional(),
  school: z.string().optional(),
  concentration: z.coerce.boolean().optional(),
  ritual: z.coerce.boolean().optional(),
  className: z.string().optional(),
  // Monster filters
  crMin: z.string().optional(),
  crMax: z.string().optional(),
  monsterType: z.string().optional(),
  // Item filters
  rarity: z.string().optional(),
  itemType: z.string().optional(),
  requiresAttunement: z.coerce.boolean().optional(),
});

export const contentOverrideRequestSchema = z.object({
  overrideData: z.record(z.unknown()),
});

export type ContentImportRequestSchema = z.infer<typeof contentImportRequestSchema>;
export type ContentBrowseQuerySchema = z.infer<typeof contentBrowseQuerySchema>;
export type ContentOverrideRequestSchema = z.infer<typeof contentOverrideRequestSchema>;
