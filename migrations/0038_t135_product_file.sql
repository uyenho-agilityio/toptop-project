ALTER TABLE "import_batch" DROP CONSTRAINT "import_batch_file_kind_check";--> statement-breakpoint
ALTER TABLE "listing" ADD COLUMN "raw" jsonb;--> statement-breakpoint
ALTER TABLE "import_batch" ADD CONSTRAINT "import_batch_file_kind_check" CHECK ("import_batch"."file_kind" in ('tiktok_shop_orders', 'tiktok_shop_income', 'tiktok_shop_unsettled', 'tiktok_shop_affiliate', 'tiktok_shop_products'));