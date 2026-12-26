CREATE TYPE "public"."mail_status" AS ENUM('sending', 'sent', 'failed', 'skipped');--> statement-breakpoint
CREATE TABLE "mail_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text NOT NULL,
	"kind" text NOT NULL,
	"status" "mail_status" DEFAULT 'sending' NOT NULL,
	"attempts" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sent_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "immediate_access_at" timestamp with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "mail_log_key" ON "mail_log" USING btree ("key");--> statement-breakpoint
CREATE INDEX "mail_log_kind_idx" ON "mail_log" USING btree ("kind","sent_at");