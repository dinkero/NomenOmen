// ---------------------------------------------------------------------------
// Drizzle schema — class_features_ref (SRD reference) — Milestone 2
// ---------------------------------------------------------------------------

import {
  pgTable,
  uuid,
  varchar,
  integer,
  boolean,
  text,
  index,
} from 'drizzle-orm/pg-core';
import { srdClasses } from './srd-classes.js';

/**
 * Class features granted at specific levels.
 * `subclassName` is null for base class features.
 */
export const srdClassFeatures = pgTable(
  'class_features_ref',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    classId: uuid('class_id')
      .notNull()
      .references(() => srdClasses.id, { onDelete: 'cascade' }),
    subclassName: varchar('subclass_name', { length: 100 }),
    name: varchar('name', { length: 255 }).notNull(),
    level: integer('level').notNull(),
    description: text('description'),
    hasUses: boolean('has_uses').notNull().default(false),
    /** Formula like "proficiency_bonus", "charisma_modifier", "3" */
    usesFormula: varchar('uses_formula', { length: 50 }),
    /** TEXT: short_rest | long_rest | dawn | none */
    recharge: text('recharge').notNull().default('none'),
  },
  (t) => [index('class_features_ref_class_id_idx').on(t.classId)],
);
