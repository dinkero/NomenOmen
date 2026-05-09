// ---------------------------------------------------------------------------
// Drizzle schema — campaign_shops table — Milestone 5
// ---------------------------------------------------------------------------

import {
  pgTable,
  uuid,
  varchar,
  boolean,
  jsonb,
  timestamp,
  index,
} from 'drizzle-orm/pg-core';
import { campaigns } from './campaigns.js';

/**
 * One shop per campaign (upsert pattern).
 * Stock is stored as a JSONB array of ShopStockItem objects.
 */
export const campaignShops = pgTable(
  'campaign_shops',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaigns.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 255 }).notNull().default('General Store'),
    isOpen: boolean('is_open').notNull().default(false),
    /** JSONB: ShopStockItem[] */
    stock: jsonb('stock').notNull().default([]),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('campaign_shops_campaign_id_idx').on(t.campaignId)],
);
