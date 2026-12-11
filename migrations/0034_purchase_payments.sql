CREATE TABLE "purchase_payment" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" text NOT NULL,
	"record_id" uuid NOT NULL,
	"amount" bigint NOT NULL,
	"paid_on" date NOT NULL,
	"source" text NOT NULL,
	"note" text,
	"cancelled_at" timestamp with time zone,
	"cancel_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "purchase_payment_amount_check" CHECK ("purchase_payment"."amount" > 0),
	CONSTRAINT "purchase_payment_source_check" CHECK ("purchase_payment"."source" in ('cash', 'bank_transfer', 'e_wallet', 'other')),
	CONSTRAINT "purchase_payment_cancel_check" CHECK (("purchase_payment"."cancelled_at" is null) = ("purchase_payment"."cancel_reason" is null))
);
--> statement-breakpoint
ALTER TABLE "purchase_payment" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "purchase_payment" ADD CONSTRAINT "purchase_payment_business_id_organization_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_payment" ADD CONSTRAINT "purchase_payment_business_id_record_id_purchase_record_business_id_id_fk" FOREIGN KEY ("business_id","record_id") REFERENCES "public"."purchase_record"("business_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "purchase_payment_business_id_record_id_idx" ON "purchase_payment" USING btree ("business_id","record_id");--> statement-breakpoint
CREATE POLICY "purchase_payment_business_isolation" ON "purchase_payment" AS PERMISSIVE FOR ALL TO public USING (business_id = current_setting('app.business_id', true)) WITH CHECK (business_id = current_setting('app.business_id', true));--> statement-breakpoint
ALTER TABLE "purchase_payment" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "purchase_payment" TO toptop_app;
