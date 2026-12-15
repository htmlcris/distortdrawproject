-- ============================================================================
-- DISTORTDRAW STUDIO - Migración complementaria de lanzamiento
-- Se ejecuta después de 20261116000001_initial_schema.sql
-- ============================================================================

-- Catálogo e inmutabilidad visual
ALTER TABLE public.artworks
  ADD COLUMN IF NOT EXISTS slug TEXT,
  ADD COLUMN IF NOT EXISTS subtitle TEXT,
  ADD COLUMN IF NOT EXISTS phrase TEXT,
  ADD COLUMN IF NOT EXISTS drawing_art_url TEXT,
  ADD COLUMN IF NOT EXISTS front_back_mockup_url TEXT,
  ADD COLUMN IF NOT EXISTS is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 0;

UPDATE public.artworks
SET slug = lower(regexp_replace(code, '[^a-zA-Z0-9]+', '-', 'g'))
WHERE slug IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS artworks_slug_uidx ON public.artworks(slug);
ALTER TABLE public.artworks
  ALTER COLUMN slug SET NOT NULL;

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS garment_silhouette TEXT,
  ADD COLUMN IF NOT EXISTS is_made_to_order BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE public.products
  DROP CONSTRAINT IF EXISTS products_garment_silhouette_check;
ALTER TABLE public.products
  ADD CONSTRAINT products_garment_silhouette_check
  CHECK (
    garment_silhouette IS NULL
    OR garment_silhouette IN (
      'camiseta-clasica',
      'camiseta-oversize',
      'hoodie-clasico',
      'hoodie-oversize'
    )
  );

ALTER TABLE public.product_variants
  ADD COLUMN IF NOT EXISTS garment_silhouette TEXT,
  ADD COLUMN IF NOT EXISTS is_made_to_order BOOLEAN NOT NULL DEFAULT TRUE;

UPDATE public.product_variants pv
SET color = CASE lower(color)
      WHEN 'black' THEN 'negro'
      WHEN 'white' THEN 'blanco'
      WHEN 'negro' THEN 'negro'
      WHEN 'blanco' THEN 'blanco'
      WHEN 'beige' THEN 'beige'
      ELSE lower(color)
    END,
    size_or_dimension = upper(size_or_dimension),
    garment_silhouette = COALESCE(pv.garment_silhouette, p.garment_silhouette)
FROM public.products p
WHERE p.id = pv.product_id;

ALTER TABLE public.product_variants
  DROP CONSTRAINT IF EXISTS product_variants_color_check;
ALTER TABLE public.product_variants
  ADD CONSTRAINT product_variants_color_check
  CHECK (color IN ('negro', 'blanco', 'beige'));

ALTER TABLE public.product_variants
  DROP CONSTRAINT IF EXISTS product_variants_size_check;
ALTER TABLE public.product_variants
  ADD CONSTRAINT product_variants_size_check
  CHECK (size_or_dimension IN ('XS', 'S', 'M', 'L', 'XL'));

ALTER TABLE public.product_variants
  DROP CONSTRAINT IF EXISTS product_variants_garment_color_check;
ALTER TABLE public.product_variants
  ADD CONSTRAINT product_variants_garment_color_check
  CHECK (
    (garment_silhouette = 'camiseta-clasica' AND color IN ('negro', 'blanco'))
    OR (garment_silhouette = 'camiseta-oversize' AND color IN ('negro', 'blanco', 'beige'))
    OR (garment_silhouette = 'hoodie-clasico' AND color IN ('negro', 'blanco'))
    OR (garment_silhouette = 'hoodie-oversize' AND color IN ('negro', 'beige'))
  );

ALTER TABLE public.product_variants
  DROP CONSTRAINT IF EXISTS product_variants_garment_size_check;
ALTER TABLE public.product_variants
  ADD CONSTRAINT product_variants_garment_size_check
  CHECK (
    (garment_silhouette = 'camiseta-clasica' AND size_or_dimension IN ('XS', 'S', 'M', 'L', 'XL'))
    OR (garment_silhouette IN ('camiseta-oversize', 'hoodie-clasico', 'hoodie-oversize')
        AND size_or_dimension IN ('S', 'M', 'L', 'XL'))
  );

ALTER TABLE public.product_variants
  ALTER COLUMN garment_silhouette SET NOT NULL;

CREATE INDEX IF NOT EXISTS product_variants_lookup_idx
  ON public.product_variants(product_id, garment_silhouette, size_or_dimension, color)
  WHERE is_available;

