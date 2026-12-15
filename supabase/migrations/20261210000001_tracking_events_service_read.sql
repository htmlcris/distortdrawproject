-- ============================================================================
-- DISTORTDRAW STUDIO - Migración complementaria de lectura de eventos de rastreo
-- Permite al backend confiable (service_role) leer order_tracking_events
-- exclusivamente para /api/tracking tras validar order_number + tracking_token_hash.
-- No altera RLS para anon ni authenticated. No elimina ni modifica datos.
-- ============================================================================

GRANT SELECT ON TABLE public.order_tracking_events TO service_role;
