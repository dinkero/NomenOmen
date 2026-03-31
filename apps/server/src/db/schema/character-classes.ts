// ---------------------------------------------------------------------------
// Drizzle schema — character_classes table — Milestone 1
// ---------------------------------------------------------------------------

import {
  pgTable,
  uuid,
  varchar,
  integer,
  boolean,
  index,
} from 'drizzle-orm/pg-core';
import { characters } from './characters.js';

/**
 * A character may have multiple classes (multiclass).
 * `isPrimary` marks the character's first/main class.
 */
export const characterClasses = pgTable(
  'character_classes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    characterId: uuid('character_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    className: varchar('class_name', { length: 100 }).notNull(),
    subclassName: varchar('subclass_name', { length: 100 }),
    level: integer('level').notNull().default(1),
    isPrimary: boolean('is_primary').notNull().default(true),
  },
  (t) => [index('character_classes_character_id_idx').on(t.characterId)],
);
