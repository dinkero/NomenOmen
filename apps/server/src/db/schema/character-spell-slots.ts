// ---------------------------------------------------------------------------
// Drizzle schema — character_spell_slots table — Milestone 2
// ---------------------------------------------------------------------------

import { pgTable, uuid, integer, primaryKey, index } from 'drizzle-orm/pg-core';
import { characters } from './characters.js';

/**
 * One row per spell slot level (1-9) per character.
 * Composite PK: (character_id, slot_level)
 * `used` is incremented on cast and reset on long rest.
 */
export const characterSpellSlots = pgTable(
  'character_spell_slots',
  {
    characterId: uuid('character_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    /** 1-9 */
    slotLevel: integer('slot_level').notNull(),
    total: integer('total').notNull().default(0),
    used: integer('used').notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.characterId, t.slotLevel] }),
    index('character_spell_slots_character_id_idx').on(t.characterId),
  ],
);
