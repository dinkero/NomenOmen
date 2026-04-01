// ---------------------------------------------------------------------------
// Drizzle schema — terrain_zones table — Milestones 3-4
// ---------------------------------------------------------------------------

import {
  pgTable,
  uuid,
  text,
  varchar,
  real,
  timestamp,
  jsonb,
  index,
} from 'drizzle-orm/pg-core';
import { maps } from './maps.js';

export const terrainZones = pgTable(
  'terrain_zones',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    mapId: uuid('map_id')
      .notNull()
      .references(() => maps.id, { onDelete: 'cascade' }),
    /** TEXT column: 'polygon' | 'rectangle' | 'circle' */
    shape: text('shape').notNull().default('polygon'),
    /** JSONB array of {x, y} points — polygon vertices or bounding coords. */
    points: jsonb('points').notNull().default([]),
    /** TEXT column: 'normal' | 'difficult' | 'impassable' */
    difficulty: text('difficulty').notNull().default('normal'),
    /** Optional display label (e.g. 'Lava', 'Water'). */
    label: varchar('label', { length: 255 }),
    /** CSS colour string for rendering overlay. */
    color: varchar('color', { length: 30 }).notNull().default('#00ff00'),
    /** Opacity 0-1. */
    opacity: real('opacity').notNull().default(0.3),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index('terrain_zones_map_id_idx').on(t.mapId)],
);
