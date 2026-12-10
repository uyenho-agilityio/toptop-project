CREATE TABLE "reorder_setting" (
	"business_id" text PRIMARY KEY NOT NULL,
	"window_days" integer DEFAULT 30 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reorder_setting_window_days_check" CHECK ("reorder_setting"."window_days" in (7, 14, 30, 60, 90))
);
--> statement-breakpoint
ALTER TABLE "reorder_setting" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "reorder_setting" ADD CONSTRAINT "reorder_setting_business_id_organization_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE POLICY "reorder_setting_business_isolation" ON "reorder_setting" AS PERMISSIVE FOR ALL TO public USING (business_id = current_setting('app.business_id', true)) WITH CHECK (business_id = current_setting('app.business_id', true));--> statement-breakpoint
ALTER TABLE "reorder_setting" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "reorder_setting" TO toptop_app;
