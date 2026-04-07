-- ---------------------------------------------------------------------------
-- Migration 0007 — Add grid_opacity to maps table
-- ---------------------------------------------------------------------------

ALTER TABLE maps ADD COLUMN IF NOT EXISTS grid_opacity real NOT NULL DEFAULT 0.45;
