-- T-65: the app role may delete a product only while no item refers to it. A draft product is
-- removed with its draft item when Combo or Link replaces it (D2). A product that still has an
-- item is never deleted (Q-CAT-6).
GRANT DELETE ON "product" TO toptop_app;--> statement-breakpoint
CREATE POLICY "product_unreferenced_delete_only" ON "product" AS RESTRICTIVE FOR DELETE TO public USING (
  NOT EXISTS (SELECT 1 FROM "sku" s WHERE s."product_id" = "product"."id")
);
