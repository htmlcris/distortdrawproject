-- ============================================================================
-- DISTORTDRAW STUDIO — FASE 2 (M5): Cuentas de clientes (`accounts`) y RLS
-- Mantiene estrictamente separado el flujo de clientes del propietario ADMIN.
-- Un cliente autenticado jamás puede modificar profiles, leer pedidos ajenos
-- ni invocar acciones administrativas.
-- NO EJECUTAR SIN RESPALDO PREVIO Y AUTORIZACIÓN DEL PROPIETARIO.
-- ============================================================================

-- 1. Coherencia de origen en pedidos registrados vs invitados
ALTER TABLE public.orders
  DROP CONSTRAINT IF EXISTS orders_registered_auth_user_check;

ALTER TABLE public.orders
  ADD CONSTRAINT orders_registered_auth_user_check
  CHECK (
    (source = 'GUEST' AND auth_user_id IS NULL)
    OR (source = 'REGISTERED' AND auth_user_id IS NOT NULL)
  );

-- 2. Permitir al cliente autenticado leer únicamente los eventos de rastreo de SUS propios pedidos
DROP POLICY IF EXISTS "Customer own tracking events read" ON public.order_tracking_events;
CREATE POLICY "Customer own tracking events read"
ON public.order_tracking_events FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.orders o
    WHERE o.id = order_id
      AND o.auth_user_id = auth.uid()
  )
  OR public.is_admin()
);

-- 3. Permitir al cliente autenticado leer únicamente los envíos de SUS propios pedidos
DROP POLICY IF EXISTS "Customer own shipments read" ON public.shipments;
CREATE POLICY "Customer own shipments read"
ON public.shipments FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.orders o
    WHERE o.id = order_id
      AND o.auth_user_id = auth.uid()
  )
  OR public.is_admin()
);

-- 4. Permitir al cliente autenticado leer únicamente SUS propias cotizaciones de envío
DROP POLICY IF EXISTS "Customer own shipping quotes read" ON public.shipping_quotes;
CREATE POLICY "Customer own shipping quotes read"
ON public.shipping_quotes FOR SELECT TO authenticated
USING (
  auth_user_id = auth.uid()
  OR EXISTS (
    SELECT 1
    FROM public.customers c
    WHERE c.id = customer_id
      AND c.auth_user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1
    FROM public.orders o
    WHERE o.id = order_id
      AND o.auth_user_id = auth.uid()
  )
  OR public.is_admin()
);

-- 5. Consolidar una sola política canónica de lectura propia en order_items (evita duplicado con V6)
DROP POLICY IF EXISTS "Order items own read" ON public.order_items;
DROP POLICY IF EXISTS "Customer own order items read" ON public.order_items;
CREATE POLICY "Customer own order items read"
ON public.order_items FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.orders o
    WHERE o.id = order_id
      AND o.auth_user_id = auth.uid()
  )
  OR public.is_admin()
);

-- Nota de seguridad:
-- - `public.profiles` conserva la revocación total de INSERT/UPDATE/DELETE de V7.
-- - `public.payment_transactions` conserva lectura exclusiva del propietario (`is_admin()`):
--   un cliente nunca consulta rutas privadas `voucher_file_path` ni `voucher_storage_object_path`.
-- - `public.is_admin()` valida exclusivamente `platform_settings.owner_user_id = auth.uid()`
--   (nunca `user_metadata` ni claims manipulables).
