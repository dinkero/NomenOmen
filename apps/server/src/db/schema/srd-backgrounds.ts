// ---------------------------------------------------------------------------
// Drizzle schema — backgrounds_ref (SRD reference) — Milestone 2
// ---------------------------------------------------------------------------

import { pgTable, uuid, varchar, text, jsonb } from 'drizzle-orm/pg-core';

export const srdBackgrounds = pgTable('backgrounds_ref', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 100 }).notNull().unique(),
  /** JSONB: string[] */
  skillProficiencies: jsonb('skill_proficiencies').notNull().default([]),
  /** JSONB: string[] */
  toolProficiencies: jsonb('tool_proficiencies').notNull().default([]),
  /** JSONB: string[] */
  languages: jsonb('languages').notNull().default([]),
  /** JSONB: Array of { name: string, quantity: number, notes?: string } */
  equipment: jsonb('equipment').notNull().default([]),
  featureName: varchar('feature_name', { length: 255 }),
  featureDescription: text('feature_description'),
  /** JSONB: string[] */
  personalityTraits: jsonb('personality_traits').notNull().default([]),
  /** JSONB: string[] */
  ideals: jsonb('ideals').notNull().default([]),
  /** JSONB: string[] */
  bonds: jsonb('bonds').notNull().default([]),
  /** JSONB: string[] */
  flaws: jsonb('flaws').notNull().default([]),
});
