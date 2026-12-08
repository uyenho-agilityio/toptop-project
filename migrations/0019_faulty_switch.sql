ALTER TABLE "settlement_line" DROP CONSTRAINT "settlement_line_status_check";--> statement-breakpoint
ALTER TABLE "settlement_line" DROP CONSTRAINT "settlement_line_settled_date_check";--> statement-breakpoint
ALTER TABLE "settlement_line" ADD CONSTRAINT "settlement_line_status_check" CHECK ("settlement_line"."settlement_status" in ('settled', 'unsettled', 'replaced'));--> statement-breakpoint
ALTER TABLE "settlement_line" ADD CONSTRAINT "settlement_line_settled_date_check" CHECK ("settlement_line"."settlement_status" <> 'settled' or "settlement_line"."settled_date" is not null);