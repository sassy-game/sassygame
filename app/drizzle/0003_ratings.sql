CREATE TABLE "ratings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pack_id" uuid NOT NULL,
	"scenario_id" uuid,
	"user_id" uuid,
	"device" text,
	"rater" text NOT NULL,
	"stars" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ratings_stars_range" CHECK ("ratings"."stars" between 1 and 5),
	CONSTRAINT "ratings_one_rater" CHECK (("ratings"."user_id" is null) <> ("ratings"."device" is null))
);
--> statement-breakpoint
ALTER TABLE "ratings" ADD CONSTRAINT "ratings_pack_id_packs_id_fk" FOREIGN KEY ("pack_id") REFERENCES "public"."packs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ratings" ADD CONSTRAINT "ratings_scenario_id_scenarios_id_fk" FOREIGN KEY ("scenario_id") REFERENCES "public"."scenarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ratings" ADD CONSTRAINT "ratings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ratings_deck_rater_key" ON "ratings" USING btree ("pack_id","rater") WHERE "ratings"."scenario_id" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "ratings_scenario_rater_key" ON "ratings" USING btree ("scenario_id","rater") WHERE "ratings"."scenario_id" is not null;--> statement-breakpoint
CREATE INDEX "ratings_pack_idx" ON "ratings" USING btree ("pack_id");