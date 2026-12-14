CREATE TABLE "expiry_setting" (
	"business_id" text PRIMARY KEY NOT NULL,
	"warn_days" integer DEFAULT 30 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "expiry_setting_warn_days_check" CHECK ("expiry_setting"."warn_days" between 1 and 365)
);
--> statement-breakpoint
ALTER TABLE "expiry_setting" ADD CONSTRAINT "expiry_setting_business_id_organization_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expiry_setting" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "expiry_setting" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "expiry_setting_business_isolation" ON "expiry_setting" AS PERMISSIVE FOR ALL TO public USING (business_id = current_setting('app.business_id', true)) WITH CHECK (business_id = current_setting('app.business_id', true));--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "expiry_setting" TO toptop_app;
