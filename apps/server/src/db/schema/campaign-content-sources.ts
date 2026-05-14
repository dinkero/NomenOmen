// ---------------------------------------------------------------------------
// Drizzle schema — campaign_content_sources table — tracks imported books
// ---------------------------------------------------------------------------

import {
  pgTable, uuid, text, jsonb, timestamp, uniqueIndex
} from 'drizzle-orm/pg-core';
import { campaigns } from './campaigns.js';

export const campaignContentSources = pgTable(
  'campaign_content_sources',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaigns.id, { onDelete: 'cascade' }),
    source: text('source').notNull(),
    sourceName: text('source_name').notNull(),
    sourceGroup: text('source_group'),
    importedAt: timestamp('imported_at', { withTimezone: true }).notNull().defaultNow(),
    contentCounts: jsonb('content_counts'),
  },
  (t) => [
    uniqueIndex('campaign_content_sources_unique_idx').on(t.campaignId, t.source),
  ],
);
