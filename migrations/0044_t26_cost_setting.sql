CREATE TABLE "cost_setting" (
	"business_id" text NOT NULL,
	"platform" text NOT NULL,
	"total_rate" double precision,
	"split_platform_fee_rate" double precision,
	"split_transaction_fee_rate" double precision,
	"split_transaction_fee_fixed" bigint,
	"split_other_fee_rate" double precision,
	"shipping_per_order" bigint,
	"packaging_per_order" bigint,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cost_setting_business_id_platform_pk" PRIMARY KEY("business_id","platform"),
	CONSTRAINT "cost_setting_total_rate_check" CHECK ("cost_setting"."total_rate" is null or ("cost_setting"."total_rate" between 0 and 1)),
	CONSTRAINT "cost_setting_split_check" CHECK (("cost_setting"."split_platform_fee_rate" is null and "cost_setting"."split_transaction_fee_rate" is null and "cost_setting"."split_transaction_fee_fixed" is null and "cost_setting"."split_other_fee_rate" is null) or ("cost_setting"."split_platform_fee_rate" between 0 and 1 and "cost_setting"."split_transaction_fee_rate" between 0 and 1 and "cost_setting"."split_other_fee_rate" between 0 and 1 and "cost_setting"."split_transaction_fee_fixed" >= 0)),
	CONSTRAINT "cost_setting_per_order_check" CHECK (("cost_setting"."shipping_per_order" is null or "cost_setting"."shipping_per_order" >= 0) and ("cost_setting"."packaging_per_order" is null or "cost_setting"."packaging_per_order" >= 0))
);
--> statement-breakpoint
ALTER TABLE "cost_setting" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "cost_setting" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "cost_setting" TO toptop_app;--> statement-breakpoint
ALTER TABLE "cost_setting" ADD CONSTRAINT "cost_setting_business_id_organization_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cost_setting" ADD CONSTRAINT "cost_setting_platform_platform_code_fk" FOREIGN KEY ("platform") REFERENCES "public"."platform"("code") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE POLICY "cost_setting_business_isolation" ON "cost_setting" AS PERMISSIVE FOR ALL TO public USING (business_id = current_setting('app.business_id', true)) WITH CHECK (business_id = current_setting('app.business_id', true));