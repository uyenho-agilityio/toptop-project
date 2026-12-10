-- T-65: the platform link tables force row-level security, as every other tenant table does,
-- so the table owner is also held to the Business policy.
ALTER TABLE "listing" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "listing_component" FORCE ROW LEVEL SECURITY;
