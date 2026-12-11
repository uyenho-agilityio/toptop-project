-- Custom SQL migration file, put your code below! --
REVOKE UPDATE ON "purchase_record_line" FROM toptop_app;--> statement-breakpoint
GRANT UPDATE ("received_quantity", "updated_at") ON "purchase_record_line" TO toptop_app;