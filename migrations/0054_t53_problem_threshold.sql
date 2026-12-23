ALTER TABLE "threshold" ADD COLUMN "problem_min_orders" integer DEFAULT 10 NOT NULL;--> statement-breakpoint
ALTER TABLE "threshold" ADD COLUMN "problem_drop_rate" double precision DEFAULT 0.3 NOT NULL;--> statement-breakpoint
ALTER TABLE "threshold" ADD COLUMN "problem_return_rate" double precision DEFAULT 0.1 NOT NULL;--> statement-breakpoint
ALTER TABLE "threshold" ADD COLUMN "problem_cover_days" integer DEFAULT 7 NOT NULL;--> statement-breakpoint
ALTER TABLE "threshold" ADD CONSTRAINT "threshold_problem_check" CHECK ("threshold"."problem_min_orders" >= 0 and ("threshold"."problem_drop_rate" between 0 and 1) and ("threshold"."problem_return_rate" between 0 and 1) and "threshold"."problem_cover_days" >= 0);