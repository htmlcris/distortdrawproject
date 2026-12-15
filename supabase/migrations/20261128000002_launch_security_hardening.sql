-- ============================================================================
-- DISTORTDRAW STUDIO - V7: hardening de pedidos, pagos y propietario
-- Aplicar una sola vez después de las migraciones 20261116000001 y
-- 20261128000001 en una base limpia.
-- ============================================================================

-- 1. Propietario singleton. La tabla no es accesible desde la API pública.
CREATE TABLE public.platform_settings (
  singleton_id SMALLINT PRIMARY KEY DEFAULT 1,
  owner_user_id UUID REFERENCES auth.users(id) ON DELETE RESTRICT,
  owner_bootstrapped_at TIMESTAMPTZ,
  CONSTRAINT platform_settings_singleton_check CHECK (singleton_id = 1),
  CONSTRAINT platform_settings_bootstrap_pair_check
    CHECK ((owner_user_id IS NULL) = (owner_bootstrapped_at IS NULL))
);

INSERT INTO public.platform_settings (singleton_id)
VALUES (1);

ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.platform_settings FROM PUBLIC, anon, authenticated, service_role;

-- Registro append-only del bootstrap y las recuperaciones manuales del owner.
CREATE TABLE public.owner_admin_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  action TEXT NOT NULL CHECK (action IN ('BOOTSTRAP', 'RECOVERY')),
  previous_owner_user_id UUID REFERENCES auth.users(id) ON DELETE RESTRICT,
  new_owner_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  reason TEXT NOT NULL CHECK (length(btrim(reason)) BETWEEN 1 AND 1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.owner_admin_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.owner_admin_events FROM PUBLIC, anon, authenticated, service_role;

-- 2. is_admin() identifica únicamente al propietario activo.
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.platform_settings s
    JOIN public.profiles p ON p.id = s.owner_user_id
    WHERE s.singleton_id = 1
      AND s.owner_user_id = auth.uid()
      AND p.role = 'ADMIN'::public.user_role
      AND p.is_active
  );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

-- 3. Bootstrap de un solo uso, ejecutable solo por el propietario SQL.
-- No se concede EXECUTE a anon, authenticated ni service_role: no hay endpoint
-- de aplicación. El owner de PostgreSQL conserva la capacidad de ejecutarla.
CREATE OR REPLACE FUNCTION public.bootstrap_owner_admin(
  p_auth_user_id UUID,
  p_full_name TEXT,
  p_reason TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_owner_user_id UUID;
  v_bootstrapped_at TIMESTAMPTZ;
BEGIN
  IF p_auth_user_id IS NULL
     OR p_full_name IS NULL
     OR length(btrim(p_full_name)) = 0
     OR p_reason IS NULL
     OR length(btrim(p_reason)) = 0
  THEN
    RAISE EXCEPTION 'Se requiere usuario Auth, nombre y motivo';
  END IF;

  SELECT s.owner_user_id, s.owner_bootstrapped_at
  INTO v_owner_user_id, v_bootstrapped_at
  FROM public.platform_settings s
  WHERE s.singleton_id = 1
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Falta la fila singleton de platform_settings';
  END IF;

  IF v_owner_user_id IS NOT NULL
     OR v_bootstrapped_at IS NOT NULL
     OR EXISTS (
       SELECT 1
       FROM public.profiles p
       WHERE p.role = 'ADMIN'::public.user_role
     )
  THEN
    RAISE EXCEPTION 'El bootstrap del propietario ya fue consumido';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM auth.users u WHERE u.id = p_auth_user_id
  ) THEN
    RAISE EXCEPTION 'El usuario no existe en Supabase Auth';
  END IF;

  UPDATE public.platform_settings
  SET owner_user_id = p_auth_user_id,
      owner_bootstrapped_at = clock_timestamp()
  WHERE singleton_id = 1;

  INSERT INTO public.profiles (id, full_name, role, is_active)
  VALUES (
    p_auth_user_id,
    btrim(p_full_name),
    'ADMIN'::public.user_role,
    TRUE
  )
  ON CONFLICT (id) DO UPDATE
  SET full_name = EXCLUDED.full_name,
      role = 'ADMIN'::public.user_role,
      is_active = TRUE,
      updated_at = clock_timestamp();

  INSERT INTO public.owner_admin_events (
    action, previous_owner_user_id, new_owner_user_id, reason
  )
  VALUES ('BOOTSTRAP', NULL, p_auth_user_id, btrim(p_reason));

  RETURN p_auth_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.bootstrap_owner_admin(UUID, TEXT, TEXT)
  FROM PUBLIC, anon, authenticated, service_role;

