CREATE TABLE "platform_auth_state" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" text NOT NULL,
	"shop_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"state_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"pending_shops" jsonb,
	"pending_tokens_encrypted" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "platform_auth_state_state_hash_key" UNIQUE("state_hash")
);
--> statement-breakpoint
ALTER TABLE "platform_auth_state" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "platform_connection" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" text NOT NULL,
	"shop_id" uuid NOT NULL,
	"platform_code" text NOT NULL,
	"status" text DEFAULT 'connected' NOT NULL,
	"external_shop_id" text,
	"external_shop_name" text,
	"access_token_encrypted" text,
	"refresh_token_encrypted" text,
	"token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scopes" text[],
	"connected_at" timestamp with time zone,
	"disconnected_at" timestamp with time zone,
	"last_sync_at" timestamp with time zone,
	"last_sync_status" text,
	"last_error" text,
	"last_error_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "platform_connection_shop_id_key" UNIQUE("shop_id"),
	CONSTRAINT "platform_connection_status_check" CHECK ("platform_connection"."status" in ('connected', 'expired', 'error', 'disconnected')),
	CONSTRAINT "platform_connection_last_sync_status_check" CHECK ("platform_connection"."last_sync_status" in ('running', 'succeeded', 'failed'))
);
--> statement-breakpoint
ALTER TABLE "platform_connection" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "platform_auth_state" ADD CONSTRAINT "platform_auth_state_business_id_organization_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform_auth_state" ADD CONSTRAINT "platform_auth_state_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform_auth_state" ADD CONSTRAINT "platform_auth_state_business_id_shop_id_shop_business_id_id_fk" FOREIGN KEY ("business_id","shop_id") REFERENCES "public"."shop"("business_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform_connection" ADD CONSTRAINT "platform_connection_business_id_organization_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform_connection" ADD CONSTRAINT "platform_connection_platform_code_platform_code_fk" FOREIGN KEY ("platform_code") REFERENCES "public"."platform"("code") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform_connection" ADD CONSTRAINT "platform_connection_business_id_shop_id_platform_code_shop_business_id_id_platform_code_fk" FOREIGN KEY ("business_id","shop_id","platform_code") REFERENCES "public"."shop"("business_id","id","platform_code") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "platform_auth_state_business_id_idx" ON "platform_auth_state" USING btree ("business_id");--> statement-breakpoint
CREATE UNIQUE INDEX "platform_connection_platform_external_shop_key" ON "platform_connection" USING btree ("platform_code","external_shop_id") WHERE "platform_connection"."external_shop_id" is not null and "platform_connection"."status" <> 'disconnected';--> statement-breakpoint
CREATE INDEX "platform_connection_business_id_idx" ON "platform_connection" USING btree ("business_id");--> statement-breakpoint
CREATE INDEX "platform_connection_status_idx" ON "platform_connection" USING btree ("status");--> statement-breakpoint
CREATE POLICY "platform_auth_state_business_isolation" ON "platform_auth_state" AS PERMISSIVE FOR ALL TO public USING (business_id = current_setting('app.business_id', true)) WITH CHECK (business_id = current_setting('app.business_id', true));--> statement-breakpoint
CREATE POLICY "platform_connection_business_isolation" ON "platform_connection" AS PERMISSIVE FOR ALL TO public USING (business_id = current_setting('app.business_id', true)) WITH CHECK (business_id = current_setting('app.business_id', true));--> statement-breakpoint
-- App role: a connection and a pending authorization are read and written only
-- inside a Business (Q-FND-2). FORCE makes the owner filtered too, as for `shop`
-- (migration 0001). A connection is never deleted: a disconnect keeps the row.
GRANT SELECT, INSERT, UPDATE ON "platform_connection" TO toptop_app;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "platform_auth_state" TO toptop_app;--> statement-breakpoint
ALTER TABLE "platform_connection" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "platform_auth_state" FORCE ROW LEVEL SECURITY;
