// ---------------------------------------------------------------------------
// Drizzle schema — classes (SRD reference) — Milestone 2
// ---------------------------------------------------------------------------

import {
  pgTable,
  uuid,
  varchar,
  integer,
  boolean,
  text,
  jsonb,
} from 'drizzle-orm/pg-core';

/**
 * SRD read-only reference data for D&D 5e classes.
 * Populated via seed script; never owned by a user.
 */
export const srdClasses = pgTable('classes_ref', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 100 }).notNull().unique(),
  hitDie: integer('hit_die').notNull(),
  primaryAbility: varchar('primary_ability', { length: 50 }),
  /** JSONB: string[] — e.g. ["strength", "constitution"] */
  savingThrowProficiencies: jsonb('saving_throw_proficiencies')
    .notNull()
    .default([]),
  /** JSONB: string[] — armor types */
  armorProficiencies: jsonb('armor_proficiencies').notNull().default([]),
  /** JSONB: string[] — weapon categories */
  weaponProficiencies: jsonb('weapon_proficiencies').notNull().default([]),
  /** JSONB: string[] — tools */
  toolProficiencies: jsonb('tool_proficiencies').notNull().default([]),
  /** JSONB: { choose: number, from: string[] } */
  skillChoices: jsonb('skill_choices'),
  /** NULL for non-casters */
  spellcastingAbility: varchar('spellcasting_ability', { length: 3 }),
  isSpellcaster: boolean('is_spellcaster').notNull().default(false),
  /** TEXT: full, half, third, pact, none */
  spellProgression: text('spell_progression').notNull().default('none'),
  description: text('description'),
});
