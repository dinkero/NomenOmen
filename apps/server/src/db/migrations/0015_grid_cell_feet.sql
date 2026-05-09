-- ---------------------------------------------------------------------------
-- Migration 0015: Grid Cell Feet — add gridCellFeet to maps table
-- ---------------------------------------------------------------------------

ALTER TABLE "maps" ADD COLUMN IF NOT EXISTS "grid_cell_feet" integer NOT NULL DEFAULT 5;
