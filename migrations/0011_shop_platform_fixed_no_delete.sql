-- A shop belongs to one platform for its whole life (Q-SHOP-1). The service never
-- changes it, and this trigger refuses it even for a direct update.
CREATE OR REPLACE FUNCTION shop_platform_is_fixed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.platform_code IS DISTINCT FROM OLD.platform_code THEN
    RAISE EXCEPTION 'shop platform cannot change (Q-SHOP-1)';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER "shop_platform_fixed" BEFORE UPDATE OF "platform_code" ON "shop" FOR EACH ROW EXECUTE FUNCTION shop_platform_is_fixed();--> statement-breakpoint
-- Shops are never deleted (Q-SHOP-2): deactivate instead. The app role loses DELETE
-- on shop, so a deleted row cannot be written even by a later code change.
REVOKE DELETE ON "shop" FROM toptop_app;
