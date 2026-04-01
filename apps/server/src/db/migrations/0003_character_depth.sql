CREATE TABLE "character_skills" (
	"character_id" uuid NOT NULL,
	"skill_name" varchar(50) NOT NULL,
	"proficient" boolean DEFAULT false NOT NULL,
	"expertise" boolean DEFAULT false NOT NULL,
	CONSTRAINT "character_skills_character_id_skill_name_pk" PRIMARY KEY("character_id","skill_name")
);
--> statement-breakpoint
CREATE TABLE "character_proficiencies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"character_id" uuid NOT NULL,
	"type" text DEFAULT 'other' NOT NULL,
	"name" varchar(100) NOT NULL,
	"source" varchar(100)
);
--> statement-breakpoint
CREATE TABLE "character_currencies" (
	"character_id" uuid PRIMARY KEY NOT NULL,
	"copper" integer DEFAULT 0 NOT NULL,
	"silver" integer DEFAULT 0 NOT NULL,
	"electrum" integer DEFAULT 0 NOT NULL,
	"gold" integer DEFAULT 0 NOT NULL,
	"platinum" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "character_resources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"character_id" uuid NOT NULL,
	"name" varchar(100) NOT NULL,
	"current" integer DEFAULT 0 NOT NULL,
	"max" integer DEFAULT 0 NOT NULL,
	"recharge" text DEFAULT 'long_rest' NOT NULL,
	"source" varchar(100)
);
--> statement-breakpoint
CREATE TABLE "character_spells" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"character_id" uuid NOT NULL,
	"spell_id" uuid NOT NULL,
	"known" boolean DEFAULT false NOT NULL,
	"in_spellbook" boolean DEFAULT false NOT NULL,
	"prepared" boolean DEFAULT false NOT NULL,
	"always_prepared" boolean DEFAULT false NOT NULL,
	"source" varchar(50),
	"source_class_id" uuid
);
--> statement-breakpoint
CREATE TABLE "character_spell_slots" (
	"character_id" uuid NOT NULL,
	"slot_level" integer NOT NULL,
	"total" integer DEFAULT 0 NOT NULL,
	"used" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "character_spell_slots_character_id_slot_level_pk" PRIMARY KEY("character_id","slot_level")
);
--> statement-breakpoint
CREATE TABLE "character_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"character_id" uuid NOT NULL,
	"item_id" uuid,
	"custom_name" varchar(255),
	"quantity" integer DEFAULT 1 NOT NULL,
	"equipped" boolean DEFAULT false NOT NULL,
	"attuned" boolean DEFAULT false NOT NULL,
	"notes" text
);
--> statement-breakpoint
CREATE TABLE "character_features" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"character_id" uuid NOT NULL,
	"name" varchar(255) NOT NULL,
	"description" text,
	"source" varchar(100),
	"uses_max" integer,
	"uses_remaining" integer,
	"recharge" text DEFAULT 'none' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "character_attacks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"character_id" uuid NOT NULL,
	"name" varchar(255) NOT NULL,
	"item_id" uuid,
	"attack_type" text DEFAULT 'melee_weapon' NOT NULL,
	"ability" text DEFAULT 'str' NOT NULL,
	"proficient" boolean DEFAULT true NOT NULL,
	"magic_bonus" integer DEFAULT 0 NOT NULL,
	"damage_dice" varchar(50),
	"damage_type" varchar(50),
	"damage_ability" text DEFAULT 'str' NOT NULL,
	"reach_range" varchar(100),
	"properties" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"notes" text
);
--> statement-breakpoint
ALTER TABLE "character_skills" ADD CONSTRAINT "character_skills_character_id_characters_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."characters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "character_proficiencies" ADD CONSTRAINT "character_proficiencies_character_id_characters_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."characters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "character_currencies" ADD CONSTRAINT "character_currencies_character_id_characters_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."characters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "character_resources" ADD CONSTRAINT "character_resources_character_id_characters_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."characters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "character_spells" ADD CONSTRAINT "character_spells_character_id_characters_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."characters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "character_spells" ADD CONSTRAINT "character_spells_spell_id_spells_id_fk" FOREIGN KEY ("spell_id") REFERENCES "public"."spells"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "character_spells" ADD CONSTRAINT "character_spells_source_class_id_character_classes_id_fk" FOREIGN KEY ("source_class_id") REFERENCES "public"."character_classes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "character_spell_slots" ADD CONSTRAINT "character_spell_slots_character_id_characters_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."characters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "character_items" ADD CONSTRAINT "character_items_character_id_characters_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."characters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "character_items" ADD CONSTRAINT "character_items_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "character_features" ADD CONSTRAINT "character_features_character_id_characters_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."characters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "character_attacks" ADD CONSTRAINT "character_attacks_character_id_characters_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."characters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "character_attacks" ADD CONSTRAINT "character_attacks_item_id_character_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."character_items"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "character_skills_character_id_idx" ON "character_skills" USING btree ("character_id");--> statement-breakpoint
CREATE INDEX "character_proficiencies_character_id_idx" ON "character_proficiencies" USING btree ("character_id");--> statement-breakpoint
CREATE INDEX "character_resources_character_id_idx" ON "character_resources" USING btree ("character_id");--> statement-breakpoint
CREATE INDEX "character_spells_character_id_idx" ON "character_spells" USING btree ("character_id");--> statement-breakpoint
CREATE INDEX "character_spells_spell_id_idx" ON "character_spells" USING btree ("spell_id");--> statement-breakpoint
CREATE INDEX "character_spell_slots_character_id_idx" ON "character_spell_slots" USING btree ("character_id");--> statement-breakpoint
CREATE INDEX "character_items_character_id_idx" ON "character_items" USING btree ("character_id");--> statement-breakpoint
CREATE INDEX "character_items_item_id_idx" ON "character_items" USING btree ("item_id");--> statement-breakpoint
CREATE INDEX "character_features_character_id_idx" ON "character_features" USING btree ("character_id");--> statement-breakpoint
CREATE INDEX "character_attacks_character_id_idx" ON "character_attacks" USING btree ("character_id");
