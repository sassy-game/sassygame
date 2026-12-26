ALTER TABLE "discount_codes" ADD COLUMN "user_id" uuid;--> statement-breakpoint
ALTER TABLE "discount_codes" ADD COLUMN "pack_id" uuid;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "mail_token" uuid DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "discount_codes" ADD CONSTRAINT "discount_codes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "discount_codes" ADD CONSTRAINT "discount_codes_pack_id_packs_id_fk" FOREIGN KEY ("pack_id") REFERENCES "public"."packs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "discount_codes_user_idx" ON "discount_codes" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "users_mail_token_key" ON "users" USING btree ("mail_token");