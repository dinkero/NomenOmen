-- ---------------------------------------------------------------------------
-- Migration 0005 — Add grid_offset_x / grid_offset_y to maps table
-- ---------------------------------------------------------------------------

ALTER TABLE maps ADD COLUMN IF NOT EXISTS grid_offset_x integer NOT NULL DEFAULT 0;
ALTER TABLE maps ADD COLUMN IF NOT EXISTS grid_offset_y integer NOT NULL DEFAULT 0;