-- 4. Protección de perfiles y del rol ADMIN.
-- SECURITY INVOKER es intencional: esta función no eleva privilegios ni usa
-- current_user como prueba de identidad. El singleton solo es accesible al
-- owner SQL y a funciones SECURITY DEFINER que lo consulten.
CREATE OR REPLACE FUNCTION public.protect_profile_role()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_owner_user_id UUID;
  v_owner_bootstrapped_at TIMESTAMPTZ;
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.role = 'ADMIN'::public.user_role THEN
      RAISE EXCEPTION 'El perfil del propietario no se elimina desde la aplicación';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.role = 'ADMIN'::public.user_role
       AND (
         NEW.role IS DISTINCT FROM OLD.role
         OR NEW.is_active IS DISTINCT FROM OLD.is_active
       )
    THEN
      RAISE EXCEPTION 'El rol y estado del propietario requieren recuperación SQL controlada';
    END IF;

    IF NEW.role IS NOT DISTINCT FROM OLD.role THEN
      RETURN NEW;
    END IF;
  END IF;

  IF NEW.role = 'ADMIN'::public.user_role THEN
    SELECT s.owner_user_id, s.owner_bootstrapped_at
    INTO v_owner_user_id, v_owner_bootstrapped_at
    FROM public.platform_settings s
    WHERE s.singleton_id = 1;

    IF v_owner_user_id IS DISTINCT FROM NEW.id
       OR v_owner_bootstrapped_at IS NULL
    THEN
      RAISE EXCEPTION 'Solo el usuario singleton puede ser ADMIN';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_profile_role_trigger ON public.profiles;
CREATE TRIGGER protect_profile_role_trigger
BEFORE INSERT OR UPDATE OR DELETE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.protect_profile_role();

REVOKE ALL ON FUNCTION public.protect_profile_role() FROM PUBLIC, anon, authenticated;

CREATE UNIQUE INDEX profiles_single_active_admin_uidx
  ON public.profiles ((role))
  WHERE role = 'ADMIN'::public.user_role AND is_active;

DROP POLICY IF EXISTS "Profiles admin insert" ON public.profiles;
DROP POLICY IF EXISTS "Profiles admin update" ON public.profiles;
DROP POLICY IF EXISTS "Profiles admin delete" ON public.profiles;

DROP POLICY IF EXISTS "Profiles self read" ON public.profiles;
CREATE POLICY "Profiles owner and self read"
ON public.profiles FOR SELECT TO authenticated
USING (id = auth.uid() OR public.is_admin());

REVOKE ALL ON TABLE public.profiles
  FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.profiles TO authenticated;

