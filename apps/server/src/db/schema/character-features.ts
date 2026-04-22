// ---------------------------------------------------------------------------
// Drizzle schema — character_features table — Milestone 2
// ---------------------------------------------------------------------------

import { pgTable, uuid, varchar, integer, text, index } from 'drizzle-orm/pg-core';
import { characters } from './characters.js';

/**
 * Class features, racial traits, feat benefits with optional use tracking.
 * recharge TEXT column: short_rest | long_rest | dawn | none
 * action_type TEXT column: action | bonus_action | reaction | passive (null = uncategorized)
 */
export const characterFeatures = pgTable(
  'character_features',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    characterId: uuid('character_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 255 }).notNull(),
    description: text('description'),
    /** "class", "race", "feat", "background" */
    source: varchar('source', { length: 100 }),
    /** Null = unlimited uses */
    usesMax: integer('uses_max'),
    usesRemaining: integer('uses_remaining'),
    /** TEXT: short_rest | long_rest | dawn | none */
    recharge: text('recharge').notNull().default('none'),
    /** TEXT: action | bonus_action | reaction | passive (null = uncategorized) */
    actionType: text('action_type'),
  },
  (t) => [index('character_features_character_id_idx').on(t.characterId)],
);
