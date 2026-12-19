ALTER TABLE "ratings" ADD COLUMN "comment" text;--> statement-breakpoint
ALTER TABLE "ratings" ADD COLUMN "commented_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "ratings" ADD CONSTRAINT "ratings_comment_length" CHECK (char_length("ratings"."comment") <= 500);