-- ---------------------------------------------------------------------------
-- Migration 0012 — custom content campaign scoping + item shop
-- ---------------------------------------------------------------------------

-- Add campaign scoping column to spells table
ALTER TABLE spells ADD COLUMN IF NOT EXISTS custom_campaign_id UUID REFERENCES campaigns(id) ON DELETE CASCADE;

-- Spells: drop old unique constraint on name (must be unique per campaign scope)
ALTER TABLE spells DROP CONSTRAINT IF EXISTS spells_name_unique;
-- Add a compound unique constraint: name + campaign scope (NULL = SRD global)
CREATE UNIQUE INDEX IF NOT EXISTS spells_name_campaign_unique
  ON spells (name, COALESCE(custom_campaign_id, '00000000-0000-0000-0000-000000000000'::uuid));

-- Add campaign scoping column to items table
ALTER TABLE items ADD COLUMN IF NOT EXISTS custom_campaign_id UUID REFERENCES campaigns(id) ON DELETE CASCADE;

-- Items: drop old unique constraint on name
ALTER TABLE items DROP CONSTRAINT IF EXISTS items_name_unique;
CREATE UNIQUE INDEX IF NOT EXISTS items_name_campaign_unique
  ON items (name, COALESCE(custom_campaign_id, '00000000-0000-0000-0000-000000000000'::uuid));

-- Add campaign scoping column to subclasses_ref table
ALTER TABLE subclasses_ref ADD COLUMN IF NOT EXISTS custom_campaign_id UUID REFERENCES campaigns(id) ON DELETE CASCADE;

-- Item shop table
CREATE TABLE IF NOT EXISTS campaign_shops (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id UUID NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL DEFAULT 'General Store',
  is_open BOOLEAN NOT NULL DEFAULT FALSE,
  stock JSONB NOT NULL DEFAULT '[]',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS campaign_shops_campaign_id_idx ON campaign_shops (campaign_id);
