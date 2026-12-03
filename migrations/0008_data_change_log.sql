CREATE TABLE "data_change_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" text NOT NULL,
	"actor_user_id" text NOT NULL,
	"action" text NOT NULL,
	"record_type" text NOT NULL,
	"record_id" text NOT NULL,
	"before" jsonb,
	"after" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "data_change_log_record_type_check" CHECK ("data_change_log"."record_type" in ('shop', 'connection', 'import', 'manual_entry', 'member', 'invitation'))
);
--> statement-breakpoint
ALTER TABLE "data_change_log" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "data_change_log" ADD CONSTRAINT "data_change_log_business_id_organization_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "data_change_log" ADD CONSTRAINT "data_change_log_actor_user_id_user_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "data_change_log_business_created_idx" ON "data_change_log" USING btree ("business_id","created_at");--> statement-breakpoint
CREATE POLICY "data_change_log_business_isolation" ON "data_change_log" AS PERMISSIVE FOR ALL TO public USING (business_id = current_setting('app.business_id', true)) WITH CHECK (business_id = current_setting('app.business_id', true));--> statement-breakpoint
-- App role: the change log is append-only (Q-LOG-2). It can insert and read an
-- entry inside a Business, and never update or delete one. FORCE makes the owner
-- filtered too, as for `member_permission` (migration 0005).
GRANT SELECT, INSERT ON "data_change_log" TO toptop_app;--> statement-breakpoint
ALTER TABLE "data_change_log" FORCE ROW LEVEL SECURITY;
