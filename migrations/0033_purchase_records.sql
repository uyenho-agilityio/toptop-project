CREATE TABLE "purchase_record" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" text NOT NULL,
	"number" text NOT NULL,
	"supplier_id" uuid NOT NULL,
	"status" text DEFAULT 'waiting' NOT NULL,
	"order_date" date NOT NULL,
	"due_date" date,
	"deposit_amount" bigint DEFAULT 0 NOT NULL,
	"total" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "purchase_record_business_id_id_key" UNIQUE("business_id","id"),
	CONSTRAINT "purchase_record_business_id_number_key" UNIQUE("business_id","number"),
	CONSTRAINT "purchase_record_status_check" CHECK ("purchase_record"."status" in ('waiting', 'cancelled')),
	CONSTRAINT "purchase_record_deposit_check" CHECK ("purchase_record"."deposit_amount" between 0 and "purchase_record"."total"),
	CONSTRAINT "purchase_record_due_date_check" CHECK ("purchase_record"."due_date" is null or "purchase_record"."due_date" >= "purchase_record"."order_date")
);
--> statement-breakpoint
ALTER TABLE "purchase_record" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "purchase_record_counter" (
	"business_id" text PRIMARY KEY NOT NULL,
	"last_number" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "purchase_record_counter" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "purchase_record_line" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" text NOT NULL,
	"record_id" uuid NOT NULL,
	"line_no" integer NOT NULL,
	"sku_id" uuid NOT NULL,
	"unit_kind" text NOT NULL,
	"purchase_unit_name" text,
	"conversion_factor" integer DEFAULT 1 NOT NULL,
	"quantity" integer NOT NULL,
	"stock_quantity" integer NOT NULL,
	"unit_price" bigint NOT NULL,
	"line_total" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "purchase_record_line_record_line_key" UNIQUE("business_id","record_id","line_no"),
	CONSTRAINT "purchase_record_line_unit_kind_check" CHECK ("purchase_record_line"."unit_kind" in ('stock', 'purchase')),
	CONSTRAINT "purchase_record_line_quantity_check" CHECK ("purchase_record_line"."quantity" >= 1),
	CONSTRAINT "purchase_record_line_factor_check" CHECK ("purchase_record_line"."conversion_factor" >= 1),
	CONSTRAINT "purchase_record_line_stock_quantity_check" CHECK ("purchase_record_line"."stock_quantity" = "purchase_record_line"."quantity" * "purchase_record_line"."conversion_factor"),
	CONSTRAINT "purchase_record_line_total_check" CHECK ("purchase_record_line"."line_total" = "purchase_record_line"."quantity" * "purchase_record_line"."unit_price" and "purchase_record_line"."unit_price" >= 0)
);
--> statement-breakpoint
ALTER TABLE "purchase_record_line" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "sku_supplier" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" text NOT NULL,
	"sku_id" uuid NOT NULL,
	"supplier_id" uuid NOT NULL,
	"is_main" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sku_supplier_business_sku_supplier_key" UNIQUE("business_id","sku_id","supplier_id")
);
--> statement-breakpoint
ALTER TABLE "sku_supplier" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "data_change_log" DROP CONSTRAINT "data_change_log_record_type_check";--> statement-breakpoint
ALTER TABLE "purchase_record" ADD CONSTRAINT "purchase_record_business_id_organization_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_record" ADD CONSTRAINT "purchase_record_business_id_supplier_id_supplier_business_id_id_fk" FOREIGN KEY ("business_id","supplier_id") REFERENCES "public"."supplier"("business_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_record_counter" ADD CONSTRAINT "purchase_record_counter_business_id_organization_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_record_line" ADD CONSTRAINT "purchase_record_line_business_id_organization_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_record_line" ADD CONSTRAINT "purchase_record_line_business_id_record_id_purchase_record_business_id_id_fk" FOREIGN KEY ("business_id","record_id") REFERENCES "public"."purchase_record"("business_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_record_line" ADD CONSTRAINT "purchase_record_line_business_id_sku_id_sku_business_id_id_fk" FOREIGN KEY ("business_id","sku_id") REFERENCES "public"."sku"("business_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sku_supplier" ADD CONSTRAINT "sku_supplier_business_id_organization_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sku_supplier" ADD CONSTRAINT "sku_supplier_business_id_sku_id_sku_business_id_id_fk" FOREIGN KEY ("business_id","sku_id") REFERENCES "public"."sku"("business_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sku_supplier" ADD CONSTRAINT "sku_supplier_business_id_supplier_id_supplier_business_id_id_fk" FOREIGN KEY ("business_id","supplier_id") REFERENCES "public"."supplier"("business_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "purchase_record_business_id_supplier_id_idx" ON "purchase_record" USING btree ("business_id","supplier_id");--> statement-breakpoint
CREATE INDEX "purchase_record_line_business_id_sku_id_idx" ON "purchase_record_line" USING btree ("business_id","sku_id");--> statement-breakpoint
CREATE UNIQUE INDEX "sku_supplier_one_main_key" ON "sku_supplier" USING btree ("business_id","sku_id") WHERE "sku_supplier"."is_main";--> statement-breakpoint
ALTER TABLE "data_change_log" ADD CONSTRAINT "data_change_log_record_type_check" CHECK ("data_change_log"."record_type" in ('shop', 'connection', 'import', 'manual_entry', 'member', 'invitation', 'inventory_item', 'supplier', 'purchase_record'));--> statement-breakpoint
CREATE POLICY "purchase_record_business_isolation" ON "purchase_record" AS PERMISSIVE FOR ALL TO public USING (business_id = current_setting('app.business_id', true)) WITH CHECK (business_id = current_setting('app.business_id', true));--> statement-breakpoint
CREATE POLICY "purchase_record_counter_business_isolation" ON "purchase_record_counter" AS PERMISSIVE FOR ALL TO public USING (business_id = current_setting('app.business_id', true)) WITH CHECK (business_id = current_setting('app.business_id', true));--> statement-breakpoint
CREATE POLICY "purchase_record_line_business_isolation" ON "purchase_record_line" AS PERMISSIVE FOR ALL TO public USING (business_id = current_setting('app.business_id', true)) WITH CHECK (business_id = current_setting('app.business_id', true));--> statement-breakpoint
CREATE POLICY "sku_supplier_business_isolation" ON "sku_supplier" AS PERMISSIVE FOR ALL TO public USING (business_id = current_setting('app.business_id', true)) WITH CHECK (business_id = current_setting('app.business_id', true));--> statement-breakpoint
ALTER TABLE "purchase_record" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "purchase_record_line" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "purchase_record_counter" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "sku_supplier" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "purchase_record" TO toptop_app;--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON "purchase_record_line" TO toptop_app;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "purchase_record_counter" TO toptop_app;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "sku_supplier" TO toptop_app;
