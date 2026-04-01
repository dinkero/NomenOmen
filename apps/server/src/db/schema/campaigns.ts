// ---------------------------------------------------------------------------
// Drizzle schema — campaigns table — Milestone 1
// ---------------------------------------------------------------------------

import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  jsonb,
  index,
} from 'drizzle-orm/pg-core';
import { users } from './users.js';

export const campaigns = pgTable(
  'campaigns',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: varchar('name', { length: 255 }).notNull(),
    description: text('description'),
    dmUserId: uuid('dm_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    inviteCode: varchar('invite_code', { length: 20 }).notNull().unique(),
    /** TEXT column with application-level enum: 'active' | 'paused' | 'completed' */
    status: text('status').notNull().default('active'),
    /** JSONB for house-rules / variant toggles */
    settings: jsonb('settings').notNull().default({}),
    /** TEXT column: 'xp' | 'milestone' */
    levelingMode: text('leveling_mode').notNull().default('xp'),
    /** Currently active map for the campaign session (nullable). */
    activeMapId: uuid('active_map_id'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index('campaigns_dm_user_id_idx').on(t.dmUserId)],
);
