CREATE TABLE "unit_cost_estimate" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" text NOT NULL,
	"sku_id" uuid NOT NULL,
	"unit_cost" integer NOT NULL,
	"source" text NOT NULL,
	"combo_divisor" integer,
	"listing_price" integer NOT NULL,
	"created_by" text NOT NULL,
	"superseded_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "unit_cost_estimate_source_check" CHECK ("unit_cost_estimate"."source" in ('listing_price', 'listing_price_divided')),
	CONSTRAINT "unit_cost_estimate_cost_check" CHECK ("unit_cost_estimate"."unit_cost" >= 0)
);
--> statement-breakpoint
ALTER TABLE "unit_cost_estimate" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "unit_cost_estimate" ADD CONSTRAINT "unit_cost_estimate_business_id_organization_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "unit_cost_estimate" ADD CONSTRAINT "unit_cost_estimate_business_id_sku_id_sku_business_id_id_fk" FOREIGN KEY ("business_id","sku_id") REFERENCES "public"."sku"("business_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "unit_cost_estimate_open_key" ON "unit_cost_estimate" USING btree ("business_id","sku_id") WHERE "unit_cost_estimate"."superseded_at" is null;--> statement-breakpoint
CREATE POLICY "unit_cost_estimate_business_isolation" ON "unit_cost_estimate" AS PERMISSIVE FOR ALL TO public USING (business_id = current_setting('app.business_id', true)) WITH CHECK (business_id = current_setting('app.business_id', true));--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "unit_cost_estimate" TO toptop_app;
