CREATE TABLE "member_permission" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" text NOT NULL,
	"member_id" text NOT NULL,
	"module_code" text NOT NULL,
	"level_code" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "member_permission_member_id_module_code_key" UNIQUE("member_id","module_code"),
	CONSTRAINT "member_permission_not_tax_check" CHECK ("member_permission"."module_code" <> 'tax')
);
--> statement-breakpoint
ALTER TABLE "member_permission" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "member_permission" ADD CONSTRAINT "member_permission_business_id_organization_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_permission" ADD CONSTRAINT "member_permission_module_code_module_code_fk" FOREIGN KEY ("module_code") REFERENCES "public"."module"("code") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_permission" ADD CONSTRAINT "member_permission_level_code_permission_level_code_fk" FOREIGN KEY ("level_code") REFERENCES "public"."permission_level"("code") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_permission" ADD CONSTRAINT "member_permission_business_id_member_id_member_organization_id_id_fk" FOREIGN KEY ("business_id","member_id") REFERENCES "public"."member"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE POLICY "member_permission_business_isolation" ON "member_permission" AS PERMISSIVE FOR ALL TO public USING (business_id = current_setting('app.business_id', true)) WITH CHECK (business_id = current_setting('app.business_id', true));--> statement-breakpoint
-- App role: a grant is written and read only inside a Business (Q-FND-2). FORCE
-- makes the owner filtered too, as for `shop` (migration 0001).
GRANT SELECT, INSERT, UPDATE, DELETE ON "member_permission" TO toptop_app;--> statement-breakpoint
ALTER TABLE "member_permission" FORCE ROW LEVEL SECURITY;