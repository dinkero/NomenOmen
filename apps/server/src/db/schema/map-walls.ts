// ---------------------------------------------------------------------------
// Drizzle schema — map_walls table — Milestones 3-4
// ---------------------------------------------------------------------------

import {
  pgTable,
  uuid,
  text,
  real,
  boolean,
  timestamp,
  index,
} from 'drizzle-orm/pg-core';
import { maps } from './maps.js';

export const mapWalls = pgTable(
  'map_walls',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    mapId: uuid('map_id')
      .notNull()
      .references(() => maps.id, { onDelete: 'cascade' }),
    /** TEXT column: 'wall' | 'door' | 'window' | 'invisible' */
    wallType: text('wall_type').notNull().default('wall'),
    /** TEXT column: 'closed' | 'open' | 'locked' — only relevant for door type. */
    doorState: text('door_state'),
    /** Start point X of the wall segment. */
    startX: real('start_x').notNull(),
    /** Start point Y of the wall segment. */
    startY: real('start_y').notNull(),
    /** End point X of the wall segment. */
    endX: real('end_x').notNull(),
    /** End point Y of the wall segment. */
    endY: real('end_y').notNull(),
    /** Whether this wall blocks vision (line-of-sight). */
    blocksVision: boolean('blocks_vision').notNull().default(true),
    /** Whether this wall blocks movement. */
    blocksMovement: boolean('blocks_movement').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index('map_walls_map_id_idx').on(t.mapId)],
);
