CREATE TABLE "threshold" (
	"business_id" text PRIMARY KEY NOT NULL,
	"slow_min_orders" integer DEFAULT 3 NOT NULL,
	"slow_drop_rate" double precision DEFAULT 0.3 NOT NULL,
	"slow_cover_days" integer DEFAULT 90 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "threshold_slow_check" CHECK ("threshold"."slow_min_orders" >= 0 and ("threshold"."slow_drop_rate" between 0 and 1) and "threshold"."slow_cover_days" >= 0)
);
--> statement-breakpoint
ALTER TABLE "threshold" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "threshold" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "threshold" TO toptop_app;--> statement-breakpoint
ALTER TABLE "threshold" ADD CONSTRAINT "threshold_business_id_organization_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE POLICY "threshold_business_isolation" ON "threshold" AS PERMISSIVE FOR ALL TO public USING (business_id = current_setting('app.business_id', true)) WITH CHECK (business_id = current_setting('app.business_id', true));