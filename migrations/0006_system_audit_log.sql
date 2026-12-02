CREATE TABLE "system_audit_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_user_id" text NOT NULL,
	"action" text NOT NULL,
	"target_type" text NOT NULL,
	"target_id" text NOT NULL,
	"business_id" text,
	"details" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "system_audit_log_target_type_check" CHECK ("system_audit_log"."target_type" in ('user', 'business', 'invitation'))
);
--> statement-breakpoint
ALTER TABLE "system_audit_log" ADD CONSTRAINT "system_audit_log_actor_user_id_user_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
-- App role: the System Admin log is append-only for the app (T-125). It has no
-- Business data and no tenant RLS; the log viewer (M7) reads it later.
GRANT SELECT, INSERT ON "system_audit_log" TO toptop_app;