-- 5. Funciones de trigger usan SECURITY INVOKER para inspeccionar el rol
-- PostgreSQL efectivo en el contexto de la petición. No inspeccionan JWT,
-- session_user ni GUCs. Supabase documenta que una secret key se mapea al rol
-- PostgreSQL service_role con BYPASSRLS; el valor de current_user dentro del
-- trigger debe comprobarse en el proyecto real antes de depender de ello.
CREATE OR REPLACE FUNCTION public.protect_order_writes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_is_backend BOOLEAN := current_user = 'service_role';
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Los pedidos históricos no se eliminan';
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NOT v_is_backend THEN
      RAISE EXCEPTION 'Los pedidos solo se crean desde el backend confiable';
    END IF;

    IF NEW.status IS DISTINCT FROM 'PENDING_PAYMENT'::public.order_status THEN
      RAISE EXCEPTION 'Un pedido nuevo debe iniciar pendiente de pago';
    END IF;

    NEW.created_at := clock_timestamp();
    NEW.updated_at := NEW.created_at;
    RETURN NEW;
  END IF;

  IF NOT v_is_backend THEN
    IF NOT public.is_admin() THEN
      RAISE EXCEPTION 'No autorizado para actualizar el pedido';
    END IF;
  END IF;

  IF ROW(
       NEW.id,
       NEW.order_number,
       NEW.tracking_token_hash,
       NEW.customer_name,
       NEW.customer_email,
       NEW.customer_phone,
       NEW.customer_id_card,
       NEW.shipping_address,
       NEW.shipping_reference,
       NEW.shipping_zone_id,
       NEW.subtotal_items,
       NEW.shipping_fee_charged,
       NEW.discount_amount,
       NEW.total_amount,
       NEW.currency,
       NEW.payment_method,
       NEW.source,
       NEW.customer_id,
       NEW.auth_user_id,
       NEW.shipping_address_id,
       NEW.shipping_quote_id,
       NEW.created_at,
       NEW.is_anonymized
     ) IS DISTINCT FROM ROW(
       OLD.id,
       OLD.order_number,
       OLD.tracking_token_hash,
       OLD.customer_name,
       OLD.customer_email,
       OLD.customer_phone,
       OLD.customer_id_card,
       OLD.shipping_address,
       OLD.shipping_reference,
       OLD.shipping_zone_id,
       OLD.subtotal_items,
       OLD.shipping_fee_charged,
       OLD.discount_amount,
       OLD.total_amount,
       OLD.currency,
       OLD.payment_method,
       OLD.source,
       OLD.customer_id,
       OLD.auth_user_id,
       OLD.shipping_address_id,
       OLD.shipping_quote_id,
       OLD.created_at,
       OLD.is_anonymized
     )
  THEN
    RAISE EXCEPTION 'Identidad, dirección, token, importes e historial son inmutables';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status
     AND NOT (
       (OLD.status = 'PENDING_PAYMENT' AND NEW.status IN ('PAYMENT_VERIFIED', 'CANCELLED'))
       OR (OLD.status = 'PAYMENT_VERIFIED' AND NEW.status IN ('IN_PRODUCTION', 'CANCELLED'))
       OR (OLD.status = 'IN_PRODUCTION' AND NEW.status = 'QUALITY_CHECK')
       OR (OLD.status = 'QUALITY_CHECK' AND NEW.status IN ('PACKAGED', 'IN_PRODUCTION'))
       OR (OLD.status = 'PACKAGED' AND NEW.status = 'SHIPPED')
       OR (OLD.status = 'SHIPPED' AND NEW.status IN ('DELIVERED', 'RETURNED'))
     )
  THEN
    RAISE EXCEPTION 'Transición de estado de pedido no autorizada';
  END IF;

  IF NEW.status = 'PAYMENT_VERIFIED'::public.order_status
     AND OLD.status IS DISTINCT FROM NEW.status
     AND NOT EXISTS (
       SELECT 1
       FROM public.payment_transactions pt
       WHERE pt.order_id = NEW.id
         AND pt.status = 'VERIFIED'::public.payment_status
     )
  THEN
    RAISE EXCEPTION 'El pedido requiere un pago verificado manualmente';
  END IF;

  NEW.updated_at := clock_timestamp();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_order_writes_trigger ON public.orders;
CREATE TRIGGER protect_order_writes_trigger
BEFORE INSERT OR UPDATE OR DELETE ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.protect_order_writes();

CREATE OR REPLACE FUNCTION public.protect_order_item_snapshots()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' AND current_user = 'service_role' THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'Los artículos históricos solo se insertan desde el backend y nunca se alteran';
END;
$$;

