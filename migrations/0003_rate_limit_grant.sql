-- Sign-in rate limit counters (spec Q-SEC-4): the app role reads and writes them.
-- No Business data, so no tenant RLS.
GRANT SELECT, INSERT, UPDATE, DELETE ON "rate_limit" TO toptop_app;
