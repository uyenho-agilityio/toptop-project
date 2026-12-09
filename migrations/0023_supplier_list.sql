CREATE TABLE "supplier" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" text NOT NULL,
	"name" text NOT NULL,
	"contact_person" text,
	"phone" text,
	"email" text,
	"address" text,
	"notes" text,
	"lead_time_days" integer,
	"credit_days" integer,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "supplier_business_id_id_key" UNIQUE("business_id","id"),
	CONSTRAINT "supplier_name_check" CHECK (char_length("supplier"."name") between 1 and 120),
	CONSTRAINT "supplier_lead_time_days_check" CHECK ("supplier"."lead_time_days" is null or "supplier"."lead_time_days" between 0 and 365),
	CONSTRAINT "supplier_credit_days_check" CHECK ("supplier"."credit_days" is null or "supplier"."credit_days" between 0 and 365),
	CONSTRAINT "supplier_status_check" CHECK ("supplier"."status" in ('active', 'inactive'))
);
--> statement-breakpoint
ALTER TABLE "supplier" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "data_change_log" DROP CONSTRAINT "data_change_log_record_type_check";--> statement-breakpoint
ALTER TABLE "supplier" ADD CONSTRAINT "supplier_business_id_organization_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "supplier_business_id_normalized_name_key" ON "supplier" USING btree ("business_id",lower(btrim("name")));--> statement-breakpoint
ALTER TABLE "data_change_log" ADD CONSTRAINT "data_change_log_record_type_check" CHECK ("data_change_log"."record_type" in ('shop', 'connection', 'import', 'manual_entry', 'member', 'invitation', 'inventory_item', 'supplier'));--> statement-breakpoint
CREATE POLICY "supplier_business_isolation" ON "supplier" AS PERMISSIVE FOR ALL TO public USING (business_id = current_setting('app.business_id', true)) WITH CHECK (business_id = current_setting('app.business_id', true));--> statement-breakpoint
-- App role: the Admin adds and edits suppliers, and nothing deletes them (deactivated
-- instead). FORCE makes the owner filtered too (migration 0013).
GRANT SELECT, INSERT, UPDATE ON "supplier" TO toptop_app;--> statement-breakpoint
ALTER TABLE "supplier" FORCE ROW LEVEL SECURITY;
