-- The bundle "Kolm maailma" (Maria, 21.12): one order, one pack from each world. Additive: a new table, and a bundle order has no single pack.
CREATE TABLE "order_packs" (
	"order_id" uuid NOT NULL,
	"pack_id" uuid NOT NULL,
	"price_cents" integer NOT NULL,
	CONSTRAINT "order_packs_order_id_pack_id_pk" PRIMARY KEY("order_id","pack_id")
);
--> statement-breakpoint
ALTER TABLE "orders" ALTER COLUMN "pack_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "order_packs" ADD CONSTRAINT "order_packs_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_packs" ADD CONSTRAINT "order_packs_pack_id_packs_id_fk" FOREIGN KEY ("pack_id") REFERENCES "public"."packs"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "order_packs_pack_idx" ON "order_packs" USING btree ("pack_id");