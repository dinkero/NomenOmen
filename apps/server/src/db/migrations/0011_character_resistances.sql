-- Migration: add resistances, vulnerabilities, immunities to characters
-- Each stored as JSONB string[] (damage type names / condition names)

ALTER TABLE "characters"
  ADD COLUMN IF NOT EXISTS "resistances" jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS "vulnerabilities" jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS "immunities" jsonb NOT NULL DEFAULT '[]'::jsonb;
