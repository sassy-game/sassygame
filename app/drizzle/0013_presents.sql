CREATE TABLE "presents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"token" text NOT NULL,
	"order_id" uuid NOT NULL,
	"recipient_email" text,
	"sender_name" text NOT NULL,
	"message" text,
	"locale" text DEFAULT 'et' NOT NULL,
	"send_at" timestamp with time zone,
	"sent_at" timestamp with time zone,
	"activated_at" timestamp with time zone,
	"expires_at" timestamp with time zone NOT NULL,
	"opened_at" timestamp with time zone,
	"opened_by" uuid,
	"voided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "presents" ADD CONSTRAINT "presents_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presents" ADD CONSTRAINT "presents_opened_by_users_id_fk" FOREIGN KEY ("opened_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "presents_token_key" ON "presents" USING btree ("token");--> statement-breakpoint
CREATE UNIQUE INDEX "presents_order_key" ON "presents" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "presents_opened_by_idx" ON "presents" USING btree ("opened_by");