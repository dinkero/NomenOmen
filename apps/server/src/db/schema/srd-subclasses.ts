// ---------------------------------------------------------------------------
// Drizzle schema — subclasses (SRD reference) — Milestone 2
// ---------------------------------------------------------------------------

import {
  pgTable,
  uuid,
  varchar,
  integer,
  text,
  index,
} from 'drizzle-orm/pg-core';
import { srdClasses } from './srd-classes.js';

export const srdSubclasses = pgTable(
  'subclasses_ref',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    classId: uuid('class_id')
      .notNull()
      .references(() => srdClasses.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 100 }).notNull(),
    description: text('description'),
    /** Level at which the subclass is chosen (1, 2, or 3) */
    subclassLevel: integer('subclass_level').notNull().default(3),
  },
  (t) => [index('subclasses_ref_class_id_idx').on(t.classId)],
);
