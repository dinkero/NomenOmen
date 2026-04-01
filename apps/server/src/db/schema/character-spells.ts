// ---------------------------------------------------------------------------
// Drizzle schema — character_spells table — Milestone 2
// ---------------------------------------------------------------------------

import {
  pgTable,
  uuid,
  varchar,
  boolean,
  index,
} from 'drizzle-orm/pg-core';
import { characters } from './characters.js';
import { srdSpells } from './srd-spells.js';
import { characterClasses } from './character-classes.js';

/**
 * Spells known/prepared/in spellbook for a character.
 * FK to spells (SRD) required — every spell must exist in the reference table.
 * `sourceClassId` links to the character_classes entry for multiclass spellcasting.
 */
export const characterSpells = pgTable(
  'character_spells',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    characterId: uuid('character_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    spellId: uuid('spell_id')
      .notNull()
      .references(() => srdSpells.id, { onDelete: 'cascade' }),
    /** Permanently known (Sorcerer, Bard, Ranger, Warlock, etc.) */
    known: boolean('known').notNull().default(false),
    /** In spellbook (Wizard) */
    inSpellbook: boolean('in_spellbook').notNull().default(false),
    /** Currently prepared (Wizard, Cleric, Druid, Paladin) */
    prepared: boolean('prepared').notNull().default(false),
    /** Always prepared (domain/subclass spells, racial spells) */
    alwaysPrepared: boolean('always_prepared').notNull().default(false),
    /** e.g. "class", "race", "subclass", "item", "feat" */
    source: varchar('source', { length: 50 }),
    /** FK to character_classes for multiclass spellcasting attribution */
    sourceClassId: uuid('source_class_id').references(
      () => characterClasses.id,
      { onDelete: 'set null' },
    ),
  },
  (t) => [
    index('character_spells_character_id_idx').on(t.characterId),
    index('character_spells_spell_id_idx').on(t.spellId),
  ],
);
