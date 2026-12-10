CREATE TABLE "stock_location" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" text NOT NULL,
	"name" text NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stock_location_business_id_id_key" UNIQUE("business_id","id")
);
--> statement-breakpoint
ALTER TABLE "stock_location" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "stock_movement" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" text NOT NULL,
	"sku_id" uuid NOT NULL,
	"location_id" uuid NOT NULL,
	"movement_type" text NOT NULL,
	"quantity" integer NOT NULL,
	"reason_code" text,
	"note" text,
	"effective_date" date NOT NULL,
	"reverses_movement_id" uuid,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stock_movement_business_id_id_key" UNIQUE("business_id","id"),
	CONSTRAINT "stock_movement_type_check" CHECK ("stock_movement"."movement_type" in ('count', 'receipt', 'sale', 'cancel_restock', 'return_restock', 'damage', 'other_issue', 'adjustment'))
);
--> statement-breakpoint
ALTER TABLE "stock_movement" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "stock_location" ADD CONSTRAINT "stock_location_business_id_organization_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movement" ADD CONSTRAINT "stock_movement_business_id_organization_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movement" ADD CONSTRAINT "stock_movement_business_id_sku_id_sku_business_id_id_fk" FOREIGN KEY ("business_id","sku_id") REFERENCES "public"."sku"("business_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movement" ADD CONSTRAINT "stock_movement_business_id_location_id_stock_location_business_id_id_fk" FOREIGN KEY ("business_id","location_id") REFERENCES "public"."stock_location"("business_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movement" ADD CONSTRAINT "stock_movement_business_id_reverses_movement_id_stock_movement_business_id_id_fk" FOREIGN KEY ("business_id","reverses_movement_id") REFERENCES "public"."stock_movement"("business_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "stock_location_one_default_key" ON "stock_location" USING btree ("business_id") WHERE "stock_location"."is_default";--> statement-breakpoint
CREATE POLICY "stock_location_business_isolation" ON "stock_location" AS PERMISSIVE FOR ALL TO public USING (business_id = current_setting('app.business_id', true)) WITH CHECK (business_id = current_setting('app.business_id', true));--> statement-breakpoint
CREATE POLICY "stock_movement_business_isolation" ON "stock_movement" AS PERMISSIVE FOR ALL TO public USING (business_id = current_setting('app.business_id', true)) WITH CHECK (business_id = current_setting('app.business_id', true));--> statement-breakpoint
ALTER TABLE "stock_location" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "stock_movement" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
-- The ledger is append-only: the app role reads and inserts only (T-72, Q-STK-2).
GRANT SELECT, INSERT ON "stock_movement" TO toptop_app;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "stock_location" TO toptop_app;--> statement-breakpoint
-- One hidden default location for every Business that exists today (Q-STK-1).
INSERT INTO "stock_location" ("business_id", "name", "is_default")
SELECT "id", 'Default', true FROM "organization";
