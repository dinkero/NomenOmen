// ---------------------------------------------------------------------------
// Drizzle schema — map_tokens table — Milestones 3-4
// ---------------------------------------------------------------------------

import {
  pgTable,
  uuid,
  varchar,
  text,
  integer,
  boolean,
  real,
  timestamp,
  jsonb,
  index,
} from 'drizzle-orm/pg-core';
import { maps } from './maps.js';
import { characters } from './characters.js';

export const mapTokens = pgTable(
  'map_tokens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    mapId: uuid('map_id')
      .notNull()
      .references(() => maps.id, { onDelete: 'cascade' }),
    /** Optional link to a Character entity for PCs/NPCs. */
    characterId: uuid('character_id').references(() => characters.id, {
      onDelete: 'set null',
    }),
    /** TEXT column: 'character' | 'npc' | 'object' */
    tokenType: text('token_type').notNull().default('character'),
    /** Display label when no character link exists. */
    label: varchar('label', { length: 255 }).notNull().default(''),
    /** Token image override (falls back to character portrait). */
    imageUrl: text('image_url'),
    /** Hex colour string for the token circle (e.g. '#8bc34a'). Defaults to type-based colour. */
    color: varchar('color', { length: 20 }),
    /** Grid position X (top-left corner of the token). */
    x: real('x').notNull().default(0),
    /** Grid position Y (top-left corner of the token). */
    y: real('y').notNull().default(0),
    /** Width in grid cells (1 = Medium, 2 = Large, etc.). */
    width: integer('width').notNull().default(1),
    /** Height in grid cells. */
    height: integer('height').notNull().default(1),
    /** Degrees of clockwise rotation. */
    rotation: real('rotation').notNull().default(0),
    /** Whether players can see this token. */
    visible: boolean('visible').notNull().default(true),
    /** Render order (higher = on top). */
    zIndex: integer('z_index').notNull().default(0),
    /** JSONB array of condition strings the DM can attach. */
    conditions: jsonb('conditions').notNull().default([]),
    /**
     * Vision radius in feet (D&D 5e standard = 30 ft normal sight).
     * Darkvision races get higher values (e.g. 60 for most races, 120 for Deep Gnome).
     * Drives the fog-of-war sight polygon on the map canvas.
     */
    visionRange: integer('vision_range').notNull().default(30),
    /** JSONB array of TokenAura objects for visual effect rings around the token. */
    auras: jsonb('auras').notNull().default([]),
    /** Content library monster ID — links this token to its bestiary entry. */
    bestiaryId: uuid('bestiary_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('map_tokens_map_id_idx').on(t.mapId),
    index('map_tokens_character_id_idx').on(t.characterId),
  ],
);
