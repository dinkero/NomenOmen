-- Migration: add color column to map_tokens
-- Stores the preset icon colour so every client renders the same token colour.

ALTER TABLE map_tokens
  ADD COLUMN IF NOT EXISTS color VARCHAR(20);