DROP TRIGGER IF EXISTS protect_order_item_snapshots_trigger ON public.order_items;
CREATE TRIGGER protect_order_item_snapshots_trigger
BEFORE INSERT OR UPDATE OR DELETE ON public.order_items
FOR EACH ROW EXECUTE FUNCTION public.protect_order_item_snapshots();

CREATE OR REPLACE FUNCTION public.protect_financial_snapshot_writes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' AND current_user = 'service_role' THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'Los snapshots financieros solo se insertan desde el backend y nunca se alteran';
END;
$$;

DROP TRIGGER IF EXISTS protect_financial_snapshot_writes_trigger
  ON public.order_financial_snapshots;
CREATE TRIGGER protect_financial_snapshot_writes_trigger
BEFORE INSERT OR UPDATE OR DELETE ON public.order_financial_snapshots
FOR EACH ROW EXECUTE FUNCTION public.protect_financial_snapshot_writes();

REVOKE ALL ON FUNCTION public.protect_order_writes() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.protect_order_item_snapshots() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.protect_financial_snapshot_writes() FROM PUBLIC, anon, authenticated;

-- 6. Ajustes append-only. No se sobrescriben order_items ni snapshots.
CREATE TABLE public.order_item_adjustments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_item_id UUID NOT NULL REFERENCES public.order_items(id) ON DELETE RESTRICT,
  adjustment_type TEXT NOT NULL
    CHECK (adjustment_type IN ('PRICE_CORRECTION', 'COST_CORRECTION', 'REFUND', 'OTHER')),
  amount_delta NUMERIC(10,2) NOT NULL CHECK (amount_delta <> 0),
  reason TEXT NOT NULL CHECK (length(btrim(reason)) BETWEEN 1 AND 1000),
  created_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.order_financial_adjustments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  financial_snapshot_id UUID NOT NULL
    REFERENCES public.order_financial_snapshots(id) ON DELETE RESTRICT,
  adjustment_type TEXT NOT NULL
    CHECK (adjustment_type IN ('SHIPPING_COST', 'SUPPLIER_FREIGHT', 'PACKAGING', 'LABOR', 'OTHER')),
  amount_delta NUMERIC(10,2) NOT NULL CHECK (amount_delta <> 0),
  reason TEXT NOT NULL CHECK (length(btrim(reason)) BETWEEN 1 AND 1000),
  created_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.order_item_adjustments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_financial_adjustments ENABLE ROW LEVEL SECURITY;

CREATE INDEX order_item_adjustments_item_idx
  ON public.order_item_adjustments(order_item_id, created_at);
CREATE INDEX order_financial_adjustments_snapshot_idx
  ON public.order_financial_adjustments(financial_snapshot_id, created_at);

CREATE OR REPLACE FUNCTION public.protect_adjustment_history()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF public.is_admin() AND NEW.created_by = auth.uid() THEN
      RETURN NEW;
    END IF;
  END IF;
  RAISE EXCEPTION 'Los ajustes son append-only y requieren al propietario autenticado';
END;
$$;

CREATE TRIGGER protect_order_item_adjustments_trigger
BEFORE INSERT OR UPDATE OR DELETE ON public.order_item_adjustments
FOR EACH ROW EXECUTE FUNCTION public.protect_adjustment_history();

CREATE TRIGGER protect_order_financial_adjustments_trigger
BEFORE INSERT OR UPDATE OR DELETE ON public.order_financial_adjustments
FOR EACH ROW EXECUTE FUNCTION public.protect_adjustment_history();

REVOKE ALL ON FUNCTION public.protect_adjustment_history()
  FROM PUBLIC, anon, authenticated;

CREATE POLICY "Owner read order item adjustments"
ON public.order_item_adjustments FOR SELECT TO authenticated
USING (public.is_admin());
CREATE POLICY "Owner insert order item adjustments"
ON public.order_item_adjustments FOR INSERT TO authenticated
WITH CHECK (public.is_admin() AND created_by = auth.uid());
CREATE POLICY "Owner read financial adjustments"
ON public.order_financial_adjustments FOR SELECT TO authenticated
USING (public.is_admin());
CREATE POLICY "Owner insert financial adjustments"
ON public.order_financial_adjustments FOR INSERT TO authenticated
WITH CHECK (public.is_admin() AND created_by = auth.uid());

