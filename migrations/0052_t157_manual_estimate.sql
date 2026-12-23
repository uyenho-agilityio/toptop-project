ALTER TABLE "unit_cost_estimate" DROP CONSTRAINT "unit_cost_estimate_source_check";--> statement-breakpoint
ALTER TABLE "unit_cost_estimate" ALTER COLUMN "listing_price" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "unit_cost_estimate" ADD CONSTRAINT "unit_cost_estimate_source_check" CHECK ("unit_cost_estimate"."source" in ('listing_price', 'listing_price_divided', 'manual'));