-- ---------------------------------------------------------------------------
-- Migration 0008 — Add vision_range to map_tokens table
-- ---------------------------------------------------------------------------

ALTER TABLE map_tokens ADD COLUMN IF NOT EXISTS vision_range integer NOT NULL DEFAULT 30;
