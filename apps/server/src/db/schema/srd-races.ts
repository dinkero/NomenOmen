// ---------------------------------------------------------------------------
// Drizzle schema — races_ref (SRD reference) — Milestone 2
// ---------------------------------------------------------------------------

import {
  pgTable,
  uuid,
  varchar,
  integer,
  text,
  jsonb,
} from 'drizzle-orm/pg-core';

/**
 * SRD race/species reference data.
 * `size` TEXT column: 'small' | 'medium'
 */
export const srdRaces = pgTable('races_ref', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 100 }).notNull().unique(),
  /** TEXT: small | medium */
  size: text('size').notNull().default('medium'),
  speed: integer('speed').notNull().default(30),
  /** JSONB: { strength?: number, dexterity?: number, ... } */
  abilityBonuses: jsonb('ability_bonuses').notNull().default({}),
  /** JSONB: Array of { name: string, description: string } */
  traits: jsonb('traits').notNull().default([]),
  /** JSONB: string[] */
  languages: jsonb('languages').notNull().default([]),
  darkvision: integer('darkvision').notNull().default(0),
  /** JSONB: Array of { name: string, abilityBonuses: {...}, traits: [...] } */
  subraces: jsonb('subraces').notNull().default([]),
  description: text('description'),
});
