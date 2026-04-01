// ---------------------------------------------------------------------------
// Drizzle schema — feats_ref (SRD reference) — Milestone 2
// ---------------------------------------------------------------------------

import { pgTable, uuid, varchar, text, jsonb } from 'drizzle-orm/pg-core';

export const srdFeats = pgTable('feats_ref', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 255 }).notNull().unique(),
  description: text('description'),
  /** Text description of prerequisites (nullable) */
  prerequisite: text('prerequisite'),
  /** JSONB: { strength?: number, ... } optional ability score increases */
  abilityIncrease: jsonb('ability_increase'),
  /** JSONB: structured mechanical benefits for automation */
  benefits: jsonb('benefits').notNull().default({}),
});
