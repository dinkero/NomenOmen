// ---------------------------------------------------------------------------
// Drizzle schema — character_skills table — Milestone 2
// ---------------------------------------------------------------------------

import { pgTable, uuid, varchar, boolean, primaryKey, index } from 'drizzle-orm/pg-core';
import { characters } from './characters.js';

/**
 * One row per skill per character.
 * Composite PK: (character_id, skill_name)
 *
 * skill_name values match D&D 5e skill list:
 *   Acrobatics, Animal Handling, Arcana, Athletics, Deception,
 *   History, Insight, Intimidation, Investigation, Medicine,
 *   Nature, Perception, Performance, Persuasion, Religion,
 *   Sleight of Hand, Stealth, Survival
 */
export const characterSkills = pgTable(
  'character_skills',
  {
    characterId: uuid('character_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    skillName: varchar('skill_name', { length: 50 }).notNull(),
    proficient: boolean('proficient').notNull().default(false),
    expertise: boolean('expertise').notNull().default(false),
  },
  (t) => [
    primaryKey({ columns: [t.characterId, t.skillName] }),
    index('character_skills_character_id_idx').on(t.characterId),
  ],
);
