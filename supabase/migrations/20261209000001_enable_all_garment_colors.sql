-- ============================================================================
-- DISTORTDRAW STUDIO - Migración complementaria de colores por prenda
-- No modifica migraciones previas, no elimina datos ni duplica registros.
-- Habilita negro, blanco y beige en las cuatro siluetas de prenda,
-- conservando el precio registrado en BD para cada producto/silueta.
-- ============================================================================

ALTER TABLE public.product_variants
  DROP CONSTRAINT IF EXISTS product_variants_garment_color_check;

ALTER TABLE public.product_variants
  ADD CONSTRAINT product_variants_garment_color_check
  CHECK (
    garment_silhouette IN (
      'camiseta-clasica',
      'camiseta-oversize',
      'hoodie-clasico',
      'hoodie-oversize'
    )
    AND color IN ('negro', 'blanco', 'beige')
  );

-- Insertar únicamente las variantes de color faltantes por producto y silueta,
-- tomando el precio y costos existentes del mismo producto en BD (sin inventar
-- ni sobrescribir precios existentes, incluido hoodie-oversize).
INSERT INTO public.product_variants (
  product_id,
  garment_silhouette,
  size_or_dimension,
  color,
  sku,
  current_price,
  current_cost_garment,
  current_cost_print,
  is_available,
  is_made_to_order
)
SELECT
  p.id,
  p.garment_silhouette,
  s.size,
  c.color,
  upper(p.slug || '-' || s.size || '-' || c.color),
  COALESCE(
    (
      SELECT pv.current_price
      FROM public.product_variants pv
      WHERE pv.product_id = p.id
        AND pv.garment_silhouette = p.garment_silhouette
      ORDER BY pv.created_at ASC
      LIMIT 1
    ),
    CASE p.garment_silhouette
      WHEN 'camiseta-clasica' THEN 25.00
      WHEN 'camiseta-oversize' THEN 35.00
      WHEN 'hoodie-clasico' THEN 44.99
    END
  ),
  COALESCE(
    (
      SELECT pv.current_cost_garment
      FROM public.product_variants pv
      WHERE pv.product_id = p.id
        AND pv.garment_silhouette = p.garment_silhouette
      ORDER BY pv.created_at ASC
      LIMIT 1
    ),
    0
  ),
  COALESCE(
    (
      SELECT pv.current_cost_print
      FROM public.product_variants pv
      WHERE pv.product_id = p.id
        AND pv.garment_silhouette = p.garment_silhouette
      ORDER BY pv.created_at ASC
      LIMIT 1
    ),
    0
  ),
  TRUE,
  TRUE
FROM public.products p
CROSS JOIN LATERAL unnest(
  CASE
    WHEN p.garment_silhouette = 'camiseta-clasica'
      THEN ARRAY['XS','S','M','L','XL']::TEXT[]
    ELSE ARRAY['S','M','L','XL']::TEXT[]
  END
) AS s(size)
CROSS JOIN LATERAL unnest(
  ARRAY['negro','blanco','beige']::TEXT[]
) AS c(color)
WHERE p.garment_silhouette IN (
    'camiseta-clasica',
    'camiseta-oversize',
    'hoodie-clasico',
    'hoodie-oversize'
  )
  AND (
    p.garment_silhouette <> 'hoodie-oversize'
    OR EXISTS (
      SELECT 1
      FROM public.product_variants existing_ho
      WHERE existing_ho.product_id = p.id
        AND existing_ho.garment_silhouette = 'hoodie-oversize'
    )
  )
ON CONFLICT DO NOTHING;
