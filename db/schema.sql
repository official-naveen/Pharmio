BEGIN;

-- Multi-tenant pharmacy platform (PostgreSQL 15+)
-- Updated & fixed schema:
--   1. weekly_confirmed_at and stock_items defaults/constraints placed in CREATE TABLE
--   2. sync_quantity() handles INSERT, UPDATE (including stock_item_id changes), and DELETE
--   3. confirm_weekly_stock() and create_sale() revoke PUBLIC execute and grant to shop_app
--   4. create_sale() validates JSON array shape, non-empty/positive qty, non-negative price,
--      and duplicate batch_id entries cleanly
--   5. public_shops & public_stock defined once in their final form (so search_shops matches)
--   6. Added missing indexes on stock_batches, sales, and sale_items

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE shops (
  id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  subdomain           TEXT NOT NULL UNIQUE
                      CHECK (subdomain ~ '^[a-z0-9]([a-z0-9-]{1,61}[a-z0-9])$'
                             AND subdomain NOT IN ('www','admin','api','mail','app')),
  type                TEXT NOT NULL CHECK (type IN ('retail','hospital')),
  name                TEXT NOT NULL,
  licence_holder      TEXT NOT NULL,
  address             TEXT NOT NULL,
  district            TEXT NOT NULL,
  pincode             CHAR(6) NOT NULL CHECK (pincode ~ '^[0-9]{6}$'),
  phone               TEXT NOT NULL,
  email               TEXT,
  opening_hours       TEXT,
  gstin               CHAR(15),
  status              TEXT NOT NULL DEFAULT 'pending'
                      CHECK (status IN ('pending','verified','live','suspended')),
  stock_updated_at    TIMESTAMPTZ,
  weekly_confirmed_at TIMESTAMPTZ,       -- compulsory weekly confirmation (billing alone does not count)
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Logins; private, never shown on shop sites
CREATE TABLE users (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  shop_id       BIGINT REFERENCES shops(id),   -- NULL for platform admins
  mobile        TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('owner','staff','admin')),
  CHECK ((role = 'admin') = (shop_id IS NULL))
);

CREATE TABLE licences (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  shop_id     BIGINT NOT NULL REFERENCES shops(id),
  form_type   TEXT NOT NULL,          -- e.g. 20, 21, 20B, 21B
  licence_no  TEXT NOT NULL,
  valid_until DATE,                   -- retention or expiry date
  file_key    TEXT,                   -- private storage
  verified_at TIMESTAMPTZ,
  verified_by BIGINT REFERENCES users(id),
  UNIQUE (form_type, licence_no),
  CHECK ((verified_at IS NULL) = (verified_by IS NULL))
);

CREATE TABLE pharmacists (
  id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  shop_id           BIGINT NOT NULL REFERENCES shops(id),
  name              TEXT NOT NULL,
  registration_no   TEXT NOT NULL,
  reg_valid_until   DATE,
  photo_key         TEXT,
  certificate_key   TEXT,             -- private
  consent_at        TIMESTAMPTZ NOT NULL,
  active_from       DATE NOT NULL,
  active_to         DATE,             -- NULL = currently appointed
  CHECK (active_to IS NULL OR active_to >= active_from)
);

-- Batches hold the quantity; stock_items.quantity is their synced total
CREATE TABLE stock_items (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  shop_id        BIGINT NOT NULL REFERENCES shops(id),
  medicine_name  TEXT NOT NULL,
  composition    TEXT,
  company        TEXT NOT NULL,
  pack           TEXT NOT NULL DEFAULT '',
  quantity       INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  mrp            NUMERIC(10,2) CHECK (mrp >= 0),
  purchase_price NUMERIC(10,2) CHECK (purchase_price >= 0),       -- hospital pharmacies
  sale_price     NUMERIC(10,2) CHECK (sale_price >= 0),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (id, shop_id)
);

CREATE TABLE stock_batches (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  shop_id       BIGINT NOT NULL,
  stock_item_id BIGINT NOT NULL,
  batch_no      TEXT NOT NULL,
  expiry_date   DATE NOT NULL,
  quantity      INTEGER NOT NULL CHECK (quantity >= 0),
  FOREIGN KEY (stock_item_id, shop_id) REFERENCES stock_items (id, shop_id),
  UNIQUE (stock_item_id, batch_no)
);

