-- ---------------------------------------------------------------------------
-- Migration 0016: campaign_content and campaign_content_sources tables
-- ---------------------------------------------------------------------------

CREATE TABLE "campaign_content" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "campaign_id" uuid NOT NULL,
  "content_type" text NOT NULL,
  "source" text NOT NULL,
  "name" text NOT NULL,
  "data" jsonb NOT NULL,
  "override_data" jsonb,
  "edition" text,
  "is_srd" boolean DEFAULT false,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "campaign_content_unique_idx" UNIQUE ("campaign_id", "content_type", "name", "source")
);
--> statement-breakpoint
CREATE TABLE "campaign_content_sources" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "campaign_id" uuid NOT NULL,
  "source" text NOT NULL,
  "source_name" text NOT NULL,
  "source_group" text,
  "imported_at" timestamptz DEFAULT now() NOT NULL,
  "content_counts" jsonb,
  CONSTRAINT "campaign_content_sources_unique_idx" UNIQUE ("campaign_id", "source")
);
--> statement-breakpoint
ALTER TABLE "campaign_content"
  ADD CONSTRAINT "campaign_content_campaign_id_fk"
  FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE "campaign_content_sources"
  ADD CONSTRAINT "campaign_content_sources_campaign_id_fk"
  FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE CASCADE;
--> statement-breakpoint
CREATE INDEX "campaign_content_type_idx" ON "campaign_content" ("campaign_id", "content_type");
--> statement-breakpoint
CREATE INDEX "campaign_content_source_idx" ON "campaign_content" ("campaign_id", "source");
--> statement-breakpoint
CREATE INDEX "campaign_content_name_idx" ON "campaign_content" ("name");
