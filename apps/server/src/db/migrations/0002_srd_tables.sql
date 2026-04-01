CREATE TABLE "classes_ref" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(100) NOT NULL,
	"hit_die" integer NOT NULL,
	"primary_ability" varchar(50),
	"saving_throw_proficiencies" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"armor_proficiencies" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"weapon_proficiencies" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"tool_proficiencies" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"skill_choices" jsonb,
	"spellcasting_ability" varchar(3),
	"is_spellcaster" boolean DEFAULT false NOT NULL,
	"spell_progression" text DEFAULT 'none' NOT NULL,
	"description" text,
	CONSTRAINT "classes_ref_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "class_features_ref" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"class_id" uuid NOT NULL,
	"subclass_name" varchar(100),
	"name" varchar(255) NOT NULL,
	"level" integer NOT NULL,
	"description" text,
	"has_uses" boolean DEFAULT false NOT NULL,
	"uses_formula" varchar(50),
	"recharge" text DEFAULT 'none' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "subclasses_ref" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"class_id" uuid NOT NULL,
	"name" varchar(100) NOT NULL,
	"description" text,
	"subclass_level" integer DEFAULT 3 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "races_ref" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(100) NOT NULL,
	"size" text DEFAULT 'medium' NOT NULL,
	"speed" integer DEFAULT 30 NOT NULL,
	"ability_bonuses" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"traits" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"languages" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"darkvision" integer DEFAULT 0 NOT NULL,
	"subraces" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"description" text,
	CONSTRAINT "races_ref_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "backgrounds_ref" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(100) NOT NULL,
	"skill_proficiencies" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"tool_proficiencies" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"languages" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"equipment" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"feature_name" varchar(255),
	"feature_description" text,
	"personality_traits" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"ideals" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"bonds" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"flaws" jsonb DEFAULT '[]'::jsonb NOT NULL,
	CONSTRAINT "backgrounds_ref_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "spells" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(255) NOT NULL,
	"level" integer NOT NULL,
	"school" varchar(50),
	"casting_time" varchar(100),
	"casting_time_type" text DEFAULT 'action' NOT NULL,
	"range" varchar(100),
	"range_feet" integer,
	"components" varchar(20),
	"material" text,
	"material_cost" integer,
	"material_consumed" boolean DEFAULT false NOT NULL,
	"duration" varchar(100),
	"duration_rounds" integer,
	"concentration" boolean DEFAULT false NOT NULL,
	"ritual" boolean DEFAULT false NOT NULL,
	"description" text,
	"higher_levels" text,
	"damage" varchar(100),
	"damage_scaling" jsonb,
	"damage_type" varchar(50),
	"healing" varchar(100),
	"healing_scaling" jsonb,
	"save_ability" varchar(3),
	"save_effect" varchar(100),
	"attack_type" text,
	"aoe_shape" text,
	"aoe_size" integer,
	"conditions_applied" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"classes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"vfx_category" varchar(50),
	"vfx_data" jsonb,
	"is_srd" boolean DEFAULT true NOT NULL,
	"source" varchar(100),
	CONSTRAINT "spells_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(255) NOT NULL,
	"type" text DEFAULT 'adventuring_gear' NOT NULL,
	"rarity" text DEFAULT 'common' NOT NULL,
	"description" text,
	"weight" real,
	"cost" varchar(50),
	"requires_attunement" boolean DEFAULT false NOT NULL,
	"attunement_requirement" text,
	"properties" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"damage" varchar(50),
	"damage_type" varchar(50),
	"is_srd" boolean DEFAULT true NOT NULL,
	"is_magic" boolean DEFAULT false NOT NULL,
	CONSTRAINT "items_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "feats_ref" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(255) NOT NULL,
	"description" text,
	"prerequisite" text,
	"ability_increase" jsonb,
	"benefits" jsonb DEFAULT '{}'::jsonb NOT NULL,
	CONSTRAINT "feats_ref_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "conditions_ref" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(50) NOT NULL,
	"description" text,
	"effects" jsonb DEFAULT '{}'::jsonb NOT NULL,
	CONSTRAINT "conditions_ref_name_unique" UNIQUE("name")
);
--> statement-breakpoint
ALTER TABLE "class_features_ref" ADD CONSTRAINT "class_features_ref_class_id_classes_ref_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."classes_ref"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subclasses_ref" ADD CONSTRAINT "subclasses_ref_class_id_classes_ref_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."classes_ref"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "class_features_ref_class_id_idx" ON "class_features_ref" USING btree ("class_id");--> statement-breakpoint
CREATE INDEX "subclasses_ref_class_id_idx" ON "subclasses_ref" USING btree ("class_id");--> statement-breakpoint
CREATE INDEX "spells_level_idx" ON "spells" USING btree ("level");--> statement-breakpoint
CREATE INDEX "spells_school_idx" ON "spells" USING btree ("school");--> statement-breakpoint
CREATE INDEX "items_type_idx" ON "items" USING btree ("type");--> statement-breakpoint
CREATE INDEX "items_rarity_idx" ON "items" USING btree ("rarity");