-- Billing
CREATE TABLE sales (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  shop_id      BIGINT NOT NULL REFERENCES shops(id),
  bill_no      BIGINT NOT NULL,
  sold_by      BIGINT NOT NULL REFERENCES users(id),
  patient_name TEXT,
  prescriber   TEXT,
  sold_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (shop_id, bill_no)
);

CREATE TABLE sale_items (
  sale_id    BIGINT NOT NULL REFERENCES sales(id),
  batch_id   BIGINT NOT NULL REFERENCES stock_batches(id),
  quantity   INTEGER NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(10,2) NOT NULL CHECK (unit_price >= 0),
  PRIMARY KEY (sale_id, batch_id)
);

-- QR codes: the image is generated from target_url
CREATE TABLE qr_codes (
  shop_id    BIGINT PRIMARY KEY REFERENCES shops(id),
  target_url TEXT NOT NULL UNIQUE,   -- https://<subdomain>.yourdomain.com
  scan_count BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Notifications (in-app inbox plus outgoing delivery queue)
CREATE TABLE notifications (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id    BIGINT NOT NULL REFERENCES users(id),
  type       TEXT NOT NULL CHECK (type IN
             ('registration','approval','suspension','licence_expiry',
              'pharmacist_expiry','stock_overdue','announcement')),
  title      TEXT NOT NULL,
  body       TEXT NOT NULL,
  dedupe_key TEXT,               -- stops repeat reminders
  read_at    TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, dedupe_key)
);

CREATE TABLE notification_deliveries (
  notification_id BIGINT NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
  channel    TEXT NOT NULL CHECK (channel IN ('sms','email','whatsapp','push')),
  status     TEXT NOT NULL DEFAULT 'queued'
             CHECK (status IN ('queued','sent','failed')),
  attempts   INTEGER NOT NULL DEFAULT 0,
  sent_at    TIMESTAMPTZ,
  PRIMARY KEY (notification_id, channel)
);

-- Indexes
CREATE INDEX ON licences (shop_id);
CREATE INDEX ON pharmacists (shop_id);
CREATE INDEX ON users (shop_id);
CREATE UNIQUE INDEX stock_unique
  ON stock_items (shop_id, lower(medicine_name), lower(company), lower(pack));
CREATE INDEX ON stock_batches (shop_id);
CREATE INDEX ON stock_batches (stock_item_id);
CREATE INDEX ON stock_batches (expiry_date);
CREATE INDEX ON sales (shop_id, sold_at DESC);
CREATE INDEX ON sale_items (batch_id);
CREATE INDEX ON notifications (user_id, created_at DESC);
CREATE INDEX ON notification_deliveries (status) WHERE status <> 'sent';
CREATE INDEX shops_name_search ON shops USING gin (name gin_trgm_ops);

-- Helpers
CREATE FUNCTION current_shop() RETURNS bigint LANGUAGE sql STABLE AS
  $$ SELECT NULLIF(current_setting('app.shop_id', true), '')::bigint $$;

CREATE FUNCTION current_app_user() RETURNS bigint LANGUAGE sql STABLE AS
  $$ SELECT NULLIF(current_setting('app.user_id', true), '')::bigint $$;

-- Timestamps
CREATE FUNCTION set_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at := now(); RETURN NEW; END $$;

CREATE TRIGGER shops_touch BEFORE UPDATE ON shops
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER stock_touch BEFORE UPDATE ON stock_items
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE FUNCTION mark_stock_updated() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE shops SET stock_updated_at = now()
  WHERE id = COALESCE(NEW.shop_id, OLD.shop_id)
    AND stock_updated_at IS DISTINCT FROM now();
  RETURN NULL;
END $$;

CREATE TRIGGER stock_mark AFTER INSERT OR UPDATE OR DELETE ON stock_items
  FOR EACH ROW EXECUTE FUNCTION mark_stock_updated();

-- Keep stock_items.quantity synced across INSERT, UPDATE (including item reassignment), and DELETE
CREATE FUNCTION sync_quantity() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    UPDATE stock_items SET quantity = (
      SELECT COALESCE(SUM(quantity), 0) FROM stock_batches
      WHERE stock_item_id = NEW.stock_item_id
    )
    WHERE id = NEW.stock_item_id;
  END IF;

  IF TG_OP = 'DELETE' OR (TG_OP = 'UPDATE' AND OLD.stock_item_id IS DISTINCT FROM NEW.stock_item_id) THEN
    UPDATE stock_items SET quantity = (
      SELECT COALESCE(SUM(quantity), 0) FROM stock_batches
      WHERE stock_item_id = OLD.stock_item_id
    )
    WHERE id = OLD.stock_item_id;
  END IF;

  RETURN NULL;