-- 7. Pagos: la subida se recupera con un objeto-key reservado antes de Storage.
-- voucher_file_path se conserva NOT NULL por la migración inicial y representa
-- el object key previsto. voucher_storage_object_path queda NULL hasta confirmar
-- la subida. Las dos referencias coinciden al completar la operación.
ALTER TABLE public.payment_transactions
  ADD COLUMN voucher_upload_state TEXT NOT NULL DEFAULT 'PENDING_UPLOAD',
  ADD COLUMN voucher_upload_attempts INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN voucher_upload_error TEXT;

ALTER TABLE public.payment_transactions
  ADD CONSTRAINT payment_voucher_upload_state_check
    CHECK (voucher_upload_state IN ('PENDING_UPLOAD', 'UPLOADED', 'FAILED')),
  ADD CONSTRAINT payment_voucher_upload_attempts_check
    CHECK (voucher_upload_attempts >= 0),
  ADD CONSTRAINT payment_voucher_uploaded_path_check
    CHECK (
      (voucher_upload_state = 'UPLOADED'
       AND voucher_storage_object_path IS NOT NULL
       AND voucher_storage_object_path = voucher_file_path)
      OR
      (voucher_upload_state <> 'UPLOADED'
       AND voucher_storage_object_path IS NULL)
    ),
  ADD CONSTRAINT payment_voucher_file_path_nonempty_check
    CHECK (length(btrim(voucher_file_path)) > 0);

