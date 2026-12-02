-- The app role may write the System Admin log but not read it: the log viewer
-- (M7) is the only reader and will grant SELECT again when it is built.
REVOKE SELECT ON "system_audit_log" FROM toptop_app;
