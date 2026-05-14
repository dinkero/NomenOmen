// ---------------------------------------------------------------------------
// Drizzle schema — campaign_content table — 5etools content library
// ---------------------------------------------------------------------------

import {
  pgTable, uuid, text, jsonb, boolean, timestamp, uniqueIndex, index
} from 'drizzle-orm/pg-core';
import { campaigns } from './campaigns.js';

export const campaignContent = pgTable(
  'campaign_content',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaigns.id, { onDelete: 'cascade' }),
    contentType: text('content_type').notNull(),
    source: text('source').notNull(),
    name: text('name').notNull(),
    data: jsonb('data').notNull(),
    overrideData: jsonb('override_data'),
    edition: text('edition'),
    isSrd: boolean('is_srd').default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('campaign_content_unique_idx').on(t.campaignId, t.contentType, t.name, t.source),
    index('campaign_content_type_idx').on(t.campaignId, t.contentType),
    index('campaign_content_source_idx').on(t.campaignId, t.source),
    index('campaign_content_name_idx').on(t.name),
  ],
);
