CREATE TABLE "stock_serial" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" text NOT NULL,
	"sku_id" uuid NOT NULL,
	"serial" text NOT NULL,
	"status" text DEFAULT 'in_stock' NOT NULL,
	"received_movement_id" uuid NOT NULL,
	"received_on" date NOT NULL,
	"order_line_id" uuid,
	"sold_on" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stock_serial_business_id_id_key" UNIQUE("business_id","id"),
	CONSTRAINT "stock_serial_business_serial_key" UNIQUE("business_id","serial"),
	CONSTRAINT "stock_serial_status_check" CHECK ("stock_serial"."status" in ('in_stock', 'sold', 'returned_sellable', 'returned_damaged')),
	CONSTRAINT "stock_serial_serial_check" CHECK (char_length("stock_serial"."serial") between 1 and 40)
);
--> statement-breakpoint
ALTER TABLE "stock_serial" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "stock_serial" ADD CONSTRAINT "stock_serial_business_id_organization_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_serial" ADD CONSTRAINT "stock_serial_business_id_sku_id_sku_business_id_id_fk" FOREIGN KEY ("business_id","sku_id") REFERENCES "public"."sku"("business_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_serial" ADD CONSTRAINT "stock_serial_business_id_received_movement_id_stock_movement_business_id_id_fk" FOREIGN KEY ("business_id","received_movement_id") REFERENCES "public"."stock_movement"("business_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_serial" ADD CONSTRAINT "stock_serial_business_id_order_line_id_order_line_business_id_id_fk" FOREIGN KEY ("business_id","order_line_id") REFERENCES "public"."order_line"("business_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE POLICY "stock_serial_business_isolation" ON "stock_serial" AS PERMISSIVE FOR ALL TO public USING (business_id = current_setting('app.business_id', true)) WITH CHECK (business_id = current_setting('app.business_id', true));
--> statement-breakpoint
ALTER TABLE "stock_serial" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
GRANT SELECT, INSERT ON "stock_serial" TO toptop_app;--> statement-breakpoint
GRANT UPDATE ("status", "order_line_id", "sold_on", "updated_at") ON "stock_serial" TO toptop_app;
