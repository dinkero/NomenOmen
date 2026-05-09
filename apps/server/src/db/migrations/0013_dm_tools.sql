-- ---------------------------------------------------------------------------
-- Migration 0012: DM Tools — srd_monsters bestiary table
-- ---------------------------------------------------------------------------

CREATE TABLE "srd_monsters" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "name" varchar(255) NOT NULL,
  "source" varchar(50) NOT NULL DEFAULT 'SRD',
  "cr" text NOT NULL DEFAULT '0',
  "type" text NOT NULL,
  "size" text NOT NULL DEFAULT 'Medium',
  "alignment" text,
  "ac" integer NOT NULL DEFAULT 10,
  "ac_notes" text,
  "hp_average" integer NOT NULL DEFAULT 1,
  "hp_formula" varchar(50),
  "speed" jsonb NOT NULL DEFAULT '{"walk": 30}',
  "str" integer NOT NULL DEFAULT 10,
  "dex" integer NOT NULL DEFAULT 10,
  "con" integer NOT NULL DEFAULT 10,
  "int" integer NOT NULL DEFAULT 10,
  "wis" integer NOT NULL DEFAULT 10,
  "cha" integer NOT NULL DEFAULT 10,
  "saving_throws" jsonb DEFAULT '{}',
  "skills" jsonb DEFAULT '{}',
  "damage_resistances" text[],
  "damage_immunities" text[],
  "condition_immunities" text[],
  "senses" text,
  "languages" text,
  "traits" jsonb DEFAULT '[]',
  "actions" jsonb DEFAULT '[]',
  "bonus_actions" jsonb DEFAULT '[]',
  "reactions" jsonb DEFAULT '[]',
  "legendary_actions" jsonb DEFAULT '[]',
  "is_srd" boolean NOT NULL DEFAULT true,
  "portrait_url" text
);
--> statement-breakpoint
CREATE INDEX "srd_monsters_cr_idx" ON "srd_monsters" ("cr");
--> statement-breakpoint
CREATE INDEX "srd_monsters_type_idx" ON "srd_monsters" ("type");
--> statement-breakpoint
CREATE INDEX "srd_monsters_name_idx" ON "srd_monsters" ("name");