END $$;

CREATE TRIGGER batch_sync AFTER INSERT OR UPDATE OR DELETE ON stock_batches
  FOR EACH ROW EXECUTE FUNCTION sync_quantity();

-- Public views: the only source for shop sites
CREATE VIEW public_shops AS
  SELECT id, subdomain, type, name, licence_holder, address, district, pincode,
         phone, email, opening_hours, gstin, stock_updated_at, weekly_confirmed_at
  FROM shops WHERE status = 'live';

CREATE VIEW public_licences AS
  SELECT l.shop_id, l.form_type, l.licence_no
  FROM licences l JOIN public_shops s ON s.id = l.shop_id
  WHERE l.verified_at IS NOT NULL
    AND (l.valid_until IS NULL OR l.valid_until >= CURRENT_DATE);

CREATE VIEW public_pharmacists AS
  SELECT p.shop_id, p.name, p.registration_no, p.photo_key
  FROM pharmacists p JOIN public_shops s ON s.id = p.shop_id
  WHERE p.active_from <= CURRENT_DATE
    AND (p.active_to IS NULL OR p.active_to >= CURRENT_DATE);

-- Public stock: non-expired batches only; hidden when weekly confirmation is overdue (>7 days or NULL)
CREATE VIEW public_stock AS
  SELECT i.shop_id, i.medicine_name, i.composition, i.company, i.pack,
         COALESCE((SELECT SUM(b.quantity) FROM stock_batches b
                   WHERE b.stock_item_id = i.id
                     AND b.expiry_date > CURRENT_DATE), 0)::integer AS quantity,
         i.mrp,
         CASE WHEN s.type = 'hospital' THEN i.purchase_price END AS purchase_price,
         CASE WHEN s.type = 'hospital' THEN i.sale_price END AS sale_price,
         i.updated_at
  FROM stock_items i JOIN public_shops s ON s.id = i.shop_id
  WHERE s.weekly_confirmed_at >= now() - interval '7 days';

-- Public shop search by name, subdomain, district or pincode
CREATE FUNCTION search_shops(q text) RETURNS SETOF public_shops
LANGUAGE sql STABLE AS $$
  SELECT * FROM public_shops
  WHERE length(trim(q)) >= 2 AND (
        name ILIKE '%' || trim(q) || '%'
     OR subdomain ILIKE trim(q) || '%'
     OR district ILIKE trim(q) || '%'
     OR pincode = trim(q))
  ORDER BY name LIMIT 20;
$$;

-- Notifications helpers
CREATE FUNCTION notify(p_shop bigint, p_role text, p_type text, p_title text,
                       p_body text, p_key text DEFAULT NULL)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  WITH n AS (
    INSERT INTO notifications (user_id, type, title, body, dedupe_key)
    SELECT id, p_type, p_title, p_body, p_key FROM users
    WHERE role = p_role AND (p_shop IS NULL OR shop_id = p_shop)
    ON CONFLICT (user_id, dedupe_key) DO NOTHING
    RETURNING id)
  INSERT INTO notification_deliveries (notification_id, channel)
  SELECT id, 'sms' FROM n;
$$;
REVOKE EXECUTE ON FUNCTION notify(bigint, text, text, text, text, text) FROM PUBLIC;

CREATE FUNCTION shop_status_notify() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status IN ('verified','live') THEN
    PERFORM notify(NEW.id,'owner','approval','Shop ' || NEW.status,
                   NEW.name || ' is now ' || NEW.status);
  ELSIF NEW.status = 'suspended' THEN
    PERFORM notify(NEW.id,'owner','suspension','Shop suspended',
                   'Please contact support.');
  END IF;
  RETURN NULL;
END $$;

CREATE TRIGGER shops_status AFTER UPDATE OF status ON shops
  FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION shop_status_notify();

CREATE FUNCTION owner_registered() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM notify(NULL,'admin','registration','New shop to verify',
                 'Shop ID ' || NEW.shop_id, 'reg:' || NEW.shop_id);
  RETURN NULL;
END $$;

CREATE TRIGGER users_owner AFTER INSERT ON users
  FOR EACH ROW WHEN (NEW.role = 'owner') EXECUTE FUNCTION owner_registered();

