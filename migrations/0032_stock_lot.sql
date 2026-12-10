CREATE TABLE "stock_lot" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" text NOT NULL,
	"sku_id" uuid NOT NULL,
	"lot_code" text NOT NULL,
	"expires_on" date NOT NULL,
	"manufactured_on" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stock_lot_business_id_id_key" UNIQUE("business_id","id"),
	CONSTRAINT "stock_lot_code_check" CHECK (char_length("stock_lot"."lot_code") between 1 and 40)
);
--> statement-breakpoint
ALTER TABLE "stock_lot" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "stock_lot" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "stock_movement" DROP CONSTRAINT "stock_movement_type_check";--> statement-breakpoint
ALTER TABLE "stock_movement" ADD COLUMN "lot_id" uuid;--> statement-breakpoint
ALTER TABLE "stock_lot" ADD CONSTRAINT "stock_lot_business_id_organization_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_lot" ADD CONSTRAINT "stock_lot_business_id_sku_id_sku_business_id_id_fk" FOREIGN KEY ("business_id","sku_id") REFERENCES "public"."sku"("business_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "stock_lot_business_sku_code_key" ON "stock_lot" USING btree ("business_id","sku_id",lower("lot_code"));--> statement-breakpoint
ALTER TABLE "stock_movement" ADD CONSTRAINT "stock_movement_business_id_lot_id_stock_lot_business_id_id_fk" FOREIGN KEY ("business_id","lot_id") REFERENCES "public"."stock_lot"("business_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movement" ADD CONSTRAINT "stock_movement_type_check" CHECK ("stock_movement"."movement_type" in ('count', 'receipt', 'sale', 'cancel_restock', 'return_restock', 'damage', 'other_issue', 'adjustment', 'lot_split'));--> statement-breakpoint
CREATE POLICY "stock_lot_business_isolation" ON "stock_lot" AS PERMISSIVE FOR ALL TO public USING (business_id = current_setting('app.business_id', true)) WITH CHECK (business_id = current_setting('app.business_id', true));--> statement-breakpoint
GRANT SELECT, INSERT ON "stock_lot" TO toptop_app;
