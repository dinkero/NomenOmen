// ---------------------------------------------------------------------------
// Drizzle schema — light_sources table — Milestones 3-4
// ---------------------------------------------------------------------------

import {
  pgTable,
  uuid,
  text,
  varchar,
  real,
  timestamp,
  index,
} from 'drizzle-orm/pg-core';
import { maps } from './maps.js';
import { mapTokens } from './map-tokens.js';

export const lightSources = pgTable(
  'light_sources',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    mapId: uuid('map_id')
      .notNull()
      .references(() => maps.id, { onDelete: 'cascade' }),
    /** Optional token this light is attached to. */
    tokenId: uuid('token_id').references(() => mapTokens.id, {
      onDelete: 'set null',
    }),
    /** TEXT column: 'bright' | 'dim' | 'dark' */
    lightType: text('light_type').notNull().default('bright'),
    /** Position X of the light origin. */
    positionX: real('position_x').notNull().default(0),
    /** Position Y of the light origin. */
    positionY: real('position_y').notNull().default(0),
    /** Bright-light radius in grid cells. */
    brightRadius: real('bright_radius').notNull().default(4),
    /** Dim-light radius in grid cells (extends beyond bright). */
    dimRadius: real('dim_radius').notNull().default(8),
    /** CSS colour string (e.g. '#ffa500'). */
    color: varchar('color', { length: 30 }).notNull().default('#ffffff'),
    /** Opacity 0-1. */
    intensity: real('intensity').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index('light_sources_map_id_idx').on(t.mapId),
    index('light_sources_token_id_idx').on(t.tokenId),
  ],
);
