// ---------------------------------------------------------------------------
// Drizzle schema — character_proficiencies table — Milestone 2
// ---------------------------------------------------------------------------

import { pgTable, uuid, varchar, text, index } from 'drizzle-orm/pg-core';
import { characters } from './characters.js';

/**
 * Tracks weapon, armor, tool, language, and other proficiencies.
 * type TEXT column: weapon | armor | tool | language | other
 */
export const characterProficiencies = pgTable(
  'character_proficiencies',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    characterId: uuid('character_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    /** TEXT: weapon | armor | tool | language | other */
    type: text('type').notNull().default('other'),
    /** e.g. "Martial Weapons", "Heavy Armor", "Thieves' Tools", "Common", "Elvish" */
    name: varchar('name', { length: 100 }).notNull(),
    /** Where this proficiency comes from: class, race, background, feat */
    source: varchar('source', { length: 100 }),
  },
  (t) => [index('character_proficiencies_character_id_idx').on(t.characterId)],
);
