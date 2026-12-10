CREATE TABLE "listing" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" text NOT NULL,
	"shop_id" uuid NOT NULL,
	"platform_sku_id" text NOT NULL,
	"seller_sku" text,
	"name" text NOT NULL,
	"variation" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "listing_business_id_id_key" UNIQUE("business_id","id"),
	CONSTRAINT "listing_status_check" CHECK ("listing"."status" in ('pending', 'linked'))
);
--> statement-breakpoint
ALTER TABLE "listing" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "listing_component" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" text NOT NULL,
	"listing_id" uuid NOT NULL,
	"sku_id" uuid NOT NULL,
	"quantity" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "listing_component_listing_sku_key" UNIQUE("business_id","listing_id","sku_id"),
	CONSTRAINT "listing_component_quantity_check" CHECK ("listing_component"."quantity" > 0)
);
--> statement-breakpoint
ALTER TABLE "listing_component" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "listing" ADD CONSTRAINT "listing_business_id_organization_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listing" ADD CONSTRAINT "listing_business_id_shop_id_shop_business_id_id_fk" FOREIGN KEY ("business_id","shop_id") REFERENCES "public"."shop"("business_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listing_component" ADD CONSTRAINT "listing_component_business_id_organization_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listing_component" ADD CONSTRAINT "listing_component_business_id_listing_id_listing_business_id_id_fk" FOREIGN KEY ("business_id","listing_id") REFERENCES "public"."listing"("business_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listing_component" ADD CONSTRAINT "listing_component_business_id_sku_id_sku_business_id_id_fk" FOREIGN KEY ("business_id","sku_id") REFERENCES "public"."sku"("business_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "listing_business_shop_platform_sku_key" ON "listing" USING btree ("business_id","shop_id","platform_sku_id");--> statement-breakpoint
CREATE POLICY "listing_business_isolation" ON "listing" AS PERMISSIVE FOR ALL TO public USING (business_id = current_setting('app.business_id', true)) WITH CHECK (business_id = current_setting('app.business_id', true));--> statement-breakpoint
CREATE POLICY "listing_component_business_isolation" ON "listing_component" AS PERMISSIVE FOR ALL TO public USING (business_id = current_setting('app.business_id', true)) WITH CHECK (business_id = current_setting('app.business_id', true));
--> statement-breakpoint
-- Backfill (T-65, Q3): one pending listing per existing shop and platform SKU ID, so
-- orders imported before M3 show on the confirmation screen without a re-import.
INSERT INTO "listing" ("business_id", "shop_id", "platform_sku_id", "seller_sku", "name", "variation", "status")
SELECT DISTINCT ON (ol."business_id", so."shop_id", ol."sku")
  ol."business_id",
  so."shop_id",
  ol."sku",
  NULLIF(ol."raw"->>'Seller SKU', ''),
  COALESCE(ol."product_name", ol."sku"),
  ol."variation",
  'pending'
FROM "order_line" ol
JOIN "sales_order" so ON so."id" = ol."sales_order_id" AND so."business_id" = ol."business_id"
ORDER BY ol."business_id", so."shop_id", ol."sku", ol."created_at"
ON CONFLICT DO NOTHING;

--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "listing" TO toptop_app;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "listing_component" TO toptop_app;
