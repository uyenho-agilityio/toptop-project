CREATE TABLE "stock_serial_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" text NOT NULL,
	"stock_serial_id" uuid NOT NULL,
	"from_order_line_id" uuid NOT NULL,
	"to_order_line_id" uuid NOT NULL,
	"moved_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "stock_serial_history" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "stock_serial_history" ADD CONSTRAINT "stock_serial_history_business_id_organization_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_serial_history" ADD CONSTRAINT "stock_serial_history_business_id_stock_serial_id_stock_serial_business_id_id_fk" FOREIGN KEY ("business_id","stock_serial_id") REFERENCES "public"."stock_serial"("business_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_serial_history" ADD CONSTRAINT "stock_serial_history_business_id_from_order_line_id_order_line_business_id_id_fk" FOREIGN KEY ("business_id","from_order_line_id") REFERENCES "public"."order_line"("business_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_serial_history" ADD CONSTRAINT "stock_serial_history_business_id_to_order_line_id_order_line_business_id_id_fk" FOREIGN KEY ("business_id","to_order_line_id") REFERENCES "public"."order_line"("business_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE POLICY "stock_serial_history_business_read" ON "stock_serial_history" AS PERMISSIVE FOR SELECT TO public USING (business_id = current_setting('app.business_id', true));--> statement-breakpoint
CREATE POLICY "stock_serial_history_business_insert" ON "stock_serial_history" AS PERMISSIVE FOR INSERT TO public WITH CHECK (business_id = current_setting('app.business_id', true));--> statement-breakpoint
ALTER TABLE "stock_serial_history" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
GRANT SELECT, INSERT ON "stock_serial_history" TO toptop_app;
