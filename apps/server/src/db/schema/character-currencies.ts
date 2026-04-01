// ---------------------------------------------------------------------------
// Drizzle schema — character_currencies table — Milestone 2
// ---------------------------------------------------------------------------

import { pgTable, uuid, integer } from 'drizzle-orm/pg-core';
import { characters } from './characters.js';

/**
 * One-to-one with characters. characterId is PK + FK with cascade delete.
 * Tracks all five D&D currency denominations.
 */
export const characterCurrencies = pgTable('character_currencies', {
  characterId: uuid('character_id')
    .primaryKey()
    .references(() => characters.id, { onDelete: 'cascade' }),
  copper: integer('copper').notNull().default(0),
  silver: integer('silver').notNull().default(0),
  electrum: integer('electrum').notNull().default(0),
  gold: integer('gold').notNull().default(0),
  platinum: integer('platinum').notNull().default(0),
});
