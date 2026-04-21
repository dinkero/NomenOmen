-- Migration: Add death save tracking and heroic inspiration to characters table
-- 2026-04-21

ALTER TABLE characters
  ADD COLUMN IF NOT EXISTS death_save_successes INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS death_save_failures INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS heroic_inspiration BOOLEAN NOT NULL DEFAULT FALSE;
