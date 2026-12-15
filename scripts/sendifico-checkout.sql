-- Ejecutar una sola vez en el SQL Editor del proyecto, con respaldo y permiso del propietario.
-- Incluye M3 y M4. M4 ya incluye el permiso de lectura de eventos.
BEGIN;
SET LOCAL lock_timeout = '5s';
-- ============================================================================
-- DISTORTDRAW STUDIO — FASE 2 (M3): Envíos por cotización verificada (`quote`)
-- NO EJECUTAR SIN RESPALDO PREVIO Y AUTORIZACIÓN DEL PROPIETARIO.
-- Idempotente, no destructiva, no modifica pedidos ni precios existentes.
-- Garantiza consumo atómico en PostgreSQL (BEFORE + AFTER INSERT con FOR UPDATE)
-- y bloqueo de manipulación de tarifa, vencimiento, reutilización y propietario.
-- ============================================================================

-- 1. Enriquecer shipping_quotes con metadatos verificables de destino, propietario y tarifa
ALTER TABLE public.shipping_quotes
  ADD COLUMN IF NOT EXISTS auth_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS destination_province TEXT,
  ADD COLUMN IF NOT EXISTS destination_city TEXT,
  ADD COLUMN IF NOT EXISTS destination_address TEXT,
  ADD COLUMN IF NOT EXISTS carrier_code TEXT,
  ADD COLUMN IF NOT EXISTS carrier_name TEXT,
  ADD COLUMN IF NOT EXISTS service_name TEXT,
  ADD COLUMN IF NOT EXISTS estimated_days INTEGER CHECK (estimated_days IS NULL OR estimated_days > 0),
  ADD COLUMN IF NOT EXISTS package_snapshot JSONB;

CREATE INDEX IF NOT EXISTS shipping_quotes_status_expires_idx
  ON public.shipping_quotes(status, expires_at);

CREATE INDEX IF NOT EXISTS shipping_quotes_auth_user_idx
  ON public.shipping_quotes(auth_user_id)
  WHERE auth_user_id IS NOT NULL;

-- 2. Permitir shipping_zone_id NULL únicamente cuando el pedido tenga shipping_quote_id
ALTER TABLE public.orders
  ALTER COLUMN shipping_zone_id DROP NOT NULL;

ALTER TABLE public.orders
  DROP CONSTRAINT IF EXISTS orders_shipping_source_required_check;

ALTER TABLE public.orders
  ADD CONSTRAINT orders_shipping_source_required_check
  CHECK (shipping_zone_id IS NOT NULL OR shipping_quote_id IS NOT NULL);

-- 3. Impedir reutilización de la misma cotización en más de un pedido (guarda única en BD)
CREATE UNIQUE INDEX IF NOT EXISTS orders_shipping_quote_id_uidx
  ON public.orders(shipping_quote_id)
  WHERE shipping_quote_id IS NOT NULL;

-- 4. Validar integridad y bloquear la cotización (FOR UPDATE) antes de insertar el pedido
CREATE OR REPLACE FUNCTION public.validate_order_shipping_quote()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_quote RECORD;
BEGIN
  IF NEW.shipping_quote_id IS NULL THEN
    RETURN NEW;
  END IF;

  -- Bloqueo exclusivo de fila: serializa solicitudes concurrentes con la misma cotización
  SELECT id, status, quoted_amount, expires_at, order_id, currency, auth_user_id, customer_id
  INTO v_quote
  FROM public.shipping_quotes
  WHERE id = NEW.shipping_quote_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'SHIPPING_QUOTE_NOT_FOUND: La cotización de envío indicada no existe';
  END IF;

  IF v_quote.status <> 'QUOTED' OR v_quote.order_id IS NOT NULL THEN
    RAISE EXCEPTION 'SHIPPING_QUOTE_REUSED: La cotización de envío ya fue utilizada, rechazada o no es válida';
  END IF;

  IF v_quote.expires_at IS NULL OR v_quote.expires_at <= clock_timestamp() THEN
    RAISE EXCEPTION 'SHIPPING_QUOTE_EXPIRED: La cotización de envío ha expirado';
  END IF;

  IF v_quote.quoted_amount IS NULL OR v_quote.quoted_amount < 0 THEN
    RAISE EXCEPTION 'SHIPPING_QUOTE_INVALID: La cotización de envío no contiene una tarifa válida';
  END IF;

  IF v_quote.currency IS DISTINCT FROM NEW.currency THEN
    RAISE EXCEPTION 'SHIPPING_QUOTE_INVALID: La moneda de la cotización no coincide con la del pedido';
  END IF;

  IF NEW.shipping_fee_charged IS DISTINCT FROM v_quote.quoted_amount THEN
    RAISE EXCEPTION 'SHIPPING_QUOTE_PRICE_MISMATCH: El costo de envío del pedido no coincide con la cotización verificada';
  END IF;

  IF v_quote.auth_user_id IS NOT NULL AND v_quote.auth_user_id IS DISTINCT FROM NEW.auth_user_id THEN
    RAISE EXCEPTION 'SHIPPING_QUOTE_OWNER_MISMATCH: La cotización pertenece a otra cuenta de cliente';
  END IF;

  IF v_quote.customer_id IS NOT NULL AND v_quote.customer_id IS DISTINCT FROM NEW.customer_id THEN
    RAISE EXCEPTION 'SHIPPING_QUOTE_OWNER_MISMATCH: La cotización pertenece a otro cliente';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS validate_order_shipping_quote_trigger ON public.orders;
