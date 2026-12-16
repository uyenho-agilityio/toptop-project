ALTER TABLE "sales_order" ADD COLUMN "substatus" text;--> statement-breakpoint
ALTER TABLE "sales_order" ADD COLUMN "cancel_return_type" text;--> statement-breakpoint
ALTER TABLE "sales_order" ADD COLUMN "cancelled_by" text;--> statement-breakpoint
ALTER TABLE "sales_order" ADD COLUMN "cancel_reason" text;--> statement-breakpoint
ALTER TABLE "sales_order" ADD COLUMN "recipient_province" text;--> statement-breakpoint
ALTER TABLE "sales_order" ADD COLUMN "payment_method" text;--> statement-breakpoint
ALTER TABLE "sales_order" ADD COLUMN "outcome" text;--> statement-breakpoint
-- backfill: start
WITH first_line AS (
  SELECT DISTINCT ON (ol."business_id", ol."sales_order_id")
    ol."business_id", ol."sales_order_id", ol."raw"
  FROM "order_line" ol
  ORDER BY ol."business_id", ol."sales_order_id", ol."line_no"
),
cleaned AS (
  SELECT
    so."id", so."business_id", so."status",
    fl."raw" IS NOT NULL AS has_line_raw,
    NULLIF(regexp_replace(fl."raw"->>'Order Substatus', '^\s+|\s+$', '', 'g'), '') AS substatus,
    NULLIF(regexp_replace(fl."raw"->>'Cancelation/Return Type', '^\s+|\s+$', '', 'g'), '') AS cancel_return_type,
    NULLIF(regexp_replace(fl."raw"->>'Cancel By', '^\s+|\s+$', '', 'g'), '') AS cancelled_by,
    NULLIF(regexp_replace(fl."raw"->>'Cancel Reason', '^\s+|\s+$', '', 'g'), '') AS cancel_reason,
    NULLIF(regexp_replace(fl."raw"->>'Province', '^\s+|\s+$', '', 'g'), '') AS recipient_province,
    NULLIF(regexp_replace(fl."raw"->>'Payment Method', '^\s+|\s+$', '', 'g'), '') AS payment_text,
    NULLIF(regexp_replace(fl."raw"->>'Shipped Time', '^\s+|\s+$', '', 'g'), '') AS shipped_time
  FROM "sales_order" so
  LEFT JOIN first_line fl
    ON fl."business_id" = so."business_id" AND fl."sales_order_id" = so."id"
)
UPDATE "sales_order" so SET
  "substatus" = c.substatus,
  "cancel_return_type" = c.cancel_return_type,
  "cancelled_by" = c.cancelled_by,
  "cancel_reason" = c.cancel_reason,
  "recipient_province" = c.recipient_province,
  "payment_method" = CASE
    WHEN NOT c.has_line_raw THEN NULL
    WHEN c.payment_text IS NULL THEN 'unknown'
    WHEN c.payment_text = 'Thanh toán khi giao hàng' THEN 'cod'
    ELSE 'prepaid'
  END,
  "outcome" = CASE
    WHEN c.cancel_return_type = 'Return/Refund' THEN 'return_refund'
    WHEN c.status = 'returned' THEN 'unclassified'
    WHEN c.status <> 'cancelled' THEN 'valid'
    WHEN c.shipped_time IS NOT NULL THEN 'failed_delivery'
    WHEN c.cancel_return_type IS DISTINCT FROM 'Cancel' THEN 'unclassified'
    WHEN c.cancelled_by = 'User' THEN 'buyer_cancel'
    WHEN c.cancelled_by = 'Seller' THEN 'seller_cancel'
    WHEN c.cancelled_by = 'System' AND c.cancel_reason = 'Khách hàng trễ hạn thanh toán' THEN 'buyer_cancel'
    ELSE 'unclassified'
  END
FROM cleaned c
WHERE c."id" = so."id" AND c."business_id" = so."business_id";
-- backfill: end
--> statement-breakpoint
ALTER TABLE "sales_order" ALTER COLUMN "outcome" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "sales_order" ADD CONSTRAINT "sales_order_outcome_check" CHECK ("sales_order"."outcome" in ('buyer_cancel', 'seller_cancel', 'failed_delivery', 'return_refund', 'valid', 'unclassified'));--> statement-breakpoint
ALTER TABLE "sales_order" ADD CONSTRAINT "sales_order_payment_method_check" CHECK ("sales_order"."payment_method" is null or "sales_order"."payment_method" in ('cod', 'prepaid', 'unknown'));
