ALTER TABLE "threshold" ADD COLUMN "fee_tolerance_points" double precision DEFAULT 0.02 NOT NULL;--> statement-breakpoint
ALTER TABLE "threshold" ADD COLUMN "fee_tolerance_vnd" integer DEFAULT 5000 NOT NULL;--> statement-breakpoint
ALTER TABLE "threshold" ADD CONSTRAINT "threshold_fee_check" CHECK (("threshold"."fee_tolerance_points" between 0 and 1) and "threshold"."fee_tolerance_vnd" >= 0);