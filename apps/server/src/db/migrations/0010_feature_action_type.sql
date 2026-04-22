-- Migration: add action_type column to character_features
-- Values: action | bonus_action | reaction | passive | null (uncategorized)

ALTER TABLE "character_features"
  ADD COLUMN "action_type" text;
