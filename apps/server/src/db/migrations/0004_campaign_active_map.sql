-- ---------------------------------------------------------------------------
-- Migration 0004: Add activeMapId to campaigns — campaign/session rework
-- ---------------------------------------------------------------------------

ALTER TABLE "campaigns" ADD COLUMN IF NOT EXISTS "active_map_id" uuid;
