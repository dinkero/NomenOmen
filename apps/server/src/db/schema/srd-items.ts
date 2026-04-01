// ---------------------------------------------------------------------------
// Drizzle schema — items (SRD reference) — Milestone 2
// ---------------------------------------------------------------------------

import {
  pgTable,
  uuid,
  varchar,
  boolean,
  text,
  jsonb,
  real,
  index,
} from 'drizzle-orm/pg-core';

/**
 * SRD item reference data — weapons, armor, gear, magic items.
 * `type` and `rarity` kept as TEXT for flexibility.
 */
export const srdItems = pgTable(
  'items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: varchar('name', { length: 255 }).notNull().unique(),
    /**
     * TEXT: weapon | armor | potion | scroll | wondrous |
     *       adventuring_gear | tool | mount | vehicle | other
     */
    type: text('type').notNull().default('adventuring_gear'),
    /** TEXT: common | uncommon | rare | very_rare | legendary | artifact */
    rarity: text('rarity').notNull().default('common'),
    description: text('description'),
    weight: real('weight'),
    /** e.g. "50 gp" */
    cost: varchar('cost', { length: 50 }),
    requiresAttunement: boolean('requires_attunement').notNull().default(false),
    attunementRequirement: text('attunement_requirement'),
    /** JSONB: weapon/armor properties, AC bonus, speed, etc. */
    properties: jsonb('properties').notNull().default({}),
    /** Weapon damage e.g. "1d8" */
    damage: varchar('damage', { length: 50 }),
    damageType: varchar('damage_type', { length: 50 }),
    isSrd: boolean('is_srd').notNull().default(true),
    isMagic: boolean('is_magic').notNull().default(false),
  },
  (t) => [
    index('items_type_idx').on(t.type),
    index('items_rarity_idx').on(t.rarity),
  ],
);
