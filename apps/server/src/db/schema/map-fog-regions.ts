// ---------------------------------------------------------------------------
// Drizzle schema — map_fog_regions table — Milestones 3-4
// ---------------------------------------------------------------------------

import {
  pgTable,
  uuid,
  text,
  boolean,
  timestamp,
  jsonb,
  index,
} from 'drizzle-orm/pg-core';
import { maps } from './maps.js';

export const mapFogRegions = pgTable(
  'map_fog_regions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    mapId: uuid('map_id')
      .notNull()
      .references(() => maps.id, { onDelete: 'cascade' }),
    /** TEXT column: 'polygon' | 'rectangle' | 'circle' */
    shape: text('shape').notNull().default('polygon'),
    /** JSONB array of {x, y} points — polygon vertices or bounding coords. */
    points: jsonb('points').notNull().default([]),
    /** Whether this region is currently revealed to players. */
    revealed: boolean('revealed').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index('map_fog_regions_map_id_idx').on(t.mapId)],
);