-- Run once a day from your scheduler (privileged role)
CREATE FUNCTION daily_reminders() RETURNS void
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  PERFORM notify(shop_id,'owner','licence_expiry','Licence expiry',
    licence_no || ' valid until ' || valid_until, 'lic:'||id||':'||valid_until)
  FROM licences WHERE valid_until <= CURRENT_DATE + 30;
  PERFORM notify(shop_id,'owner','pharmacist_expiry','Pharmacist registration expiry',
    name || ' valid until ' || reg_valid_until, 'ph:'||id||':'||reg_valid_until)
  FROM pharmacists WHERE active_to IS NULL AND reg_valid_until <= CURRENT_DATE + 30;
  PERFORM notify(id,'owner','stock_overdue','Update your stock',
    'Weekly stock update is due.', 'stock:'||to_char(now(),'IYYY-IW'))
  FROM shops WHERE status = 'live'
    AND COALESCE(weekly_confirmed_at, created_at) < now() - interval '7 days';
END $$;
REVOKE EXECUTE ON FUNCTION daily_reminders() FROM PUBLIC;

-- Compulsory weekly confirmation (billing alone does not count)
CREATE FUNCTION confirm_weekly_stock() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_shop bigint := current_shop();
  v_user bigint := current_app_user();
BEGIN
  IF v_shop IS NULL OR NOT EXISTS (
    SELECT 1 FROM users WHERE id = v_user AND shop_id = v_shop
  ) THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  UPDATE shops SET weekly_confirmed_at = now() WHERE id = v_shop;
END $$;

-- Atomic billing function
-- p_items: [{"batch_id":1,"quantity":2,"unit_price":15.5}]
CREATE FUNCTION create_sale(p_items jsonb, p_patient text DEFAULT NULL,
                            p_prescriber text DEFAULT NULL)
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_shop bigint := current_shop();
  v_user bigint := current_app_user();
  v_sale bigint;
  i record;
BEGIN
  IF v_shop IS NULL OR NOT EXISTS (
    SELECT 1 FROM users WHERE id = v_user AND shop_id = v_shop
  ) THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Empty bill';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_to_recordset(p_items) AS x(batch_id bigint)
    GROUP BY batch_id HAVING COUNT(*) > 1 OR batch_id IS NULL
  ) THEN
    RAISE EXCEPTION 'Each batch may only appear once per bill';
  END IF;

  PERFORM 1 FROM shops WHERE id = v_shop FOR UPDATE;  -- safe sequential bill numbers
  INSERT INTO sales (shop_id, bill_no, sold_by, patient_name, prescriber)
  SELECT v_shop, COALESCE(MAX(bill_no), 0) + 1, v_user, NULLIF(trim(p_patient), ''), NULLIF(trim(p_prescriber), '')
  FROM sales WHERE shop_id = v_shop
  RETURNING id INTO v_sale;

  FOR i IN SELECT * FROM jsonb_to_recordset(p_items)
           AS x(batch_id bigint, quantity int, unit_price numeric)
  LOOP
    IF i.quantity IS NULL OR i.quantity <= 0 THEN
      RAISE EXCEPTION 'Invalid quantity for batch %', i.batch_id;
    END IF;
    IF i.unit_price IS NULL OR i.unit_price < 0 THEN
      RAISE EXCEPTION 'Invalid unit price for batch %', i.batch_id;
    END IF;

    UPDATE stock_batches SET quantity = quantity - i.quantity
    WHERE id = i.batch_id AND shop_id = v_shop
      AND quantity >= i.quantity AND expiry_date > CURRENT_DATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Batch % is unavailable, short or expired', i.batch_id;
    END IF;
    INSERT INTO sale_items (sale_id, batch_id, quantity, unit_price)
    VALUES (v_sale, i.batch_id, i.quantity, i.unit_price);
  END LOOP;
  RETURN v_sale;
END $$;

-- Safe deletion helpers: allow removing unbilled batches / items while preserving billed history
CREATE FUNCTION delete_stock_batch(p_batch_id bigint) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_shop bigint := current_shop();
  v_user bigint := current_app_user();
BEGIN
  IF v_shop IS NULL OR NOT EXISTS (
    SELECT 1 FROM users WHERE id = v_user AND shop_id = v_shop
  ) THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  IF EXISTS (SELECT 1 FROM sale_items WHERE batch_id = p_batch_id) THEN
    RAISE EXCEPTION 'Batch % is referenced by past invoices and cannot be deleted', p_batch_id;
  END IF;
  DELETE FROM stock_batches WHERE id = p_batch_id AND shop_id = v_shop;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Batch % not found', p_batch_id;
  END IF;
