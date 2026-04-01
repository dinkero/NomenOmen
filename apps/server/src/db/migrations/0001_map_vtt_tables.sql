CREATE TABLE "maps" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"name" varchar(255) NOT NULL,
	"image_url" text,
	"grid_width" integer DEFAULT 30 NOT NULL,
	"grid_height" integer DEFAULT 30 NOT NULL,
	"grid_cell_px" integer DEFAULT 70 NOT NULL,
	"grid_type" text DEFAULT 'square' NOT NULL,
	"fog_enabled" boolean DEFAULT false NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "map_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"map_id" uuid NOT NULL,
	"character_id" uuid,
	"token_type" text DEFAULT 'character' NOT NULL,
	"label" varchar(255) DEFAULT '' NOT NULL,
	"image_url" text,
	"x" real DEFAULT 0 NOT NULL,
	"y" real DEFAULT 0 NOT NULL,
	"width" integer DEFAULT 1 NOT NULL,
	"height" integer DEFAULT 1 NOT NULL,
	"rotation" real DEFAULT 0 NOT NULL,
	"visible" boolean DEFAULT true NOT NULL,
	"z_index" integer DEFAULT 0 NOT NULL,
	"conditions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "map_fog_regions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"map_id" uuid NOT NULL,
	"shape" text DEFAULT 'polygon' NOT NULL,
	"points" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"revealed" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "map_walls" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"map_id" uuid NOT NULL,
	"wall_type" text DEFAULT 'wall' NOT NULL,
	"door_state" text,
	"start_x" real NOT NULL,
	"start_y" real NOT NULL,
	"end_x" real NOT NULL,
	"end_y" real NOT NULL,
	"blocks_vision" boolean DEFAULT true NOT NULL,
	"blocks_movement" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "light_sources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"map_id" uuid NOT NULL,
	"token_id" uuid,
	"light_type" text DEFAULT 'bright' NOT NULL,
	"position_x" real DEFAULT 0 NOT NULL,
	"position_y" real DEFAULT 0 NOT NULL,
	"bright_radius" real DEFAULT 4 NOT NULL,
	"dim_radius" real DEFAULT 8 NOT NULL,
	"color" varchar(30) DEFAULT '#ffffff' NOT NULL,
	"intensity" real DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "terrain_zones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"map_id" uuid NOT NULL,
	"shape" text DEFAULT 'polygon' NOT NULL,
	"points" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"difficulty" text DEFAULT 'normal' NOT NULL,
	"label" varchar(255),
	"color" varchar(30) DEFAULT '#00ff00' NOT NULL,
	"opacity" real DEFAULT 0.3 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "maps" ADD CONSTRAINT "maps_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "map_tokens" ADD CONSTRAINT "map_tokens_map_id_maps_id_fk" FOREIGN KEY ("map_id") REFERENCES "public"."maps"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "map_tokens" ADD CONSTRAINT "map_tokens_character_id_characters_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."characters"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "map_fog_regions" ADD CONSTRAINT "map_fog_regions_map_id_maps_id_fk" FOREIGN KEY ("map_id") REFERENCES "public"."maps"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "map_walls" ADD CONSTRAINT "map_walls_map_id_maps_id_fk" FOREIGN KEY ("map_id") REFERENCES "public"."maps"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "light_sources" ADD CONSTRAINT "light_sources_map_id_maps_id_fk" FOREIGN KEY ("map_id") REFERENCES "public"."maps"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "light_sources" ADD CONSTRAINT "light_sources_token_id_map_tokens_id_fk" FOREIGN KEY ("token_id") REFERENCES "public"."map_tokens"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "terrain_zones" ADD CONSTRAINT "terrain_zones_map_id_maps_id_fk" FOREIGN KEY ("map_id") REFERENCES "public"."maps"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "maps_campaign_id_idx" ON "maps" USING btree ("campaign_id");--> statement-breakpoint
CREATE INDEX "map_tokens_map_id_idx" ON "map_tokens" USING btree ("map_id");--> statement-breakpoint
CREATE INDEX "map_tokens_character_id_idx" ON "map_tokens" USING btree ("character_id");--> statement-breakpoint
CREATE INDEX "map_fog_regions_map_id_idx" ON "map_fog_regions" USING btree ("map_id");--> statement-breakpoint
CREATE INDEX "map_walls_map_id_idx" ON "map_walls" USING btree ("map_id");--> statement-breakpoint
CREATE INDEX "light_sources_map_id_idx" ON "light_sources" USING btree ("map_id");--> statement-breakpoint
CREATE INDEX "light_sources_token_id_idx" ON "light_sources" USING btree ("token_id");--> statement-breakpoint
CREATE INDEX "terrain_zones_map_id_idx" ON "terrain_zones" USING btree ("map_id");
