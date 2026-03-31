CREATE TABLE "campaign_players" (
	"campaign_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"character_id" uuid,
	"role" text DEFAULT 'player' NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "campaign_players_campaign_id_user_id_pk" PRIMARY KEY("campaign_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "campaigns" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(255) NOT NULL,
	"description" text,
	"dm_user_id" uuid NOT NULL,
	"invite_code" varchar(20) NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"settings" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"leveling_mode" text DEFAULT 'xp' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "campaigns_invite_code_unique" UNIQUE("invite_code")
);
--> statement-breakpoint
CREATE TABLE "character_ability_scores" (
	"character_id" uuid PRIMARY KEY NOT NULL,
	"strength" integer DEFAULT 10 NOT NULL,
	"dexterity" integer DEFAULT 10 NOT NULL,
	"constitution" integer DEFAULT 10 NOT NULL,
	"intelligence" integer DEFAULT 10 NOT NULL,
	"wisdom" integer DEFAULT 10 NOT NULL,
	"charisma" integer DEFAULT 10 NOT NULL,
	"strength_save_proficient" boolean DEFAULT false NOT NULL,
	"dexterity_save_proficient" boolean DEFAULT false NOT NULL,
	"constitution_save_proficient" boolean DEFAULT false NOT NULL,
	"intelligence_save_proficient" boolean DEFAULT false NOT NULL,
	"wisdom_save_proficient" boolean DEFAULT false NOT NULL,
	"charisma_save_proficient" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "character_classes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"character_id" uuid NOT NULL,
	"class_name" varchar(100) NOT NULL,
	"subclass_name" varchar(100),
	"level" integer DEFAULT 1 NOT NULL,
	"is_primary" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "characters" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" varchar(255) NOT NULL,
	"race" varchar(100),
	"subrace" varchar(100),
	"background" varchar(100),
	"alignment" varchar(50),
	"level" integer DEFAULT 1 NOT NULL,
	"experience_points" integer DEFAULT 0 NOT NULL,
	"hit_points_max" integer DEFAULT 0 NOT NULL,
	"hit_points_current" integer DEFAULT 0 NOT NULL,
	"hit_points_temp" integer DEFAULT 0 NOT NULL,
	"armor_class" integer DEFAULT 10 NOT NULL,
	"speed" jsonb DEFAULT '{"walk":30}'::jsonb NOT NULL,
	"initiative_bonus" integer DEFAULT 0 NOT NULL,
	"proficiency_bonus" integer DEFAULT 2 NOT NULL,
	"inspiration" boolean DEFAULT false NOT NULL,
	"portrait_url" text,
	"notes" text,
	"source" text DEFAULT 'manual' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" varchar(255) NOT NULL,
	"username" varchar(50) NOT NULL,
	"password_hash" varchar(255) NOT NULL,
	"avatar_url" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
ALTER TABLE "campaign_players" ADD CONSTRAINT "campaign_players_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaign_players" ADD CONSTRAINT "campaign_players_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_dm_user_id_users_id_fk" FOREIGN KEY ("dm_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "character_ability_scores" ADD CONSTRAINT "character_ability_scores_character_id_characters_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."characters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "character_classes" ADD CONSTRAINT "character_classes_character_id_characters_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."characters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "characters" ADD CONSTRAINT "characters_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "campaign_players_user_id_idx" ON "campaign_players" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "campaigns_dm_user_id_idx" ON "campaigns" USING btree ("dm_user_id");--> statement-breakpoint
CREATE INDEX "character_classes_character_id_idx" ON "character_classes" USING btree ("character_id");--> statement-breakpoint
CREATE INDEX "characters_user_id_idx" ON "characters" USING btree ("user_id");