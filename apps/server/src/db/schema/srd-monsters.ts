// ---------------------------------------------------------------------------
// Drizzle schema — srd_monsters table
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

/**
 * SRD monster stat blocks — read-only bestiary reference data.
 */
export const srdMonsters = pgTable(
  'srd_monsters',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: varchar('name', { length: 255 }).notNull(),
    source: varchar('source', { length: 50 }).notNull().default('SRD'),
    cr: text('cr').notNull().default('0'),
    type: text('type').notNull(),
    size: text('size').notNull().default('Medium'),
    alignment: text('alignment'),
    ac: integer('ac').notNull().default(10),
    acNotes: text('ac_notes'),
    hpAverage: integer('hp_average').notNull().default(1),
    hpFormula: varchar('hp_formula', { length: 50 }),
    speed: jsonb('speed').notNull().default({ walk: 30 }),
    str: integer('str').notNull().default(10),
    dex: integer('dex').notNull().default(10),
    con: integer('con').notNull().default(10),
    int: integer('int').notNull().default(10),
    wis: integer('wis').notNull().default(10),
    cha: integer('cha').notNull().default(10),
    savingThrows: jsonb('saving_throws').default({}),
    skills: jsonb('skills').default({}),
    damageResistances: text('damage_resistances').array(),
    damageImmunities: text('damage_immunities').array(),
    conditionImmunities: text('condition_immunities').array(),
    senses: text('senses'),
    languages: text('languages'),
    traits: jsonb('traits').default([]),
    actions: jsonb('actions').default([]),
    bonusActions: jsonb('bonus_actions').default([]),
    reactions: jsonb('reactions').default([]),
    legendaryActions: jsonb('legendary_actions').default([]),
    isSrd: boolean('is_srd').notNull().default(true),
    portraitUrl: text('portrait_url'),
  },
  (t) => [
    index('srd_monsters_cr_idx').on(t.cr),
    index('srd_monsters_type_idx').on(t.type),
    index('srd_monsters_name_idx').on(t.name),
  ],
);
