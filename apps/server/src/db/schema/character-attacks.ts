// ---------------------------------------------------------------------------
// Drizzle schema — character_attacks table — Milestone 2
// ---------------------------------------------------------------------------

import {
  pgTable,
  uuid,
  varchar,
  integer,
  boolean,
  text,
  jsonb,
  index,
} from 'drizzle-orm/pg-core';
import { characters } from './characters.js';
import { characterItems } from './character-items.js';

/**
 * Weapon attacks and spell attacks for a character.
 *
 * attack_type TEXT: melee_weapon | ranged_weapon | melee_spell | ranged_spell
 * ability     TEXT: str | dex | con | int | wis | cha
 * damage_ability TEXT: str | dex | con | int | wis | cha | none
 */
export const characterAttacks = pgTable(
  'character_attacks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    characterId: uuid('character_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 255 }).notNull(),
    /** Nullable for natural attacks / unarmed */
    itemId: uuid('item_id').references(() => characterItems.id, {
      onDelete: 'set null',
    }),
    /** TEXT: melee_weapon | ranged_weapon | melee_spell | ranged_spell */
    attackType: text('attack_type').notNull().default('melee_weapon'),
    /** TEXT: str | dex | con | int | wis | cha */
    ability: text('ability').notNull().default('str'),
    proficient: boolean('proficient').notNull().default(true),
    magicBonus: integer('magic_bonus').notNull().default(0),
    /** e.g. "1d8", "2d6" */
    damageDice: varchar('damage_dice', { length: 50 }),
    damageType: varchar('damage_type', { length: 50 }),
    /** TEXT: str | dex | con | int | wis | cha | none */
    damageAbility: text('damage_ability').notNull().default('str'),
    /** e.g. "5 ft", "20/60 ft" */
    reachRange: varchar('reach_range', { length: 100 }),
    /** JSONB: { finesse?: bool, versatile?: string, twoHanded?: bool, ... } */
    properties: jsonb('properties').notNull().default({}),
    notes: text('notes'),
  },
  (t) => [index('character_attacks_character_id_idx').on(t.characterId)],
);