-- Clientes registrados e invitados
CREATE TABLE IF NOT EXISTS public.customers (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  auth_user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  full_name TEXT,
  email TEXT,
  phone TEXT,
  id_card TEXT,
  is_guest BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.customers
  DROP CONSTRAINT IF EXISTS customers_identity_check;
ALTER TABLE public.customers
  ADD CONSTRAINT customers_identity_check
  CHECK (
    (is_guest AND auth_user_id IS NULL)
    OR (NOT is_guest AND auth_user_id IS NOT NULL)
  );

CREATE TABLE IF NOT EXISTS public.customer_addresses (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  label TEXT,
  recipient_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  province TEXT NOT NULL,
  canton TEXT NOT NULL,
  street_address TEXT NOT NULL,
  address_line2 TEXT,
  postal_code TEXT,
  shipping_reference TEXT,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS customer_addresses_one_default_uidx
  ON public.customer_addresses(customer_id)
  WHERE is_default;

-- Cotizaciones Sendifico, envíos y eventos
CREATE TABLE IF NOT EXISTS public.shipping_quotes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  provider TEXT NOT NULL DEFAULT 'SENDIFICO',
  request_payload JSONB,
  response_payload JSONB,
  quoted_amount NUMERIC(10,2) CHECK (quoted_amount >= 0),
  currency TEXT NOT NULL DEFAULT 'USD',
  status TEXT NOT NULL DEFAULT 'QUOTED',
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT shipping_quotes_provider_check CHECK (provider = 'SENDIFICO'),
  CONSTRAINT shipping_quotes_status_check
    CHECK (status IN ('QUOTED', 'ACCEPTED', 'EXPIRED', 'REJECTED'))
);

CREATE TABLE IF NOT EXISTS public.shipments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  order_id UUID NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE CASCADE,
  courier_name TEXT,
  tracking_number TEXT,
  provider_shipment_id TEXT,
  shipping_cost_actual NUMERIC(10,2) CHECK (shipping_cost_actual >= 0),
  shipped_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'PENDING',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT shipments_status_check
    CHECK (status IN ('PENDING', 'PICKED_UP', 'IN_TRANSIT', 'DELIVERED', 'RETURNED', 'FAILED'))
);

