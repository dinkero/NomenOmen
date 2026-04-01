// ---------------------------------------------------------------------------
// Drizzle schema — character_resources table — Milestone 2
// ---------------------------------------------------------------------------

import { pgTable, uuid, varchar, integer, text, index } from 'drizzle-orm/pg-core';
import { characters } from './characters.js';

/**
 * Tracks class resources: Ki Points, Rage, Bardic Inspiration,
 * Sorcery Points, Channel Divinity, Wild Shape, etc.
 * recharge TEXT column: short_rest | long_rest | dawn | none
 */
export const characterResources = pgTable(
  'character_resources',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    characterId: uuid('character_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 100 }).notNull(),
    current: integer('current').notNull().default(0),
    max: integer('max').notNull().default(0),
    /** TEXT: short_rest | long_rest | dawn | none */
    recharge: text('recharge').notNull().default('long_rest'),
    /** Class or subclass that grants this resource */
    source: varchar('source', { length: 100 }),
  },
  (t) => [index('character_resources_character_id_idx').on(t.characterId)],
);
