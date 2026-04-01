// ---------------------------------------------------------------------------
// Drizzle schema — character_items table — Milestone 2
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
import { characters } from './characters.js';
import { srdItems } from './srd-items.js';

/**
 * Items in a character's inventory.
 * `itemId` is optional — null means a custom/non-SRD item.
 * `customName` overrides the SRD item name when set.
 */
export const characterItems = pgTable(
  'character_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    characterId: uuid('character_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    /** Nullable for custom items not in the SRD */
    itemId: uuid('item_id').references(() => srdItems.id, {
      onDelete: 'set null',
    }),
    /** Overrides SRD item name (custom items or renamed items) */
    customName: varchar('custom_name', { length: 255 }),
    quantity: integer('quantity').notNull().default(1),
    equipped: boolean('equipped').notNull().default(false),
    attuned: boolean('attuned').notNull().default(false),
    notes: text('notes'),
  },
  (t) => [
    index('character_items_character_id_idx').on(t.characterId),
    index('character_items_item_id_idx').on(t.itemId),
  ],
);
