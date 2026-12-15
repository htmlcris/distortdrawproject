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
