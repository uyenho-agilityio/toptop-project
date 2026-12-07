CREATE TABLE "affiliate_line" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" text NOT NULL,
	"shop_id" uuid NOT NULL,
	"platform_order_id" text NOT NULL,
	"sku_id" text NOT NULL,
	"product_name" text,
	"sku_name" text,
	"order_status" text NOT NULL,
	"creator_name" text,
	"paid_amount" bigint,
	"commission_estimate" bigint,
	"commission_actual" bigint,
	"shop_ad_commission_estimate" bigint,
	"shop_ad_commission_actual" bigint,
	"paid_date" date,
	"source_code" text NOT NULL,
	"import_id" uuid,
	"raw" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "affiliate_line" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "affiliate_line" TO toptop_app;--> statement-breakpoint
ALTER TABLE "import_batch" DROP CONSTRAINT "import_batch_file_kind_check";--> statement-breakpoint
ALTER TABLE "affiliate_line" ADD CONSTRAINT "affiliate_line_business_id_organization_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "affiliate_line" ADD CONSTRAINT "affiliate_line_source_code_record_source_code_fk" FOREIGN KEY ("source_code") REFERENCES "public"."record_source"("code") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "affiliate_line" ADD CONSTRAINT "affiliate_line_business_id_import_id_import_batch_business_id_id_fk" FOREIGN KEY ("business_id","import_id") REFERENCES "public"."import_batch"("business_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "affiliate_line" ADD CONSTRAINT "affiliate_line_business_id_shop_id_shop_business_id_id_fk" FOREIGN KEY ("business_id","shop_id") REFERENCES "public"."shop"("business_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "affiliate_line_key" ON "affiliate_line" USING btree ("business_id","shop_id","platform_order_id","sku_id");--> statement-breakpoint
ALTER TABLE "import_batch" ADD CONSTRAINT "import_batch_file_kind_check" CHECK ("import_batch"."file_kind" in ('tiktok_shop_orders', 'tiktok_shop_income', 'tiktok_shop_unsettled', 'tiktok_shop_affiliate'));--> statement-breakpoint
CREATE POLICY "affiliate_line_business_isolation" ON "affiliate_line" AS PERMISSIVE FOR ALL TO public USING (business_id = current_setting('app.business_id', true)) WITH CHECK (business_id = current_setting('app.business_id', true));