CREATE OR REPLACE FUNCTION public.protect_payment_writes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_is_backend BOOLEAN := current_user = 'service_role';
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Las transacciones de pago no se eliminan';
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NOT v_is_backend THEN
      RAISE EXCEPTION 'Los pagos solo se registran desde el backend';
    END IF;
    IF NEW.status <> 'SUBMITTED'::public.payment_status
       OR NEW.voucher_upload_state <> 'PENDING_UPLOAD'
       OR NEW.voucher_storage_object_path IS NOT NULL
       OR length(btrim(NEW.voucher_file_path)) = 0
    THEN
      RAISE EXCEPTION 'El pago inicia como SUBMITTED con una ruta de comprobante reservada';
    END IF;
    RETURN NEW;
  END IF;

  IF v_is_backend THEN
    IF ROW(
         NEW.id, NEW.order_id, NEW.customer_id, NEW.bank_destination,
         NEW.transaction_reference, NEW.voucher_file_path, NEW.amount_declared,
         NEW.status, NEW.rejection_reason, NEW.verified_by, NEW.verified_at,
         NEW.created_at
       ) IS DISTINCT FROM ROW(
         OLD.id, OLD.order_id, OLD.customer_id, OLD.bank_destination,
         OLD.transaction_reference, OLD.voucher_file_path, OLD.amount_declared,
         OLD.status, OLD.rejection_reason, OLD.verified_by, OLD.verified_at,
         OLD.created_at
       )
    THEN
      RAISE EXCEPTION 'El backend de subida no puede alterar datos de pago ni verificarlo';
    END IF;

    IF OLD.voucher_upload_state = 'UPLOADED'
       AND (
         NEW.voucher_upload_state IS DISTINCT FROM OLD.voucher_upload_state
         OR NEW.voucher_storage_object_path IS DISTINCT FROM OLD.voucher_storage_object_path
       )
    THEN
      RAISE EXCEPTION 'La ruta de un comprobante subido es inmutable';
    END IF;

    IF NEW.voucher_upload_attempts < OLD.voucher_upload_attempts THEN
      RAISE EXCEPTION 'El contador de intentos de subida no puede disminuir';
    END IF;

    IF NEW.voucher_upload_state = 'UPLOADED'
       AND NEW.voucher_storage_object_path IS DISTINCT FROM NEW.voucher_file_path
    THEN
      RAISE EXCEPTION 'La ruta subida debe coincidir con la ruta reservada';
    END IF;

    RETURN NEW;
  END IF;

  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Solo el propietario puede revisar pagos';
  END IF;

  IF ROW(
       NEW.id, NEW.order_id, NEW.customer_id, NEW.bank_destination,
       NEW.transaction_reference, NEW.voucher_file_path, NEW.amount_declared,
       NEW.voucher_storage_object_path, NEW.voucher_upload_state,
       NEW.voucher_upload_attempts, NEW.voucher_upload_error, NEW.created_at
     ) IS DISTINCT FROM ROW(
       OLD.id, OLD.order_id, OLD.customer_id, OLD.bank_destination,
       OLD.transaction_reference, OLD.voucher_file_path, OLD.amount_declared,
       OLD.voucher_storage_object_path, OLD.voucher_upload_state,
       OLD.voucher_upload_attempts, OLD.voucher_upload_error, OLD.created_at
     )
  THEN
    RAISE EXCEPTION 'El propietario no puede alterar identidad, importe o archivo del pago';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF OLD.status <> 'SUBMITTED'::public.payment_status
       OR NEW.status NOT IN ('VERIFIED', 'REJECTED')
    THEN
      RAISE EXCEPTION 'Transición de revisión de pago no permitida';
    END IF;

    IF NEW.status = 'VERIFIED'::public.payment_status
       AND (
         NEW.voucher_upload_state <> 'UPLOADED'
         OR NEW.voucher_storage_object_path IS DISTINCT FROM NEW.voucher_file_path
         OR NEW.verified_by IS DISTINCT FROM auth.uid()
         OR NEW.verified_at IS NULL
       )
    THEN
      RAISE EXCEPTION 'Solo se verifica un comprobante subido por el propietario';
    END IF;

    IF NEW.status = 'REJECTED'::public.payment_status
       AND (
         length(btrim(coalesce(NEW.rejection_reason, ''))) = 0
         OR NEW.verified_by IS DISTINCT FROM auth.uid()
         OR NEW.verified_at IS NULL
       )
    THEN
      RAISE EXCEPTION 'El rechazo requiere motivo y auditoría del propietario';
    END IF;
  ELSIF NEW.verified_by IS DISTINCT FROM OLD.verified_by
     OR NEW.verified_at IS DISTINCT FROM OLD.verified_at
     OR NEW.rejection_reason IS DISTINCT FROM OLD.rejection_reason
  THEN
    RAISE EXCEPTION 'Los datos de revisión solo cambian junto con la transición de estado';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_payment_writes_trigger ON public.payment_transactions;
CREATE TRIGGER protect_payment_writes_trigger
BEFORE INSERT OR UPDATE OR DELETE ON public.payment_transactions
FOR EACH ROW EXECUTE FUNCTION public.protect_payment_writes();

REVOKE ALL ON FUNCTION public.protect_payment_writes() FROM PUBLIC, anon, authenticated;

