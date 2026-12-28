ALTER TABLE "threshold" ADD COLUMN "rfm_champion_recency" integer DEFAULT 4 NOT NULL;--> statement-breakpoint
ALTER TABLE "threshold" ADD COLUMN "rfm_champion_frequency" integer DEFAULT 4 NOT NULL;--> statement-breakpoint
ALTER TABLE "threshold" ADD COLUMN "rfm_loyal_frequency" integer DEFAULT 4 NOT NULL;--> statement-breakpoint
ALTER TABLE "threshold" ADD COLUMN "rfm_at_risk_recency" integer DEFAULT 2 NOT NULL;--> statement-breakpoint
ALTER TABLE "threshold" ADD COLUMN "rfm_at_risk_frequency" integer DEFAULT 3 NOT NULL;--> statement-breakpoint
ALTER TABLE "threshold" ADD COLUMN "rfm_lost_recency" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "threshold" ADD COLUMN "rfm_lost_frequency" integer DEFAULT 2 NOT NULL;--> statement-breakpoint
ALTER TABLE "threshold" ADD CONSTRAINT "threshold_rfm_check" CHECK ("threshold"."rfm_champion_recency" between 1 and 5 and "threshold"."rfm_champion_frequency" between 1 and 5 and "threshold"."rfm_loyal_frequency" between 1 and 5 and "threshold"."rfm_at_risk_recency" between 1 and 5 and "threshold"."rfm_at_risk_frequency" between 1 and 5 and "threshold"."rfm_lost_recency" between 1 and 5 and "threshold"."rfm_lost_frequency" between 1 and 5);