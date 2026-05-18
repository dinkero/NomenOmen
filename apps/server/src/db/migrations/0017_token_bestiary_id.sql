-- ---------------------------------------------------------------------------
-- Migration 0017: Add bestiary_id column to map_tokens
-- Links tokens to their originating content library monster entry.
-- ---------------------------------------------------------------------------

ALTER TABLE "map_tokens" ADD COLUMN "bestiary_id" uuid;