CREATE TRIGGER validate_order_shipping_quote_trigger
BEFORE INSERT ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.validate_order_shipping_quote();

REVOKE ALL ON FUNCTION public.validate_order_shipping_quote() FROM PUBLIC, anon, authenticated;

-- 5. Consumo atómico en la MISMA transacción PostgreSQL que inserta el pedido
-- Evita cualquier ventana entre INSERT orders y UPDATE shipping_quotes ante concurrencia o caídas.
CREATE OR REPLACE FUNCTION public.consume_order_shipping_quote()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF NEW.shipping_quote_id IS NULL THEN
    RETURN NEW;
  END IF;

  UPDATE public.shipping_quotes
  SET status = 'ACCEPTED',
      order_id = NEW.id,
      updated_at = clock_timestamp()
  WHERE id = NEW.shipping_quote_id
    AND status = 'QUOTED'
    AND order_id IS NULL
    AND expires_at > clock_timestamp();

  IF NOT FOUND THEN
    RAISE EXCEPTION 'SHIPPING_QUOTE_REUSED: No se pudo consumir atómicamente la cotización de envío';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS consume_order_shipping_quote_trigger ON public.orders;
CREATE TRIGGER consume_order_shipping_quote_trigger
AFTER INSERT ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.consume_order_shipping_quote();

REVOKE ALL ON FUNCTION public.consume_order_shipping_quote() FROM PUBLIC, anon, authenticated;

-- ============================================================================
-- DISTORTDRAW STUDIO — FASE 2 (M4): Permisos mínimos de backend (service_role)
-- Complementa a 20261210000001_tracking_events_service_read.sql.
-- Principio de mínimo privilegio auditado:
--   - Sin privilegios globales ni DELETE/TRUNCATE.
--   - NO otorga escritura en customers, notifications, expenses, profiles,
--     platform_settings, shipments ni funciones de aprobación de pagos.
--   - Otorga estrictamente lo usado por /api/shipping/quote, /api/orders y /api/tracking.
-- NO EJECUTAR SIN RESPALDO PREVIO Y AUTORIZACIÓN DEL PROPIETARIO.
-- ============================================================================

-- 1. Eventos de seguimiento: lectura (/api/tracking) e inserción inicial (/api/orders)
GRANT SELECT, INSERT ON TABLE public.order_tracking_events TO service_role;

-- 2. Cotizaciones Sendifico: crear (/api/shipping/quote) y consumo atómico en trigger M3 (/api/orders)
GRANT SELECT, INSERT ON TABLE public.shipping_quotes TO service_role;
GRANT UPDATE (status, order_id, updated_at) ON TABLE public.shipping_quotes TO service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;

SELECT
  has_table_privilege('service_role', 'public.shipping_quotes', 'INSERT') AS puede_cotizar,
  has_table_privilege('service_role', 'public.order_tracking_events', 'SELECT')
  AND has_table_privilege('service_role', 'public.order_tracking_events', 'INSERT') AS eventos_habilitados,
  (SELECT count(*) FROM information_schema.columns
   WHERE table_schema='public' AND table_name='shipping_quotes'
     AND column_name IN ('auth_user_id','destination_province','destination_city','destination_address',
       'carrier_code','carrier_name','service_name','estimated_days','package_snapshot')) AS columnas_de_9;
