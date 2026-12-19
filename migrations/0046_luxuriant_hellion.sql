CREATE TABLE "cost_method_setting" (
	"business_id" text NOT NULL,
	"method" text DEFAULT 'lot_cost' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cost_method_setting_business_id_pk" PRIMARY KEY("business_id"),
	CONSTRAINT "cost_method_setting_method_check" CHECK ("cost_method_setting"."method" in ('lot_cost'))
);
--> statement-breakpoint
ALTER TABLE "cost_method_setting" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "stock_lot" ADD COLUMN "unit_cost" bigint;--> statement-breakpoint
ALTER TABLE "cost_method_setting" ADD CONSTRAINT "cost_method_setting_business_id_organization_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE POLICY "cost_method_setting_business_isolation" ON "cost_method_setting" AS PERMISSIVE FOR ALL TO public USING (business_id = current_setting('app.business_id', true)) WITH CHECK (business_id = current_setting('app.business_id', true));
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "cost_method_setting" TO toptop_app;