CREATE TABLE IF NOT EXISTS public.order_tracking_events (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  description TEXT,
  location TEXT,
  source TEXT NOT NULL DEFAULT 'SYSTEM',
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Identidad de clientes y cotización en pedidos
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS auth_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS shipping_address_id UUID REFERENCES public.customer_addresses(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS shipping_quote_id UUID REFERENCES public.shipping_quotes(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'USD',
  ADD COLUMN IF NOT EXISTS payment_method TEXT NOT NULL DEFAULT 'BANK_TRANSFER_PICHINCHA',
  ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'GUEST';

ALTER TABLE public.orders
  DROP CONSTRAINT IF EXISTS orders_currency_check;
ALTER TABLE public.orders
  ADD CONSTRAINT orders_currency_check CHECK (currency = 'USD');

ALTER TABLE public.orders
  DROP CONSTRAINT IF EXISTS orders_payment_method_check;
ALTER TABLE public.orders
  ADD CONSTRAINT orders_payment_method_check
  CHECK (payment_method = 'BANK_TRANSFER_PICHINCHA');

ALTER TABLE public.orders
  DROP CONSTRAINT IF EXISTS orders_source_check;
ALTER TABLE public.orders
  ADD CONSTRAINT orders_source_check CHECK (source IN ('GUEST', 'REGISTERED'));

ALTER TABLE public.orders
  DROP CONSTRAINT IF EXISTS orders_tracking_hash_format_check;
ALTER TABLE public.orders
  ADD CONSTRAINT orders_tracking_hash_format_check
  CHECK (tracking_token_hash ~ '^[a-f0-9]{64}$');

ALTER TABLE public.payment_transactions
  ADD COLUMN IF NOT EXISTS customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS voucher_storage_object_path TEXT,
  ADD COLUMN IF NOT EXISTS review_note TEXT;

ALTER TABLE public.payment_transactions
  DROP CONSTRAINT IF EXISTS payment_transactions_bank_check;
ALTER TABLE public.payment_transactions
  ADD CONSTRAINT payment_transactions_bank_check
  CHECK (bank_destination = 'Banco Pichincha');

-- Índices
CREATE INDEX IF NOT EXISTS customers_auth_user_idx ON public.customers(auth_user_id);
CREATE INDEX IF NOT EXISTS customer_addresses_customer_idx ON public.customer_addresses(customer_id);
CREATE INDEX IF NOT EXISTS orders_customer_idx ON public.orders(customer_id);
CREATE INDEX IF NOT EXISTS orders_auth_user_idx ON public.orders(auth_user_id);
CREATE INDEX IF NOT EXISTS orders_status_idx ON public.orders(status);
CREATE INDEX IF NOT EXISTS order_items_order_idx ON public.order_items(order_id);
CREATE INDEX IF NOT EXISTS payment_transactions_order_idx ON public.payment_transactions(order_id);
CREATE INDEX IF NOT EXISTS payment_transactions_status_idx ON public.payment_transactions(status);
CREATE INDEX IF NOT EXISTS shipping_quotes_order_idx ON public.shipping_quotes(order_id);
CREATE INDEX IF NOT EXISTS shipping_quotes_customer_idx ON public.shipping_quotes(customer_id);
CREATE INDEX IF NOT EXISTS shipments_order_idx ON public.shipments(order_id);
CREATE INDEX IF NOT EXISTS tracking_events_order_idx ON public.order_tracking_events(order_id, occurred_at);

-- Función administrativa segura
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.role = 'ADMIN'
      AND p.is_active
  );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

-- Impide que usuarios cambien roles o creen administradores adicionales.
CREATE OR REPLACE FUNCTION public.protect_profile_role()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF NOT public.is_admin() THEN
      RAISE EXCEPTION 'Solo un administrador puede eliminar perfiles';
    END IF;
    RETURN OLD;
  END IF;

  IF NEW.role = 'ADMIN' AND NOT public.is_admin() THEN
    IF EXISTS (
      SELECT 1 FROM public.profiles
      WHERE role = 'ADMIN' AND is_active
    ) THEN
      RAISE EXCEPTION 'Solo un administrador puede asignar el rol ADMIN';
    END IF;
  END IF;

  IF TG_OP = 'UPDATE'
     AND NEW.id = auth.uid()
     AND (NEW.role IS DISTINCT FROM OLD.role OR NEW.is_active IS DISTINCT FROM OLD.is_active)
     AND NOT public.is_admin()
  THEN
    RAISE EXCEPTION 'No puedes modificar tu rol o estado administrativo';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_profile_role_trigger ON public.profiles;
CREATE TRIGGER protect_profile_role_trigger
BEFORE INSERT OR UPDATE OR DELETE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.protect_profile_role();

-- Impide alteraciones directas de pedidos, pagos y snapshots por el navegador.
CREATE OR REPLACE FUNCTION public.protect_order_writes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  jwt_role TEXT := coalesce(auth.jwt() ->> 'role', '');
BEGIN
  IF TG_OP = 'INSERT' AND jwt_role = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND jwt_role = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    RAISE EXCEPTION 'Los pedidos deben crearse mediante una Server Action o RPC confiable';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NOT public.is_admin() THEN
      RAISE EXCEPTION 'Los pedidos no pueden modificarse directamente';
    END IF;

    IF NEW.customer_id IS DISTINCT FROM OLD.customer_id
       OR NEW.auth_user_id IS DISTINCT FROM OLD.auth_user_id
       OR NEW.shipping_address_id IS DISTINCT FROM OLD.shipping_address_id
       OR NEW.subtotal_items IS DISTINCT FROM OLD.subtotal_items
       OR NEW.shipping_fee_charged IS DISTINCT FROM OLD.shipping_fee_charged
       OR NEW.discount_amount IS DISTINCT FROM OLD.discount_amount
       OR NEW.total_amount IS DISTINCT FROM OLD.total_amount
       OR NEW.currency IS DISTINCT FROM OLD.currency
       OR NEW.payment_method IS DISTINCT FROM OLD.payment_method
    THEN
      RAISE EXCEPTION 'Los datos históricos e inmutables del pedido no pueden modificarse';
    END IF;
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Los pedidos no pueden eliminarse directamente';
END;
$$;

DROP TRIGGER IF EXISTS protect_order_writes_trigger ON public.orders;
CREATE TRIGGER protect_order_writes_trigger
BEFORE INSERT OR UPDATE OR DELETE ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.protect_order_writes();

CREATE OR REPLACE FUNCTION public.protect_order_item_snapshots()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  jwt_role TEXT := coalesce(auth.jwt() ->> 'role', '');
BEGIN
  IF TG_OP = 'INSERT' AND jwt_role = 'service_role' THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'Los snapshots de artículos son inmutables';
END;
$$;

DROP TRIGGER IF EXISTS protect_order_item_snapshots_trigger ON public.order_items;
CREATE TRIGGER protect_order_item_snapshots_trigger
BEFORE INSERT OR UPDATE OR DELETE ON public.order_items
FOR EACH ROW EXECUTE FUNCTION public.protect_order_item_snapshots();

CREATE OR REPLACE FUNCTION public.protect_payment_writes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  jwt_role TEXT := coalesce(auth.jwt() ->> 'role', '');
BEGIN
  IF TG_OP = 'INSERT' AND jwt_role = 'service_role' THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND (jwt_role = 'service_role' OR public.is_admin()) THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'Los pagos solo pueden enviarse o revisarse mediante el backend/administrador';
END;
$$;

DROP TRIGGER IF EXISTS protect_payment_writes_trigger ON public.payment_transactions;
CREATE TRIGGER protect_payment_writes_trigger
BEFORE INSERT OR UPDATE OR DELETE ON public.payment_transactions
FOR EACH ROW EXECUTE FUNCTION public.protect_payment_writes();

CREATE OR REPLACE FUNCTION public.protect_financial_snapshot_writes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  jwt_role TEXT := coalesce(auth.jwt() ->> 'role', '');
BEGIN
  IF TG_OP = 'INSERT' AND jwt_role = 'service_role' THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'Los snapshots financieros son inmutables';
END;
$$;

DROP TRIGGER IF EXISTS protect_financial_snapshot_writes_trigger
ON public.order_financial_snapshots;
CREATE TRIGGER protect_financial_snapshot_writes_trigger
BEFORE INSERT OR UPDATE OR DELETE ON public.order_financial_snapshots
FOR EACH ROW EXECUTE FUNCTION public.protect_financial_snapshot_writes();

REVOKE ALL ON FUNCTION public.protect_profile_role() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.protect_order_writes() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.protect_order_item_snapshots() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.protect_payment_writes() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.protect_financial_snapshot_writes() FROM PUBLIC;

-- RLS en todas las tablas nuevas
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.artworks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipping_zones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.production_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.production_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.production_exceptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.damaged_stock_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_financial_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipping_quotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_tracking_events ENABLE ROW LEVEL SECURITY;

-- Lecturas públicas únicamente de información comercial no sensible
DROP POLICY IF EXISTS "Catalog categories public read" ON public.categories;
CREATE POLICY "Catalog categories public read"
ON public.categories FOR SELECT TO anon, authenticated
USING (is_active);

DROP POLICY IF EXISTS "Catalog artworks public read" ON public.artworks;
CREATE POLICY "Catalog artworks public read"
ON public.artworks FOR SELECT TO anon, authenticated
USING (is_active);

DROP POLICY IF EXISTS "Catalog products public read" ON public.products;
CREATE POLICY "Catalog products public read"
ON public.products FOR SELECT TO anon, authenticated
USING (is_active);

DROP POLICY IF EXISTS "Catalog variants public read" ON public.product_variants;
CREATE POLICY "Catalog variants public read"
ON public.product_variants FOR SELECT TO anon, authenticated
USING (is_available);

DROP POLICY IF EXISTS "Catalog images public read" ON public.product_images;
CREATE POLICY "Catalog images public read"
ON public.product_images FOR SELECT TO anon, authenticated
USING (TRUE);

DROP POLICY IF EXISTS "Shipping zones public read" ON public.shipping_zones;
CREATE POLICY "Shipping zones public read"
ON public.shipping_zones FOR SELECT TO anon, authenticated
USING (is_active);

-- Escritura administrativa
DROP POLICY IF EXISTS "Profiles self read" ON public.profiles;
CREATE POLICY "Profiles self read"
ON public.profiles FOR SELECT TO authenticated
USING (id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Profiles admin insert" ON public.profiles;
CREATE POLICY "Profiles admin insert"
ON public.profiles FOR INSERT TO authenticated
WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Profiles admin update" ON public.profiles;
CREATE POLICY "Profiles admin update"
ON public.profiles FOR UPDATE TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Profiles admin delete" ON public.profiles;
CREATE POLICY "Profiles admin delete"
ON public.profiles FOR DELETE TO authenticated
USING (public.is_admin());

DROP POLICY IF EXISTS "Admin catalog categories" ON public.categories;
CREATE POLICY "Admin catalog categories"
ON public.categories FOR ALL TO authenticated
USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admin catalog artworks" ON public.artworks;
CREATE POLICY "Admin catalog artworks"
ON public.artworks FOR ALL TO authenticated
USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admin catalog products" ON public.products;
CREATE POLICY "Admin catalog products"
ON public.products FOR ALL TO authenticated
USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admin catalog variants" ON public.product_variants;
CREATE POLICY "Admin catalog variants"
ON public.product_variants FOR ALL TO authenticated
USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admin catalog images" ON public.product_images;
CREATE POLICY "Admin catalog images"
ON public.product_images FOR ALL TO authenticated
USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Clientes registrados
DROP POLICY IF EXISTS "Customers own profile" ON public.customers;
CREATE POLICY "Customers own profile"
ON public.customers FOR SELECT TO authenticated
USING (auth_user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Customers own insert" ON public.customers;
CREATE POLICY "Customers own insert"
ON public.customers FOR INSERT TO authenticated
WITH CHECK (
  auth_user_id = auth.uid()
  AND is_guest = FALSE
);

DROP POLICY IF EXISTS "Customers own update" ON public.customers;
CREATE POLICY "Customers own update"
ON public.customers FOR UPDATE TO authenticated
USING (auth_user_id = auth.uid())
WITH CHECK (auth_user_id = auth.uid() AND is_guest = FALSE);

DROP POLICY IF EXISTS "Admin customers" ON public.customers;
CREATE POLICY "Admin customers"
ON public.customers FOR ALL TO authenticated
USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Addresses own read" ON public.customer_addresses;
CREATE POLICY "Addresses own read"
ON public.customer_addresses FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.customers c
    WHERE c.id = customer_id AND c.auth_user_id = auth.uid()
  )
  OR public.is_admin()
);

DROP POLICY IF EXISTS "Addresses own insert" ON public.customer_addresses;
CREATE POLICY "Addresses own insert"
ON public.customer_addresses FOR INSERT TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.customers c
    WHERE c.id = customer_id AND c.auth_user_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "Addresses own update" ON public.customer_addresses;
CREATE POLICY "Addresses own update"
ON public.customer_addresses FOR UPDATE TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.customers c
    WHERE c.id = customer_id AND c.auth_user_id = auth.uid()
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.customers c
    WHERE c.id = customer_id AND c.auth_user_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "Addresses own delete" ON public.customer_addresses;
CREATE POLICY "Addresses own delete"
ON public.customer_addresses FOR DELETE TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.customers c
    WHERE c.id = customer_id AND c.auth_user_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "Admin addresses" ON public.customer_addresses;
CREATE POLICY "Admin addresses"
ON public.customer_addresses FOR ALL TO authenticated
USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Pedidos: clientes autenticados solo leen los propios; nunca insertan desde RLS.
DROP POLICY IF EXISTS "Orders own read" ON public.orders;
CREATE POLICY "Orders own read"
ON public.orders FOR SELECT TO authenticated
USING (auth_user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Admin orders" ON public.orders;
CREATE POLICY "Admin orders"
ON public.orders FOR ALL TO authenticated
USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Order items own read" ON public.order_items;
CREATE POLICY "Order items own read"
ON public.order_items FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.orders o
    WHERE o.id = order_id AND o.auth_user_id = auth.uid()
  )
  OR public.is_admin()
);

DROP POLICY IF EXISTS "Admin order items" ON public.order_items;
CREATE POLICY "Admin order items"
ON public.order_items FOR ALL TO authenticated
USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Solo administradores acceden a datos de pago, envío, producción y finanzas
DROP POLICY IF EXISTS "Admin payment transactions" ON public.payment_transactions;
CREATE POLICY "Admin payment transactions"
ON public.payment_transactions FOR ALL TO authenticated
USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admin shipping quotes" ON public.shipping_quotes;
CREATE POLICY "Admin shipping quotes"
ON public.shipping_quotes FOR ALL TO authenticated
USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admin shipments" ON public.shipments;
CREATE POLICY "Admin shipments"
ON public.shipments FOR ALL TO authenticated
USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admin tracking events" ON public.order_tracking_events;
CREATE POLICY "Admin tracking events"
ON public.order_tracking_events FOR ALL TO authenticated
USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admin production batches" ON public.production_batches;
CREATE POLICY "Admin production batches"
ON public.production_batches FOR ALL TO authenticated
USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admin production items" ON public.production_items;
CREATE POLICY "Admin production items"
ON public.production_items FOR ALL TO authenticated
USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admin production exceptions" ON public.production_exceptions;
CREATE POLICY "Admin production exceptions"
ON public.production_exceptions FOR ALL TO authenticated
USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admin damaged stock" ON public.damaged_stock_logs;
CREATE POLICY "Admin damaged stock"
ON public.damaged_stock_logs FOR ALL TO authenticated
USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admin expenses" ON public.expenses;
CREATE POLICY "Admin expenses"
ON public.expenses FOR ALL TO authenticated
USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admin financial snapshots" ON public.order_financial_snapshots;
CREATE POLICY "Admin financial snapshots"
ON public.order_financial_snapshots FOR ALL TO authenticated
USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admin audit logs" ON public.audit_logs;
CREATE POLICY "Admin audit logs"
ON public.audit_logs FOR ALL TO authenticated
USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admin notifications" ON public.notifications;
CREATE POLICY "Admin notifications"
ON public.notifications FOR ALL TO authenticated
USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admin shipping zones" ON public.shipping_zones;
CREATE POLICY "Admin shipping zones"
ON public.shipping_zones FOR ALL TO authenticated
USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Revocaciones explícitas para visitantes
REVOKE INSERT, UPDATE, DELETE ON TABLE public.orders FROM anon;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.order_items FROM anon;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.payment_transactions FROM anon;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.shipping_quotes FROM anon;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.shipments FROM anon;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.order_tracking_events FROM anon;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.customers FROM anon;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.customer_addresses FROM anon;
REVOKE ALL ON TABLE public.expenses FROM anon;
REVOKE ALL ON TABLE public.order_financial_snapshots FROM anon;
REVOKE ALL ON TABLE public.audit_logs FROM anon;
REVOKE ALL ON TABLE public.notifications FROM anon;
REVOKE ALL ON TABLE public.production_batches FROM anon;
REVOKE ALL ON TABLE public.production_items FROM anon;
REVOKE ALL ON TABLE public.production_exceptions FROM anon;
REVOKE ALL ON TABLE public.damaged_stock_logs FROM anon;

-- Storage privado para comprobantes
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'payment-vouchers',
  'payment-vouchers',
  FALSE,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']::TEXT[]
)
ON CONFLICT (id) DO UPDATE
SET public = FALSE,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Payment vouchers admin select" ON storage.objects;
CREATE POLICY "Payment vouchers admin select"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'payment-vouchers'
  AND public.is_admin()
);