END $$;

CREATE FUNCTION delete_stock_item(p_item_id bigint) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_shop bigint := current_shop();
  v_user bigint := current_app_user();
BEGIN
  IF v_shop IS NULL OR NOT EXISTS (
    SELECT 1 FROM users WHERE id = v_user AND shop_id = v_shop
  ) THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM stock_items WHERE id = p_item_id AND shop_id = v_shop) THEN
    RAISE EXCEPTION 'Stock item % not found', p_item_id;
  END IF;
  IF EXISTS (
    SELECT 1 FROM sale_items si
    JOIN stock_batches b ON b.id = si.batch_id
    WHERE b.stock_item_id = p_item_id AND b.shop_id = v_shop
  ) THEN
    RAISE EXCEPTION 'Stock item % has billed batches and cannot be deleted; zero its batches instead', p_item_id;
  END IF;
  DELETE FROM stock_batches WHERE stock_item_id = p_item_id AND shop_id = v_shop;
  DELETE FROM stock_items WHERE id = p_item_id AND shop_id = v_shop;
END $$;

-- Roles & tenant isolation (RLS).
-- The shop dashboard connects as shop_app (not table owner) and runs:
--   SET LOCAL app.shop_id = '<id>';
--   SET LOCAL app.user_id = '<id>';
CREATE ROLE shop_app NOLOGIN;
CREATE ROLE shop_public NOLOGIN;

ALTER TABLE shops ENABLE ROW LEVEL SECURITY;
CREATE POLICY own ON shops USING (id = current_shop());
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
CREATE POLICY own ON users USING (shop_id = current_shop());
ALTER TABLE licences ENABLE ROW LEVEL SECURITY;
CREATE POLICY own ON licences USING (shop_id = current_shop());
ALTER TABLE pharmacists ENABLE ROW LEVEL SECURITY;
CREATE POLICY own ON pharmacists USING (shop_id = current_shop());
ALTER TABLE stock_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY own ON stock_items USING (shop_id = current_shop());
ALTER TABLE stock_batches ENABLE ROW LEVEL SECURITY;
CREATE POLICY own ON stock_batches USING (shop_id = current_shop());
ALTER TABLE sales ENABLE ROW LEVEL SECURITY;
CREATE POLICY own ON sales USING (shop_id = current_shop());
ALTER TABLE sale_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY own ON sale_items USING (sale_id IN (SELECT id FROM sales));
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY own ON notifications USING (user_id = current_app_user());
ALTER TABLE qr_codes ENABLE ROW LEVEL SECURITY;
CREATE POLICY own ON qr_codes USING (shop_id = current_shop());

-- Shop dashboard grants (tight column-level permissions)
GRANT SELECT ON shops, licences, pharmacists, qr_codes, sales, sale_items TO shop_app;
GRANT UPDATE (phone, email, opening_hours) ON shops TO shop_app;
GRANT SELECT, UPDATE (read_at) ON notifications TO shop_app;

-- stock_items: quantity is batch-synced, so shop_app cannot write quantity directly
GRANT SELECT, DELETE ON stock_items TO shop_app;
GRANT INSERT (shop_id, medicine_name, composition, company, pack, mrp,
  purchase_price, sale_price) ON stock_items TO shop_app;
GRANT UPDATE (composition, mrp, purchase_price, sale_price)
  ON stock_items TO shop_app;

-- stock_batches: no DELETE grant so billed batches stay intact
GRANT SELECT, INSERT, UPDATE ON stock_batches TO shop_app;

-- Function execution grants
REVOKE EXECUTE ON FUNCTION confirm_weekly_stock() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION confirm_weekly_stock() TO shop_app;
REVOKE EXECUTE ON FUNCTION create_sale(jsonb, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION create_sale(jsonb, text, text) TO shop_app;
REVOKE EXECUTE ON FUNCTION delete_stock_batch(bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION delete_stock_batch(bigint) TO shop_app;
REVOKE EXECUTE ON FUNCTION delete_stock_item(bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION delete_stock_item(bigint) TO shop_app;

-- Public read-only role
GRANT SELECT ON public_shops, public_licences, public_pharmacists, public_stock
  TO shop_public;
GRANT EXECUTE ON FUNCTION search_shops(text) TO shop_public;

COMMIT;
