-- ============================================================================
-- DISTORTDRAW STUDIO — FASE 2 (M6 PROPUESTA): Modelo desglosado de costos
-- Basado en el análisis verificado de:
--   ALEXIS_Plantilla_Multiproducto_Costos_CORREGIDA.xlsx (hoja `Detalle costos`)
--
-- Representa con precisión de 4 decimales (NUMERIC(10,4)) los 6 componentes
-- de producción por prenda:
--   1. cost_garment            (Prenda base)
--   2. cost_print              (Estampado)
--   3. cost_maquila            (Maquila)
--   4. cost_packaging_labels   (Etiqueta / empaque)
--   5. cost_design_labor       (Diseño)
--   6. cost_supplier_shipping  (Envío de proveedor: 5.50/6 = 0.9167, 5.50/3 = 1.8333, 5.50)
--
-- REGLAS:
-- - `cost_supplier_shipping` es flete de abastecimiento/producción; NUNCA se mezcla
--   con el flete courier cobrado al cliente (`orders.shipping_fee_charged`).
-- - NO modifica los precios comerciales vigentes ($25, $35, $44.99, $49.99).
-- - NO altera los costos actuales de `product_variants` ni pedidos históricos.
-- - NO EJECUTAR SIN RESPALDO PREVIO Y AUTORIZACIÓN DEL PROPIETARIO.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.garment_cost_structures (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  garment_silhouette TEXT NOT NULL UNIQUE
    CHECK (
      garment_silhouette IN (
        'camiseta-clasica',
        'camiseta-oversize',
        'hoodie-clasico',
        'hoodie-oversize'
      )
    ),
  reference_batch_units INTEGER NOT NULL DEFAULT 1 CHECK (reference_batch_units > 0),
  cost_garment NUMERIC(10, 4) NOT NULL DEFAULT 0 CHECK (cost_garment >= 0),
  cost_print NUMERIC(10, 4) NOT NULL DEFAULT 0 CHECK (cost_print >= 0),
  cost_maquila NUMERIC(10, 4) NOT NULL DEFAULT 0 CHECK (cost_maquila >= 0),
  cost_packaging_labels NUMERIC(10, 4) NOT NULL DEFAULT 0 CHECK (cost_packaging_labels >= 0),
  cost_design_labor NUMERIC(10, 4) NOT NULL DEFAULT 0 CHECK (cost_design_labor >= 0),
  cost_supplier_shipping NUMERIC(10, 4) NOT NULL DEFAULT 0 CHECK (cost_supplier_shipping >= 0),
  total_production_cost NUMERIC(10, 4) GENERATED ALWAYS AS (
    cost_garment
    + cost_print
    + cost_maquila
    + cost_packaging_labels
    + cost_design_labor
    + cost_supplier_shipping
  ) STORED,
  total_production_cost_rounded NUMERIC(10, 2) GENERATED ALWAYS AS (
    ROUND(
      cost_garment
      + cost_print
      + cost_maquila
      + cost_packaging_labels
      + cost_design_labor
      + cost_supplier_shipping,
      2
    )
  ) STORED,
  effective_from DATE NOT NULL DEFAULT CURRENT_DATE,
  notes TEXT,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.garment_cost_structures ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.garment_cost_structures
  FROM PUBLIC, anon, authenticated, service_role;

GRANT SELECT, INSERT, UPDATE ON TABLE public.garment_cost_structures TO authenticated;
-- service_role NO recibe acceso a garment_cost_structures (datos financieros exclusivos del propietario)

DROP POLICY IF EXISTS "Owner manage garment cost structures" ON public.garment_cost_structures;
CREATE POLICY "Owner manage garment cost structures"
ON public.garment_cost_structures FOR ALL TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

-- Carga idempotente de los 6 componentes verificados en `Detalle costos` del Excel corregido
INSERT INTO public.garment_cost_structures (
  garment_silhouette,
  reference_batch_units,
  cost_garment,
  cost_print,
  cost_maquila,
  cost_packaging_labels,
  cost_design_labor,
  cost_supplier_shipping,
  notes
)
VALUES
  (
    'camiseta-clasica',
    6,
    4.7500,
    6.7500,
    2.2500,
    0.1000,
    2.0000,
    0.9167,
    'Excel Detalle costos (RAI-001): envío proveedor 5.50/6 = 0.9167. Total exacto 16.7667 ($16.77).'
  ),
  (
    'camiseta-oversize',
    1,
    8.0000,
    8.5000,
    2.2500,
    0.1000,
    2.0000,
    5.5000,
    'Excel Detalle costos (RAI-002): envío proveedor 5.50/1 = 5.5000. Total exacto 26.3500 ($26.35).'
  ),
  (
    'hoodie-clasico',
    3,
    12.0000,
    8.5000,
    2.2500,
    0.1000,
    2.0000,
    1.8333,
    'Excel Detalle costos (RAI-003): envío proveedor 5.50/3 = 1.8333. Total exacto 26.6833 ($26.68).'
  ),
  (
    'hoodie-oversize',
    1,
    14.5000,
    8.5000,
    2.2500,
    0.1000,
    2.0000,
    5.5000,
    'Excel Detalle costos (RAI-004): envío proveedor 5.50/1 = 5.5000. Total exacto 32.8500 ($32.85). Precio comercial vigente permanece $49.99.'
  )
ON CONFLICT (garment_silhouette) DO NOTHING;