DROP POLICY IF EXISTS "Payment vouchers admin update" ON storage.objects;
CREATE POLICY "Payment vouchers admin update"
ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id = 'payment-vouchers'
  AND public.is_admin()
)
WITH CHECK (
  bucket_id = 'payment-vouchers'
  AND public.is_admin()
);

DROP POLICY IF EXISTS "Payment vouchers admin delete" ON storage.objects;
CREATE POLICY "Payment vouchers admin delete"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'payment-vouchers'
  AND public.is_admin()
);

-- Semilla del catálogo: 2 categorías, 19 obras y 4 prendas por obra.
INSERT INTO public.categories (name, slug, description, display_order, is_active)
VALUES
  ('Camisetas', 'camisetas', 'Camisetas de algodón bajo pedido', 1, TRUE),
  ('Hoodies', 'hoodies', 'Hoodies bajo pedido', 2, TRUE)
ON CONFLICT (slug) DO UPDATE
SET name = EXCLUDED.name,
    description = EXCLUDED.description,
    display_order = EXCLUDED.display_order,
    is_active = TRUE;

INSERT INTO public.artworks (
  code, slug, title, subtitle, description, phrase,
  drawing_art_url, front_back_mockup_url, is_featured, sort_order, is_active
)
VALUES
  ('DD-ART-001', 'ojo-del-tiempo', 'Ojo del Tiempo', 'Reloj analógico distorsionado', 'Ilustración icónica del ojo enrojecido con un reloj analógico interno marcando horas caóticas.', 'EN LA DIRTORSION TAMBIEN HAY HERMOSURA', '/images/drawings/image41.png', '/images/cata_ia/ojo-tee-negro.png', TRUE, 1, TRUE),
  ('DD-ART-002', 'el-cuervo', 'El Cuervo Sangrante', 'Pájaro espectral sobre alambre de púas', 'Silueta de cuervo posado sobre alambre de espinas con goteo carmesí.', 'EN LA DIRTORSION TAMBIEN HAY HERMOSURA', '/images/catalog/image8.png', '/images/cata_ia/cuervo-hoodie-negro.png', TRUE, 2, TRUE),
  ('DD-ART-003', 'bufon-diabolico', 'Bufón Diabólico', 'Sonrisa coronada', 'Máscara expresionista de bufón con corona quebrada y trazos viscerales.', 'EN LA DIRTORSION TAMBIEN HAY HERMOSURA', NULL, '/images/cata_ia/bufon-tee-negro.png', TRUE, 3, TRUE),
  ('DD-ART-004', 'arbol-de-la-muerte', 'Árbol de la Muerte', 'Ramas góticas y tumba R.I.P.', 'Árbol colosal de ramaje espinoso rojo y blanco.', 'EN LA DIRTORSION TAMBIEN HAY HERMOSURA', NULL, '/images/cata_ia/arbol-tee-negro.png', FALSE, 4, TRUE),
  ('DD-ART-005', 'ciudad-nocturna', 'Ciudad Nocturna', 'Lluvia carmesí bajo la luna', 'Perspectiva arquitectónica urbana bajo luna menguante y lluvia.', 'EN LA DIRTORSION TAMBIEN HAY HERMOSURA', NULL, '/images/cata_ia/ciudad-hoodie-negro.png', TRUE, 5, TRUE),
  ('DD-ART-006', 'alas-caidas', 'Alas Caídas', 'Alas de gárgola con crucifijo', 'Alas demoníacas emplumadas de piedra y cruces rojas.', 'EN LA DIRTORSION TAMBIEN HAY HERMOSURA', NULL, '/images/cata_ia/alas-hoodie-negro.png', FALSE, 6, TRUE),
  ('DD-ART-007', 'corazones-rotos', 'Corazones Rotos', 'Siluetas de soledad colectiva', 'Corazón despedazado y remendado con hilo quirúrgico.', 'EN LA DIRTORSION TAMBIEN HAY HERMOSURA', NULL, '/images/cata_ia/corazones-hoodie-negro.png', FALSE, 7, TRUE),
  ('DD-ART-008', 'unicornio-distorsionado', 'Dark Unicorn', 'Unicornio maldito y manzana roja', 'Cabeza de unicornio tétrico con cuerno sangrante.', 'EN LA DIRTORSION TAMBIEN HAY HERMOSURA', NULL, '/images/cata_ia/unicornio-hoodie-negro.png', FALSE, 8, TRUE),
  ('DD-ART-009', 'gato-distorsionado', 'Gato Cicatriz', 'Mirada asimétrica y cascabel', 'Felino expresionista con ojos dispares y cola sangrante.', 'EN LA DIRTORSION TAMBIEN HAY HERMOSURA', NULL, '/images/cata_ia/gato-tee-negro.png', TRUE, 9, TRUE),
  ('DD-ART-010', 'anzuelo-calavera', 'Anzuelo y Calavera', 'Trampa mortal crucificada', 'Anzuelo metálico coronado con una cruz que ensarta un cráneo.', 'EN LA DIRTORSION TAMBIEN HAY HERMOSURA', NULL, '/images/cata_ia/anzuelo-tee-negro.png', FALSE, 10, TRUE),
  ('DD-ART-011', 'ojos-en-el-muro', 'Ojos en el Muro', 'Miradas tras la pared beige', 'Pared de ladrillos arena con ojos rojos observando.', 'EN LA DIRTORSION TAMBIEN HAY HERMOSURA', NULL, '/images/cata_ia/ojos-muro-tee-beige.png', TRUE, 11, TRUE),
  ('DD-ART-012', 'el-tormento', 'El Tormento', 'El cepo medieval', 'Figura suspendida por cadenas en un cepo de madera.', 'EN LA DIRTORSION TAMBIEN HAY HERMOSURA', NULL, '/images/cata_ia/tormento-tee-beige.png', FALSE, 12, TRUE),
  ('DD-ART-013', 'manzana-apunalada', 'Manzana Apuñalada', 'Cinco dagas en el fruto prohibido', 'Manzana atravesada por dagas sangrantes.', 'EN LA DIRTORSION TAMBIEN HAY HERMOSURA', NULL, '/images/cata_ia/manzana-tee-beige.png', FALSE, 13, TRUE),
  ('DD-ART-014', 'guitarra-distorsionada', 'Guitarra Distorsionada', 'Metal riff cyberpunk', 'Guitarra eléctrica de formas afiladas y pentagrama rojo.', 'EN LA DIRTORSION TAMBIEN HAY HERMOSURA', NULL, '/images/cata_ia/guitarra-hoodie-negro.png', FALSE, 14, TRUE),
  ('DD-ART-015', 'la-habitacion', 'La Habitación Distorsionada', 'El gabinete de enigmas', 'Composición surrealista de estanterías y criaturas espectrales.', 'EN LA DIRTORSION TAMBIEN HAY HERMOSURA', NULL, '/images/cata_ia/habitacion-hoodie-negro.png', FALSE, 15, TRUE),
  ('DD-ART-016', 'mandibula-sangrante', 'Mandíbula de la Anomalía', 'Fauces circulares de pesadilla', 'Boca circular voraz armada con colmillos triangulares.', 'EN LA DIRTORSION TAMBIEN HAY HERMOSURA', NULL, '/images/cata_ia/mandibula-hoodie-beige.png', FALSE, 16, TRUE),
  ('DD-ART-017', 'el-prisionero', 'El Prisionero', 'Doblando los barrotes', 'Entidad roja forzando las rejas de su celda.', 'EN LA DIRTORSION TAMBIEN HAY HERMOSURA', NULL, '/images/cata_ia/prisionero-hoodie-blanco.png', FALSE, 17, TRUE),
  ('DD-ART-018', 'espacio-roto', 'Todo lo Roto Brilla', 'Astronautas y cohete cósmico', 'Nave espacial con luna crateriforme y astronautas.', 'TODO LO ROTO A SU MANERA BRILLA', NULL, '/images/cata_ia/espacio-tee-negro.png', FALSE, 18, TRUE),
  ('DD-ART-019', 'la-fabrica', 'La Fábrica de Arte', 'Sueña, Crea, Distorsiona', 'Fábrica urbana con chimeneas, nubes y aves en vuelo.', 'SUEÑA, CREA, DISTORSIONA', NULL, '/images/cata_ia/fabrica-tee-negro.png', FALSE, 19, TRUE)
