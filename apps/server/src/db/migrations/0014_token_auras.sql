-- ---------------------------------------------------------------------------
-- Migration 0014: Token Auras — add auras JSONB column to map_tokens
-- ---------------------------------------------------------------------------

ALTER TABLE "map_tokens" ADD COLUMN IF NOT EXISTS "auras" jsonb NOT NULL DEFAULT '[]';
