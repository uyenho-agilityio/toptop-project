CREATE TABLE "sku_purchase_unit" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" text NOT NULL,
	"sku_id" uuid NOT NULL,
	"name" text NOT NULL,
	"factor" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sku_purchase_unit_business_id_sku_id_key" UNIQUE("business_id","sku_id"),
	CONSTRAINT "sku_purchase_unit_name_check" CHECK (char_length("sku_purchase_unit"."name") between 1 and 20),
	CONSTRAINT "sku_purchase_unit_factor_check" CHECK ("sku_purchase_unit"."factor" between 1 and 1000000)
);
--> statement-breakpoint
ALTER TABLE "sku_purchase_unit" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "product" ADD COLUMN "option_names" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "product" ADD COLUMN "tracking_mode" text DEFAULT 'quantity' NOT NULL;--> statement-breakpoint
ALTER TABLE "sku" ADD COLUMN "lead_time_days" integer;--> statement-breakpoint
ALTER TABLE "sku" ADD COLUMN "safety_stock" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "sku_purchase_unit" ADD CONSTRAINT "sku_purchase_unit_business_id_organization_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sku_purchase_unit" ADD CONSTRAINT "sku_purchase_unit_business_id_sku_id_sku_business_id_id_fk" FOREIGN KEY ("business_id","sku_id") REFERENCES "public"."sku"("business_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product" ADD CONSTRAINT "product_option_names_check" CHECK (cardinality("product"."option_names") <= 3);--> statement-breakpoint
ALTER TABLE "product" ADD CONSTRAINT "product_tracking_mode_check" CHECK ("product"."tracking_mode" in ('quantity', 'lot', 'serial'));--> statement-breakpoint
ALTER TABLE "sku" ADD CONSTRAINT "sku_lead_time_days_check" CHECK ("sku"."lead_time_days" is null or "sku"."lead_time_days" >= 0);--> statement-breakpoint
ALTER TABLE "sku" ADD CONSTRAINT "sku_safety_stock_check" CHECK ("sku"."safety_stock" >= 0);--> statement-breakpoint
CREATE POLICY "sku_purchase_unit_business_isolation" ON "sku_purchase_unit" AS PERMISSIVE FOR ALL TO public USING (business_id = current_setting('app.business_id', true)) WITH CHECK (business_id = current_setting('app.business_id', true));
-- App role: the Admin sets, changes and clears the purchase unit. It is configuration,
-- not history, so DELETE is granted (Q-CAT-6 covers items only). FORCE makes the owner
-- filtered too (migration 0013).
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "sku_purchase_unit" TO toptop_app;--> statement-breakpoint
ALTER TABLE "sku_purchase_unit" FORCE ROW LEVEL SECURITY;