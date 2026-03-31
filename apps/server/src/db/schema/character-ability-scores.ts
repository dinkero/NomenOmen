// ---------------------------------------------------------------------------
// Drizzle schema — character_ability_scores table — Milestone 1
// ---------------------------------------------------------------------------

import { pgTable, uuid, integer, boolean } from 'drizzle-orm/pg-core';
import { characters } from './characters.js';

/**
 * One-to-one mapping from characters. `characterId` is both the PK and a FK
 * with cascading delete.
 */
export const characterAbilityScores = pgTable('character_ability_scores', {
  characterId: uuid('character_id')
    .primaryKey()
    .references(() => characters.id, { onDelete: 'cascade' }),
  strength: integer('strength').notNull().default(10),
  dexterity: integer('dexterity').notNull().default(10),
  constitution: integer('constitution').notNull().default(10),
  intelligence: integer('intelligence').notNull().default(10),
  wisdom: integer('wisdom').notNull().default(10),
  charisma: integer('charisma').notNull().default(10),
  strengthSaveProficient: boolean('strength_save_proficient')
    .notNull()
    .default(false),
  dexteritySaveProficient: boolean('dexterity_save_proficient')
    .notNull()
    .default(false),
  constitutionSaveProficient: boolean('constitution_save_proficient')
    .notNull()
    .default(false),
  intelligenceSaveProficient: boolean('intelligence_save_proficient')
    .notNull()
    .default(false),
  wisdomSaveProficient: boolean('wisdom_save_proficient')
    .notNull()
    .default(false),
  charismaSaveProficient: boolean('charisma_save_proficient')
    .notNull()
    .default(false),
});
