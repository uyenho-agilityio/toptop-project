-- The change log policy is split (Q-LOG-2): a Business reads and inserts its own
-- rows, and no policy allows an update or a delete, even if a grant were added.
DROP POLICY "data_change_log_business_isolation" ON "data_change_log";--> statement-breakpoint
CREATE POLICY "data_change_log_business_read" ON "data_change_log" AS PERMISSIVE FOR SELECT TO public USING (business_id = current_setting('app.business_id', true));--> statement-breakpoint
CREATE POLICY "data_change_log_business_insert" ON "data_change_log" AS PERMISSIVE FOR INSERT TO public WITH CHECK (business_id = current_setting('app.business_id', true));
