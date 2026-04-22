// ---------------------------------------------------------------------------
// Drizzle schema — characters table — Milestone 1
// ---------------------------------------------------------------------------

import {
  pgTable,
  uuid,
  varchar,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
  index,
} from 'drizzle-orm/pg-core';
import { users } from './users.js';

export const characters = pgTable(
  'characters',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 255 }).notNull(),
    race: varchar('race', { length: 100 }),
    subrace: varchar('subrace', { length: 100 }),
    background: varchar('background', { length: 100 }),
    alignment: varchar('alignment', { length: 50 }),
    level: integer('level').notNull().default(1),
    experiencePoints: integer('experience_points').notNull().default(0),
    hitPointsMax: integer('hit_points_max').notNull().default(0),
    hitPointsCurrent: integer('hit_points_current').notNull().default(0),
    hitPointsTemp: integer('hit_points_temp').notNull().default(0),
    armorClass: integer('armor_class').notNull().default(10),
    /** JSONB: { walk: 30, fly?: number, swim?: number, ... } */
    speed: jsonb('speed').notNull().default({ walk: 30 }),
    initiativeBonus: integer('initiative_bonus').notNull().default(0),
    proficiencyBonus: integer('proficiency_bonus').notNull().default(2),
    inspiration: boolean('inspiration').notNull().default(false),
    /** Death saving throw successes (0-3) */
    deathSaveSuccesses: integer('death_save_successes').notNull().default(0),
    /** Death saving throw failures (0-3) */
    deathSaveFailures: integer('death_save_failures').notNull().default(0),
    /** Heroic Inspiration (D&D 5.5e 2024 — max 1) */
    heroicInspiration: boolean('heroic_inspiration').notNull().default(false),
    /** JSONB: string[] — damage types the character is resistant to */
    resistances: jsonb('resistances').notNull().default([]),
    /** JSONB: string[] — damage types the character is vulnerable to */
    vulnerabilities: jsonb('vulnerabilities').notNull().default([]),
    /** JSONB: string[] — damage types + conditions the character is immune to */
    immunities: jsonb('immunities').notNull().default([]),
    portraitUrl: text('portrait_url'),
    notes: text('notes'),
    /** TEXT column: 'manual' | 'pdf_import' */
    source: text('source').notNull().default('manual'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('characters_user_id_idx').on(t.userId)],
);
