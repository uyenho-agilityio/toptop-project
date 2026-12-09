CREATE TABLE "product" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" text NOT NULL,
	"name" text NOT NULL,
	"category_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "product_business_id_id_key" UNIQUE("business_id","id"),
	CONSTRAINT "product_name_check" CHECK (char_length("product"."name") between 1 and 120)
);
--> statement-breakpoint
ALTER TABLE "product" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "product_category" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" text NOT NULL,
	"name" text NOT NULL,
	"parent_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "product_category_business_id_id_key" UNIQUE("business_id","id"),
	CONSTRAINT "product_category_name_check" CHECK (char_length("product_category"."name") between 1 and 60)
);
--> statement-breakpoint
ALTER TABLE "product_category" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "sku" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" text NOT NULL,
	"product_id" uuid NOT NULL,
	"code" text NOT NULL,
	"option_values" text[] DEFAULT '{}' NOT NULL,
	"unit" text NOT NULL,
	"sale_price" bigint,
	"manual_reorder_level" integer,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sku_business_id_id_key" UNIQUE("business_id","id"),
	CONSTRAINT "sku_code_check" CHECK (char_length("sku"."code") between 1 and 40),
	CONSTRAINT "sku_unit_check" CHECK (char_length("sku"."unit") between 1 and 20),
	CONSTRAINT "sku_option_values_check" CHECK (cardinality("sku"."option_values") <= 3),
	CONSTRAINT "sku_sale_price_check" CHECK ("sku"."sale_price" is null or "sku"."sale_price" >= 0),
	CONSTRAINT "sku_manual_reorder_level_check" CHECK ("sku"."manual_reorder_level" is null or "sku"."manual_reorder_level" >= 0),
	CONSTRAINT "sku_status_check" CHECK ("sku"."status" in ('draft', 'active', 'inactive'))
);
--> statement-breakpoint
ALTER TABLE "sku" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "data_change_log" DROP CONSTRAINT "data_change_log_record_type_check";--> statement-breakpoint
ALTER TABLE "product" ADD CONSTRAINT "product_business_id_organization_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product" ADD CONSTRAINT "product_business_id_category_id_product_category_business_id_id_fk" FOREIGN KEY ("business_id","category_id") REFERENCES "public"."product_category"("business_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_category" ADD CONSTRAINT "product_category_business_id_organization_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_category" ADD CONSTRAINT "product_category_business_id_parent_id_product_category_business_id_id_fk" FOREIGN KEY ("business_id","parent_id") REFERENCES "public"."product_category"("business_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sku" ADD CONSTRAINT "sku_business_id_organization_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sku" ADD CONSTRAINT "sku_business_id_product_id_product_business_id_id_fk" FOREIGN KEY ("business_id","product_id") REFERENCES "public"."product"("business_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "product_category_business_id_normalized_name_key" ON "product_category" USING btree ("business_id",lower(btrim("name")));--> statement-breakpoint
CREATE UNIQUE INDEX "sku_business_id_normalized_code_key" ON "sku" USING btree ("business_id",lower(btrim("code")));--> statement-breakpoint
CREATE INDEX "sku_business_id_product_id_idx" ON "sku" USING btree ("business_id","product_id");--> statement-breakpoint
ALTER TABLE "data_change_log" ADD CONSTRAINT "data_change_log_record_type_check" CHECK ("data_change_log"."record_type" in ('shop', 'connection', 'import', 'manual_entry', 'member', 'invitation', 'inventory_item'));--> statement-breakpoint
CREATE POLICY "product_business_isolation" ON "product" AS PERMISSIVE FOR ALL TO public USING (business_id = current_setting('app.business_id', true)) WITH CHECK (business_id = current_setting('app.business_id', true));--> statement-breakpoint
CREATE POLICY "product_category_business_isolation" ON "product_category" AS PERMISSIVE FOR ALL TO public USING (business_id = current_setting('app.business_id', true)) WITH CHECK (business_id = current_setting('app.business_id', true));--> statement-breakpoint
CREATE POLICY "sku_business_isolation" ON "sku" AS PERMISSIVE FOR ALL TO public USING (business_id = current_setting('app.business_id', true)) WITH CHECK (business_id = current_setting('app.business_id', true));--> statement-breakpoint
-- App role: the Admin adds and edits products and items, and nothing deletes them
-- (Q-CAT-6). No DELETE is granted. FORCE makes the owner filtered too (migration 0013).
GRANT SELECT, INSERT, UPDATE ON "product_category" TO toptop_app;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "product" TO toptop_app;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "sku" TO toptop_app;--> statement-breakpoint
ALTER TABLE "product_category" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "product" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "sku" FORCE ROW LEVEL SECURITY;
