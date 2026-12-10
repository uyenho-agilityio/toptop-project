ALTER TABLE "order_line" ADD CONSTRAINT "order_line_business_id_id_key" UNIQUE("business_id","id");--> statement-breakpoint
CREATE TABLE "stock_return" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" text NOT NULL,
	"order_line_id" uuid NOT NULL,
	"sku_id" uuid NOT NULL,
	"quantity" integer NOT NULL,
	"state" text DEFAULT 'awaiting' NOT NULL,
	"reason_code" text,
	"note" text,
	"resolved_by" text,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stock_return_business_id_id_key" UNIQUE("business_id","id"),
	CONSTRAINT "stock_return_state_check" CHECK ("stock_return"."state" in ('awaiting', 'sellable', 'damaged', 'not_received')),
	CONSTRAINT "stock_return_quantity_check" CHECK ("stock_return"."quantity" > 0)
);
--> statement-breakpoint
ALTER TABLE "stock_return" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "stock_movement" ADD COLUMN "order_line_id" uuid;--> statement-breakpoint
ALTER TABLE "stock_return" ADD CONSTRAINT "stock_return_business_id_organization_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_return" ADD CONSTRAINT "stock_return_business_id_order_line_id_order_line_business_id_id_fk" FOREIGN KEY ("business_id","order_line_id") REFERENCES "public"."order_line"("business_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_return" ADD CONSTRAINT "stock_return_business_id_sku_id_sku_business_id_id_fk" FOREIGN KEY ("business_id","sku_id") REFERENCES "public"."sku"("business_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "stock_return_open_key" ON "stock_return" USING btree ("business_id","order_line_id","sku_id") WHERE "stock_return"."state" = 'awaiting';--> statement-breakpoint
ALTER TABLE "stock_movement" ADD CONSTRAINT "stock_movement_business_id_order_line_id_order_line_business_id_id_fk" FOREIGN KEY ("business_id","order_line_id") REFERENCES "public"."order_line"("business_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE POLICY "stock_return_business_isolation" ON "stock_return" AS PERMISSIVE FOR ALL TO public USING (business_id = current_setting('app.business_id', true)) WITH CHECK (business_id = current_setting('app.business_id', true));
--> statement-breakpoint
ALTER TABLE "stock_return" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "stock_return" TO toptop_app;
