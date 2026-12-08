ALTER TABLE "import_batch" DROP CONSTRAINT "import_batch_file_kind_check";--> statement-breakpoint
DROP INDEX "settlement_line_unsettled_key";--> statement-breakpoint
CREATE UNIQUE INDEX "settlement_line_unsettled_key" ON "settlement_line" USING btree ("business_id","shop_id","platform_order_id","line_reference") WHERE "settlement_line"."settlement_status" = 'unsettled';--> statement-breakpoint
ALTER TABLE "import_batch" ADD CONSTRAINT "import_batch_file_kind_check" CHECK ("import_batch"."file_kind" in ('tiktok_shop_orders', 'tiktok_shop_income', 'tiktok_shop_unsettled'));