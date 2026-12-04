CREATE TABLE "ad_spend" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" text NOT NULL,
	"shop_id" uuid NOT NULL,
	"spend_date" date NOT NULL,
	"campaign_id" text,
	"campaign_name" text NOT NULL,
	"spend" bigint NOT NULL,
	"impressions" bigint,
	"clicks" bigint,
	"attributed_revenue" bigint,
	"source_code" text NOT NULL,
	"raw" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ad_spend_spend_check" CHECK ("ad_spend"."spend" >= 0)
);
--> statement-breakpoint
ALTER TABLE "ad_spend" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "order_line" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" text NOT NULL,
	"sales_order_id" uuid NOT NULL,
	"line_no" integer NOT NULL,
	"sku" text NOT NULL,
	"product_name" text,
	"quantity" integer NOT NULL,
	"unit_price" bigint NOT NULL,
	"discount" bigint DEFAULT 0 NOT NULL,
	"source_code" text NOT NULL,
	"raw" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "order_line_sales_order_line_no_key" UNIQUE("business_id","sales_order_id","line_no"),
	CONSTRAINT "order_line_quantity_check" CHECK ("order_line"."quantity" > 0),
	CONSTRAINT "order_line_amounts_check" CHECK ("order_line"."unit_price" >= 0 and "order_line"."discount" >= 0)
);
--> statement-breakpoint
ALTER TABLE "order_line" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "sales_order" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" text NOT NULL,
	"shop_id" uuid NOT NULL,
	"platform_order_id" text NOT NULL,
	"order_time" timestamp with time zone NOT NULL,
	"status" text NOT NULL,
	"buyer_note" text,
	"source_code" text NOT NULL,
	"raw" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sales_order_business_id_id_key" UNIQUE("business_id","id"),
	CONSTRAINT "sales_order_status_check" CHECK ("sales_order"."status" in ('to_ship', 'shipping', 'completed', 'cancelled', 'returned'))
);
--> statement-breakpoint
ALTER TABLE "sales_order" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "settlement_line" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" text NOT NULL,
	"shop_id" uuid NOT NULL,
	"settlement_id" text NOT NULL,
	"settled_date" date NOT NULL,
	"platform_order_id" text,
	"line_reference" text,
	"gross_amount" bigint,
	"platform_fee" bigint,
	"transaction_fee" bigint,
	"shipping_fee" bigint,
	"adjustments" bigint,
	"withheld_tax" bigint,
	"net_amount" bigint NOT NULL,
	"source_code" text NOT NULL,
	"raw" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "settlement_line_reference_check" CHECK ("settlement_line"."platform_order_id" is not null or "settlement_line"."line_reference" is not null)
);
--> statement-breakpoint
ALTER TABLE "settlement_line" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "ad_spend" ADD CONSTRAINT "ad_spend_business_id_organization_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ad_spend" ADD CONSTRAINT "ad_spend_source_code_record_source_code_fk" FOREIGN KEY ("source_code") REFERENCES "public"."record_source"("code") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ad_spend" ADD CONSTRAINT "ad_spend_business_id_shop_id_shop_business_id_id_fk" FOREIGN KEY ("business_id","shop_id") REFERENCES "public"."shop"("business_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_line" ADD CONSTRAINT "order_line_business_id_organization_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_line" ADD CONSTRAINT "order_line_source_code_record_source_code_fk" FOREIGN KEY ("source_code") REFERENCES "public"."record_source"("code") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_line" ADD CONSTRAINT "order_line_business_id_sales_order_id_sales_order_business_id_id_fk" FOREIGN KEY ("business_id","sales_order_id") REFERENCES "public"."sales_order"("business_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_order" ADD CONSTRAINT "sales_order_business_id_organization_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_order" ADD CONSTRAINT "sales_order_source_code_record_source_code_fk" FOREIGN KEY ("source_code") REFERENCES "public"."record_source"("code") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_order" ADD CONSTRAINT "sales_order_business_id_shop_id_shop_business_id_id_fk" FOREIGN KEY ("business_id","shop_id") REFERENCES "public"."shop"("business_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settlement_line" ADD CONSTRAINT "settlement_line_business_id_organization_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settlement_line" ADD CONSTRAINT "settlement_line_source_code_record_source_code_fk" FOREIGN KEY ("source_code") REFERENCES "public"."record_source"("code") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settlement_line" ADD CONSTRAINT "settlement_line_business_id_shop_id_shop_business_id_id_fk" FOREIGN KEY ("business_id","shop_id") REFERENCES "public"."shop"("business_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ad_spend_shop_date_campaign_key" ON "ad_spend" USING btree ("business_id","shop_id","spend_date",coalesce("campaign_id", "campaign_name"));--> statement-breakpoint
CREATE UNIQUE INDEX "sales_order_shop_platform_order_id_key" ON "sales_order" USING btree ("business_id","shop_id","platform_order_id");--> statement-breakpoint
CREATE UNIQUE INDEX "settlement_line_shop_settlement_key" ON "settlement_line" USING btree ("business_id","shop_id","settlement_id",coalesce("platform_order_id", "line_reference"));--> statement-breakpoint
CREATE POLICY "ad_spend_business_isolation" ON "ad_spend" AS PERMISSIVE FOR ALL TO public USING (business_id = current_setting('app.business_id', true)) WITH CHECK (business_id = current_setting('app.business_id', true));--> statement-breakpoint
CREATE POLICY "order_line_business_isolation" ON "order_line" AS PERMISSIVE FOR ALL TO public USING (business_id = current_setting('app.business_id', true)) WITH CHECK (business_id = current_setting('app.business_id', true));--> statement-breakpoint
CREATE POLICY "sales_order_business_isolation" ON "sales_order" AS PERMISSIVE FOR ALL TO public USING (business_id = current_setting('app.business_id', true)) WITH CHECK (business_id = current_setting('app.business_id', true));--> statement-breakpoint
CREATE POLICY "settlement_line_business_isolation" ON "settlement_line" AS PERMISSIVE FOR ALL TO public USING (business_id = current_setting('app.business_id', true)) WITH CHECK (business_id = current_setting('app.business_id', true));--> statement-breakpoint
-- App role: manual entries and, later, imports create and correct records inside a
-- Business (Q-FND-2). No DELETE is granted: a record is never deleted in M2 (Q-MAN-2).
-- FORCE makes the owner filtered too, as for `shop` (migration 0001).
GRANT SELECT, INSERT, UPDATE ON "sales_order" TO toptop_app;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "order_line" TO toptop_app;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "ad_spend" TO toptop_app;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "settlement_line" TO toptop_app;--> statement-breakpoint
ALTER TABLE "sales_order" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "order_line" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "ad_spend" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "settlement_line" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
