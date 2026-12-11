ALTER TABLE "purchase_record" DROP CONSTRAINT "purchase_record_status_check";--> statement-breakpoint
ALTER TABLE "purchase_record_line" ADD COLUMN "received_quantity" integer;--> statement-breakpoint
ALTER TABLE "sku" ADD COLUMN "stock_value" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "sku" ADD COLUMN "unpriced_quantity" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "stock_movement" ADD COLUMN "value" bigint;--> statement-breakpoint
ALTER TABLE "purchase_record" ADD CONSTRAINT "purchase_record_status_check" CHECK ("purchase_record"."status" in ('waiting', 'received', 'cancelled'));--> statement-breakpoint
GRANT UPDATE ON "purchase_record_line" TO toptop_app;