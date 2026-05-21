// ---------------------------------------------------------------------------
// Drizzle schema — encounters — Phase E
// ---------------------------------------------------------------------------

import { pgTable, uuid, varchar, text, jsonb, timestamp, index } from 'drizzle-orm/pg-core';
import { campaigns } from './campaigns.js';

export interface EncounterMonster {
  name: string;
  cr: string;
  count: number;
  source?: string;
  monsterId?: string; // FK to campaign_content if from content library
}

export const encounters = pgTable(
  'encounters',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaigns.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 255 }).notNull(),
    description: text('description'),
    /** JSONB: EncounterMonster[] */
    monsters: jsonb('monsters').notNull().default([]),
    /** Calculated difficulty: trivial | easy | medium | hard | deadly */
    difficulty: text('difficulty'),
    /** Total XP (raw, not adjusted) */
    totalXp: text('total_xp'),
    /** Environment/terrain notes */
    environment: text('environment'),
    /** Tactics/notes for DM */
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('encounters_campaign_id_idx').on(t.campaignId)],
);
