-- T-65, D2: the app role may delete an item only while it is a draft that nothing refers
-- to (a "Pending confirmation" item that Combo or Link replaces). Items with history are
-- never deleted (Q-CAT-6). The restrictive policy is combined with the business policy.
GRANT DELETE ON "sku" TO toptop_app;--> statement-breakpoint
CREATE POLICY "sku_draft_delete_only" ON "sku" AS RESTRICTIVE FOR DELETE TO public USING (
  "sku"."status" = 'draft'
  AND NOT EXISTS (SELECT 1 FROM "listing_component" lc WHERE lc."sku_id" = "sku"."id")
);
