// ---------------------------------------------------------------------------
// Drizzle schema — campaign_players junction table — Milestone 1
// ---------------------------------------------------------------------------

import {
  pgTable,
  uuid,
  text,
  timestamp,
  primaryKey,
  index,
} from 'drizzle-orm/pg-core';
import { users } from './users.js';
import { campaigns } from './campaigns.js';
// Forward reference for characters – Drizzle allows nullable FK without table import
// We define the FK manually to avoid circular imports.

export const campaignPlayers = pgTable(
  'campaign_players',
  {
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaigns.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** Nullable FK to characters – set when player assigns a character */
    characterId: uuid('character_id'),
    /** TEXT column: 'dm' | 'player' */
    role: text('role').notNull().default('player'),
    joinedAt: timestamp('joined_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.campaignId, t.userId] }),
    index('campaign_players_user_id_idx').on(t.userId),
  ],
);
