ALTER TABLE "settlement_line" ALTER COLUMN "settlement_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "settlement_line" ALTER COLUMN "settled_date" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "settlement_line" ADD COLUMN "settlement_status" text DEFAULT 'settled' NOT NULL;--> statement-breakpoint
ALTER TABLE "settlement_line" ADD COLUMN "expected_settle_date" date;--> statement-breakpoint
CREATE UNIQUE INDEX "settlement_line_settled_file_key" ON "settlement_line" USING btree ("business_id","shop_id",coalesce("platform_order_id", "line_reference"),"settled_date","net_amount") WHERE "settlement_line"."settlement_id" is null and "settlement_line"."settlement_status" = 'settled';--> statement-breakpoint
CREATE UNIQUE INDEX "settlement_line_unsettled_key" ON "settlement_line" USING btree ("business_id","shop_id",coalesce("platform_order_id", "line_reference")) WHERE "settlement_line"."settlement_status" = 'unsettled';--> statement-breakpoint
ALTER TABLE "settlement_line" ADD CONSTRAINT "settlement_line_status_check" CHECK ("settlement_line"."settlement_status" in ('settled', 'unsettled'));--> statement-breakpoint
ALTER TABLE "settlement_line" ADD CONSTRAINT "settlement_line_settled_date_check" CHECK ("settlement_line"."settlement_status" = 'unsettled' or "settlement_line"."settled_date" is not null);