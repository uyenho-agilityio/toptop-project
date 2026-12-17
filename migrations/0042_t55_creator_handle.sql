-- Custom SQL migration file, put your code below! --
ALTER TABLE "sales_order" ADD COLUMN "creator_handle" text;--> statement-breakpoint
-- backfill: start
WITH first_line AS (
  SELECT DISTINCT ON (ol."business_id", ol."sales_order_id")
    ol."business_id", ol."sales_order_id", ol."raw"
  FROM "order_line" ol
  ORDER BY ol."business_id", ol."sales_order_id", ol."line_no"
)
UPDATE "sales_order" so SET
  "creator_handle" = NULLIF(regexp_replace(fl."raw"->>'Creator Handle', '^\s+|\s+$', '', 'g'), '')
FROM first_line fl
WHERE fl."business_id" = so."business_id" AND fl."sales_order_id" = so."id";
-- backfill: end