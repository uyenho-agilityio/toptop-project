-- Custom SQL migration file, put your code below! --
ALTER TABLE "sales_order" ADD COLUMN "order_channel" text;--> statement-breakpoint
-- backfill: start
WITH first_line AS (
  SELECT DISTINCT ON (ol."business_id", ol."sales_order_id")
    ol."business_id", ol."sales_order_id", ol."raw"
  FROM "order_line" ol
  ORDER BY ol."business_id", ol."sales_order_id", ol."line_no"
)
UPDATE "sales_order" so SET
  "order_channel" = NULLIF(regexp_replace(fl."raw"->>'Order Channel', '^\s+|\s+$', '', 'g'), '')
FROM first_line fl
WHERE fl."business_id" = so."business_id" AND fl."sales_order_id" = so."id";
-- backfill: end