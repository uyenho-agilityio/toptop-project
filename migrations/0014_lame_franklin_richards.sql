CREATE TABLE "import_batch" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" text NOT NULL,
	"shop_id" uuid NOT NULL,
	"file_kind" text NOT NULL,
	"format_version" integer DEFAULT 1 NOT NULL,
	"file_name" text NOT NULL,
	"file_size" integer NOT NULL,
	"sheet" text,
	"total_rows" integer NOT NULL,
	"new_rows" integer NOT NULL,
	"updated_rows" integer NOT NULL,
	"unchanged_rows" integer NOT NULL,
	"status" text NOT NULL,
	"imported_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "import_batch_business_id_id_key" UNIQUE("business_id","id"),
	CONSTRAINT "import_batch_status_check" CHECK ("import_batch"."status" in ('completed')),
	CONSTRAINT "import_batch_file_kind_check" CHECK ("import_batch"."file_kind" in ('tiktok_shop_orders'))
);
--> statement-breakpoint
ALTER TABLE "import_batch" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "ad_spend" ADD COLUMN "import_id" uuid;--> statement-breakpoint
ALTER TABLE "order_line" ADD COLUMN "import_id" uuid;--> statement-breakpoint
ALTER TABLE "sales_order" ADD COLUMN "import_id" uuid;--> statement-breakpoint
ALTER TABLE "settlement_line" ADD COLUMN "import_id" uuid;--> statement-breakpoint
ALTER TABLE "import_batch" ADD CONSTRAINT "import_batch_business_id_organization_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_batch" ADD CONSTRAINT "import_batch_imported_by_user_id_fk" FOREIGN KEY ("imported_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_batch" ADD CONSTRAINT "import_batch_business_id_shop_id_shop_business_id_id_fk" FOREIGN KEY ("business_id","shop_id") REFERENCES "public"."shop"("business_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ad_spend" ADD CONSTRAINT "ad_spend_business_id_import_id_import_batch_business_id_id_fk" FOREIGN KEY ("business_id","import_id") REFERENCES "public"."import_batch"("business_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_line" ADD CONSTRAINT "order_line_business_id_import_id_import_batch_business_id_id_fk" FOREIGN KEY ("business_id","import_id") REFERENCES "public"."import_batch"("business_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_order" ADD CONSTRAINT "sales_order_business_id_import_id_import_batch_business_id_id_fk" FOREIGN KEY ("business_id","import_id") REFERENCES "public"."import_batch"("business_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settlement_line" ADD CONSTRAINT "settlement_line_business_id_import_id_import_batch_business_id_id_fk" FOREIGN KEY ("business_id","import_id") REFERENCES "public"."import_batch"("business_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE POLICY "import_batch_business_isolation" ON "import_batch" AS PERMISSIVE FOR ALL TO public USING (business_id = current_setting('app.business_id', true)) WITH CHECK (business_id = current_setting('app.business_id', true));--> statement-breakpoint
-- App role: an import writes its batch and rows inside one Business (Q-FND-2). A batch
-- is written once and never changed or deleted (Q-DUP-4: no undo in M2).
GRANT SELECT, INSERT ON "import_batch" TO toptop_app;--> statement-breakpoint
ALTER TABLE "import_batch" FORCE ROW LEVEL SECURITY;
