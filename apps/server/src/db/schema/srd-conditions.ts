// ---------------------------------------------------------------------------
// Drizzle schema — conditions_ref (SRD reference) — Milestone 2
// ---------------------------------------------------------------------------

import { pgTable, uuid, varchar, text, jsonb } from 'drizzle-orm/pg-core';

/**
 * SRD condition reference data (Blinded, Charmed, Frightened, etc.).
 */
export const srdConditions = pgTable('conditions_ref', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 50 }).notNull().unique(),
  description: text('description'),
  /** JSONB: structured mechanical effects for automation */
  effects: jsonb('effects').notNull().default({}),
});