ON CONFLICT (code) DO UPDATE
SET slug = EXCLUDED.slug,
    title = EXCLUDED.title,
    subtitle = EXCLUDED.subtitle,
    description = EXCLUDED.description,
    phrase = EXCLUDED.phrase,
    drawing_art_url = EXCLUDED.drawing_art_url,
    front_back_mockup_url = EXCLUDED.front_back_mockup_url,
    is_featured = EXCLUDED.is_featured,
    sort_order = EXCLUDED.sort_order,
    is_active = TRUE;

-- 76 combinaciones de obra/prenda, no representan inventario.
INSERT INTO public.products (
  category_id, artwork_id, product_type, name, slug, description,
  garment_silhouette, default_production_days, is_made_to_order, is_active
)
SELECT
  c.id,
  a.id,
  'TEXTILE',
  a.title || ' - ' || g.name,
  a.slug || '-' || g.silhouette,
  a.description,
  g.silhouette,
  7,
  TRUE,
  TRUE
FROM public.artworks a
CROSS JOIN (
  VALUES
    ('camiseta-clasica', 'Camiseta Clásica', 'camisetas'),
    ('camiseta-oversize', 'Camiseta Oversize', 'camisetas'),
    ('hoodie-clasico', 'Hoodie Clásico', 'hoodies'),
    ('hoodie-oversize', 'Hoodie Oversize', 'hoodies')
) AS g(silhouette, name, category_slug)
JOIN public.categories c ON c.slug = g.category_slug
WHERE a.code IN (
  'DD-ART-001','DD-ART-002','DD-ART-003','DD-ART-004','DD-ART-005',
  'DD-ART-006','DD-ART-007','DD-ART-008','DD-ART-009','DD-ART-010',
  'DD-ART-011','DD-ART-012','DD-ART-013','DD-ART-014','DD-ART-015',
  'DD-ART-016','DD-ART-017','DD-ART-018','DD-ART-019'
)
ON CONFLICT (slug) DO UPDATE
SET category_id = EXCLUDED.category_id,
    artwork_id = EXCLUDED.artwork_id,
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    garment_silhouette = EXCLUDED.garment_silhouette,
    default_production_days = 7,
    is_made_to_order = TRUE,
    is_active = TRUE;

