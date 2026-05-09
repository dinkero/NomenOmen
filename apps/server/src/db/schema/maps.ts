// ---------------------------------------------------------------------------
// Drizzle schema — maps table — Milestones 3-4
// ---------------------------------------------------------------------------

import {
  pgTable,
  uuid,
  varchar,
  text,
  integer,
  real,
  boolean,
  timestamp,
  index,
} from 'drizzle-orm/pg-core';
import { campaigns } from './campaigns.js';

export const maps = pgTable(
  'maps',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaigns.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 255 }).notNull(),
    /** Background image URL (uploaded asset). */
    imageUrl: text('image_url'),
    /** Width in grid cells. */
    gridWidth: integer('grid_width').notNull().default(30),
    /** Height in grid cells. */
    gridHeight: integer('grid_height').notNull().default(30),
    /** Pixel size of one grid cell (default 70). */
    gridCellPx: integer('grid_cell_px').notNull().default(70),
    /** D&D 5e feet per grid cell (5 = standard, 10, 15, 25, 50). */
    gridCellFeet: integer('grid_cell_feet').notNull().default(5),
    /** TEXT column: 'square' | 'hex_horizontal' | 'hex_vertical' | 'none' */
    gridType: text('grid_type').notNull().default('square'),
    /** Whether fog-of-war is enabled for this map. */
    fogEnabled: boolean('fog_enabled').notNull().default(false),
    /** Sort order within campaign. */
    sortOrder: integer('sort_order').notNull().default(0),
    /** Horizontal pixel offset of the grid origin (for aligning grid to map art). */
    gridOffsetX: integer('grid_offset_x').notNull().default(0),
    /** Vertical pixel offset of the grid origin (for aligning grid to map art). */
    gridOffsetY: integer('grid_offset_y').notNull().default(0),
    /** Grid line opacity (0–1). Default 0.45. Persisted so all clients see same opacity. */
    gridOpacity: real('grid_opacity').notNull().default(0.45),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('maps_campaign_id_idx').on(t.campaignId)],
);
