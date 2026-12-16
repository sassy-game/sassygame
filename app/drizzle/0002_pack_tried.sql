-- "Proovi läbi": when an admin last played a pack to its end before it went live, and a fingerprint of what it held then.
ALTER TABLE "packs" ADD COLUMN IF NOT EXISTS "tried_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "packs" ADD COLUMN IF NOT EXISTS "tried_hash" text;