-- La verificación manual se realiza por una operación acotada al propietario.
-- SECURITY DEFINER solo evita conceder UPDATE de la tabla a authenticated;
-- la autorización se comprueba con is_admin()/auth.uid(), nunca current_user.
CREATE OR REPLACE FUNCTION public.review_payment_transaction(
  p_payment_id UUID,
  p_status public.payment_status,
  p_rejection_reason TEXT DEFAULT NULL,
  p_review_note TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_verified_at TIMESTAMPTZ := clock_timestamp();
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Solo el propietario puede revisar pagos';
  END IF;

  IF p_status IS NULL
     OR p_status NOT IN (
       'VERIFIED'::public.payment_status,
       'REJECTED'::public.payment_status
     )
  THEN
    RAISE EXCEPTION 'La revisión debe ser VERIFIED o REJECTED';
  END IF;

  IF p_status = 'REJECTED'::public.payment_status
     AND length(btrim(coalesce(p_rejection_reason, ''))) = 0
  THEN
    RAISE EXCEPTION 'El rechazo requiere un motivo';
  END IF;

  UPDATE public.payment_transactions
  SET status = p_status,
      rejection_reason = CASE
        WHEN p_status = 'REJECTED'::public.payment_status
          THEN btrim(p_rejection_reason)
        ELSE NULL
      END,
      verified_by = auth.uid(),
      verified_at = v_verified_at,
      review_note = NULLIF(btrim(p_review_note), '')
  WHERE id = p_payment_id
    AND status = 'SUBMITTED'::public.payment_status;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pago inexistente o ya revisado';
  END IF;

  INSERT INTO public.audit_logs (
    admin_user_id, action, table_affected, record_id, previous_state, new_state
  )
  VALUES (
    auth.uid(),
    CASE p_status
      WHEN 'VERIFIED'::public.payment_status THEN 'PAYMENT_VERIFIED'
      ELSE 'PAYMENT_REJECTED'
    END,
    'payment_transactions',
    p_payment_id::TEXT,
    jsonb_build_object('status', 'SUBMITTED'),
    jsonb_build_object(
      'status', p_status,
      'verified_by', auth.uid(),
      'verified_at', v_verified_at
    )
  );

  RETURN p_payment_id;
END;
$$;

REVOKE ALL ON FUNCTION public.review_payment_transaction(
  UUID, public.payment_status, TEXT, TEXT
) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.review_payment_transaction(
  UUID, public.payment_status, TEXT, TEXT
) TO authenticated;

DROP POLICY IF EXISTS "Admin payment transactions" ON public.payment_transactions;
DROP POLICY IF EXISTS "Owner review payment transactions" ON public.payment_transactions;
CREATE POLICY "Owner read payment transactions"
ON public.payment_transactions FOR SELECT TO authenticated
USING (public.is_admin());

-- Reconstruir ACL de las tablas de aplicación para eliminar grants heredados,
-- incluido TRUNCATE. Las políticas RLS existentes siguen decidiendo qué filas
-- puede afectar cada usuario.
REVOKE ALL PRIVILEGES ON TABLE
  public.profiles,
  public.categories,
  public.artworks,
  public.products,
  public.product_variants,
  public.product_images,
  public.shipping_zones,
  public.orders,
  public.order_items,
  public.payment_transactions,
  public.production_batches,
  public.production_items,
  public.production_exceptions,
  public.damaged_stock_logs,
  public.expenses,
  public.order_financial_snapshots,
  public.audit_logs,
  public.notifications,
  public.customers,
  public.customer_addresses,
  public.shipping_quotes,
  public.shipments,
  public.order_tracking_events,
  public.platform_settings,
  public.owner_admin_events,
  public.order_item_adjustments,
  public.order_financial_adjustments
FROM PUBLIC, anon, authenticated, service_role;

-- Catálogo público: lectura para visitantes; mutaciones solo pasan RLS admin.
GRANT SELECT ON TABLE
  public.categories,
  public.artworks,
  public.products,
  public.product_variants,
  public.product_images,
  public.shipping_zones
TO anon, authenticated;

GRANT INSERT, UPDATE, DELETE ON TABLE
  public.categories,
  public.artworks,
  public.products,
  public.product_variants,
  public.product_images,
  public.shipping_zones
TO authenticated;

-- Permisos de aplicación conservan las operaciones descritas por las
-- políticas V6, sin conceder TRUNCATE ni permitir a clientes saltar RLS.
GRANT SELECT ON TABLE
  public.profiles,
  public.orders,
  public.order_items,
  public.payment_transactions,
  public.order_financial_snapshots,
  public.audit_logs,
  public.customers,
  public.customer_addresses,
  public.shipping_quotes,
  public.shipments,
  public.order_tracking_events,
  public.production_batches,
  public.production_items,
  public.production_exceptions,
  public.damaged_stock_logs,
  public.expenses,
  public.notifications
TO authenticated;

GRANT INSERT, UPDATE, DELETE ON TABLE
  public.customers,
  public.customer_addresses
TO authenticated;

GRANT INSERT, UPDATE, DELETE ON TABLE
  public.shipping_quotes,
  public.shipments,
  public.order_tracking_events,
  public.production_batches,
  public.production_items,
  public.production_exceptions,
  public.damaged_stock_logs,
  public.expenses,
  public.notifications
TO authenticated;

GRANT UPDATE (
  status, estimated_delivery_date, courier_name, tracking_number
) ON TABLE public.orders TO authenticated;

GRANT SELECT, INSERT ON TABLE
  public.order_item_adjustments,
  public.order_financial_adjustments
TO authenticated;

-- Privilegios mínimos para el servicio confiable. BYPASSRLS no sustituye ACL.
GRANT SELECT, INSERT ON TABLE
  public.orders,
  public.order_items,
  public.payment_transactions,
  public.order_financial_snapshots
TO service_role;

GRANT SELECT ON TABLE
  public.products,
  public.product_variants,
  public.artworks,
  public.shipping_zones,
  public.customers,
  public.customer_addresses,
  public.shipping_quotes
TO service_role;

GRANT UPDATE (
  status, estimated_delivery_date, courier_name, tracking_number
) ON TABLE public.orders TO service_role;

GRANT UPDATE (
  voucher_upload_state,
  voucher_upload_attempts,
  voucher_upload_error,
  voucher_storage_object_path
) ON TABLE public.payment_transactions TO service_role;

GRANT INSERT ON TABLE public.audit_logs TO service_role;

-- 8. Lectura de pedidos separada de actualización operativa.
DROP POLICY IF EXISTS "Admin orders" ON public.orders;
DROP POLICY IF EXISTS "Orders own read" ON public.orders;
CREATE POLICY "Orders owner read"
ON public.orders FOR SELECT TO authenticated
USING (auth_user_id = auth.uid());
CREATE POLICY "Owner admin read orders"
ON public.orders FOR SELECT TO authenticated
USING (public.is_admin());
CREATE POLICY "Owner operational order update"
ON public.orders FOR UPDATE TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

-- Artículos: solo lectura del pedido propio o del propietario; DML backend-only.
DROP POLICY IF EXISTS "Admin order items" ON public.order_items;
CREATE POLICY "Owner admin read order items"
ON public.order_items FOR SELECT TO authenticated
USING (public.is_admin());

-- Snapshots financieros: propietario solo lectura; inserción backend-only.
DROP POLICY IF EXISTS "Admin financial snapshots" ON public.order_financial_snapshots;
CREATE POLICY "Owner read financial snapshots"
ON public.order_financial_snapshots FOR SELECT TO authenticated
USING (public.is_admin());

-- La auditoría es visible solo para el propietario y append-only para API roles.
DROP POLICY IF EXISTS "Admin audit logs" ON public.audit_logs;
CREATE POLICY "Owner read audit logs"
ON public.audit_logs FOR SELECT TO authenticated
USING (public.is_admin());

-- 9. Storage permanece privado. No se crea política de INSERT:
-- la secret key Supabase mapea a service_role con BYPASSRLS según la
-- documentación oficial; esto debe verificarse en el proyecto real.
UPDATE storage.buckets
SET public = FALSE,
    file_size_limit = 5242880,
    allowed_mime_types = ARRAY[
      'image/jpeg', 'image/png', 'image/webp', 'application/pdf'
    ]::TEXT[]
WHERE id = 'payment-vouchers';

DROP POLICY IF EXISTS "Payment vouchers admin select" ON storage.objects;
DROP POLICY IF EXISTS "Payment vouchers admin update" ON storage.objects;
DROP POLICY IF EXISTS "Payment vouchers admin delete" ON storage.objects;

CREATE POLICY "Owner read payment vouchers"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'payment-vouchers'
  AND public.is_admin()
);

-- 10. Ajustes: append-only con lectura e inserción solo del propietario.
-- Las políticas de UPDATE/DELETE deliberadamente no existen.
