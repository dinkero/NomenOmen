// ---------------------------------------------------------------------------
// Drizzle schema — spells (SRD reference) — Milestone 2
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
 * SRD spell reference data.
 * Rich JSONB columns used for scaling tables and visual effect config
 * to avoid excessive column proliferation.
 */
export const srdSpells = pgTable(
  'spells',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: varchar('name', { length: 255 }).notNull().unique(),
    /** 0 = cantrip, 1-9 = spell level */
    level: integer('level').notNull(),
    school: varchar('school', { length: 50 }),
    /** e.g. "1 action", "1 bonus action", "1 minute" */
    castingTime: varchar('casting_time', { length: 100 }),
    /** TEXT: action | bonus_action | reaction | minute | hour | other */
    castingTimeType: text('casting_time_type').notNull().default('action'),
    /** e.g. "Self", "120 feet", "Touch" */
    range: varchar('range', { length: 100 }),
    rangeFeet: integer('range_feet'),
    /** e.g. "V, S, M" */
    components: varchar('components', { length: 20 }),
    material: text('material'),
    materialCost: integer('material_cost'),
    materialConsumed: boolean('material_consumed').notNull().default(false),
    /** e.g. "Concentration, up to 1 minute" */
    duration: varchar('duration', { length: 100 }),
    durationRounds: integer('duration_rounds'),
    concentration: boolean('concentration').notNull().default(false),
    ritual: boolean('ritual').notNull().default(false),
    description: text('description'),
    higherLevels: text('higher_levels'),
    /** e.g. "8d6" */
    damage: varchar('damage', { length: 100 }),
    /** JSONB: cantrip { "5": "2d10", "11": "3d10" } or slot scaling */
    damageScaling: jsonb('damage_scaling'),
    damageType: varchar('damage_type', { length: 50 }),
    healing: varchar('healing', { length: 100 }),
    healingScaling: jsonb('healing_scaling'),
    saveAbility: varchar('save_ability', { length: 3 }),
    saveEffect: varchar('save_effect', { length: 100 }),
    /** TEXT: melee_spell | ranged_spell | none */
    attackType: text('attack_type'),
    /** TEXT: cone | sphere | cube | line | cylinder | wall | ring */
    aoeShape: text('aoe_shape'),
    aoeSize: integer('aoe_size'),
    /** JSONB: string[] */
    conditionsApplied: jsonb('conditions_applied').notNull().default([]),
    /** JSONB: string[] — class names */
    classes: jsonb('classes').notNull().default([]),
    vfxCategory: varchar('vfx_category', { length: 50 }),
    /** JSONB: full visual effect config (see spell-visualization.md) */
    vfxData: jsonb('vfx_data'),
    isSrd: boolean('is_srd').notNull().default(true),
    source: varchar('source', { length: 100 }),
  },
  (t) => [
    index('spells_level_idx').on(t.level),
    index('spells_school_idx').on(t.school),
  ],
);
