ALTER TABLE "login_tokens" ADD COLUMN "offers" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "offers_consent_at" timestamp with time zone;--> statement-breakpoint
-- CHALLENGES (Maria, 20.12): one plain deck; the old "challenge" card was a deed card too, now one type for both.
UPDATE "cards" SET "type" = 'task' WHERE "type" = 'challenge';