-- Variantes realizadas bajo pedido, sin inventario terminado.
INSERT INTO public.product_variants (
  product_id, garment_silhouette, size_or_dimension, color, sku,
  current_price, current_cost_garment, current_cost_print,
  is_available, is_made_to_order
)
SELECT
  p.id,
  p.garment_silhouette,
  s.size,
  c.color,
  upper(p.slug || '-' || s.size || '-' || c.color),
  CASE p.garment_silhouette
    WHEN 'camiseta-clasica' THEN 25.00
    WHEN 'camiseta-oversize' THEN 35.00
    WHEN 'hoodie-clasico' THEN 44.99
    WHEN 'hoodie-oversize' THEN 49.99
  END,
  0,
  0,
  TRUE,
  TRUE
FROM public.products p
JOIN public.artworks a ON a.id = p.artwork_id
 AND a.code IN (
  'DD-ART-001','DD-ART-002','DD-ART-003','DD-ART-004','DD-ART-005',
  'DD-ART-006','DD-ART-007','DD-ART-008','DD-ART-009','DD-ART-010',
  'DD-ART-011','DD-ART-012','DD-ART-013','DD-ART-014','DD-ART-015',
  'DD-ART-016','DD-ART-017','DD-ART-018','DD-ART-019'
 )
CROSS JOIN LATERAL unnest(
  CASE
    WHEN p.garment_silhouette = 'camiseta-clasica'
      THEN ARRAY['XS','S','M','L','XL']::TEXT[]
    ELSE ARRAY['S','M','L','XL']::TEXT[]
  END
) AS s(size)
CROSS JOIN LATERAL unnest(
  CASE p.garment_silhouette
    WHEN 'camiseta-clasica' THEN ARRAY['negro','blanco']::TEXT[]
    WHEN 'camiseta-oversize' THEN ARRAY['negro','blanco','beige']::TEXT[]
    WHEN 'hoodie-clasico' THEN ARRAY['negro','blanco']::TEXT[]
    WHEN 'hoodie-oversize' THEN ARRAY['negro','beige']::TEXT[]
  END
) AS c(color)
ON CONFLICT (sku) DO UPDATE
SET current_price = EXCLUDED.current_price,
    garment_silhouette = EXCLUDED.garment_silhouette,
    is_available = TRUE,
    is_made_to_order = TRUE;

-- Imágenes principales de las 19 obras
CREATE UNIQUE INDEX IF NOT EXISTS product_images_product_url_uidx
  ON public.product_images(product_id, image_url);

INSERT INTO public.product_images (
  product_id, image_url, alt_text, is_primary, sort_order
)
SELECT p.id, a.front_back_mockup_url, a.title, TRUE, 1
FROM public.products p
JOIN public.artworks a ON a.id = p.artwork_id
 AND a.code IN (
  'DD-ART-001','DD-ART-002','DD-ART-003','DD-ART-004','DD-ART-005',
  'DD-ART-006','DD-ART-007','DD-ART-008','DD-ART-009','DD-ART-010',
  'DD-ART-011','DD-ART-012','DD-ART-013','DD-ART-014','DD-ART-015',
  'DD-ART-016','DD-ART-017','DD-ART-018','DD-ART-019'
 )
WHERE a.front_back_mockup_url IS NOT NULL
ON CONFLICT (product_id, image_url) DO UPDATE
SET alt_text = EXCLUDED.alt_text,
    is_primary = TRUE,
    sort_order = 1;
