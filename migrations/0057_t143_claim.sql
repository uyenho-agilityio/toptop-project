CREATE TABLE "claim" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" text NOT NULL,
	"sales_order_id" uuid NOT NULL,
	"claimed_at" timestamp with time zone NOT NULL,
	"claimed_by" text NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "claim_note_check" CHECK ("claim"."note" is null or length("claim"."note") <= 500)
);
--> statement-breakpoint
ALTER TABLE "claim" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "claim_window" (
	"business_id" text NOT NULL,
	"platform_code" text NOT NULL,
	"hours" integer DEFAULT 24 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "claim_window_business_id_platform_code_pk" PRIMARY KEY("business_id","platform_code"),
	CONSTRAINT "claim_window_platform_check" CHECK ("claim_window"."platform_code" in ('tiktok_shop', 'shopee')),
	CONSTRAINT "claim_window_hours_check" CHECK ("claim_window"."hours" between 1 and 720)
);
--> statement-breakpoint
ALTER TABLE "claim_window" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "data_change_log" DROP CONSTRAINT "data_change_log_record_type_check";--> statement-breakpoint
ALTER TABLE "claim" ADD CONSTRAINT "claim_business_id_organization_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "claim" ADD CONSTRAINT "claim_claimed_by_user_id_fk" FOREIGN KEY ("claimed_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "claim" ADD CONSTRAINT "claim_business_id_sales_order_id_sales_order_business_id_id_fk" FOREIGN KEY ("business_id","sales_order_id") REFERENCES "public"."sales_order"("business_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "claim_window" ADD CONSTRAINT "claim_window_business_id_organization_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "claim_business_order_key" ON "claim" USING btree ("business_id","sales_order_id");--> statement-breakpoint
ALTER TABLE "data_change_log" ADD CONSTRAINT "data_change_log_record_type_check" CHECK ("data_change_log"."record_type" in ('shop', 'connection', 'import', 'manual_entry', 'member', 'invitation', 'inventory_item', 'supplier', 'purchase_record', 'cost_setting', 'unit_cost_estimate', 'claim'));--> statement-breakpoint
CREATE POLICY "claim_business_isolation" ON "claim" AS PERMISSIVE FOR ALL TO public USING (business_id = current_setting('app.business_id', true)) WITH CHECK (business_id = current_setting('app.business_id', true));--> statement-breakpoint
CREATE POLICY "claim_window_business_isolation" ON "claim_window" AS PERMISSIVE FOR ALL TO public USING (business_id = current_setting('app.business_id', true)) WITH CHECK (business_id = current_setting('app.business_id', true));
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "claim" TO toptop_app;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "claim_window" TO toptop_app;
