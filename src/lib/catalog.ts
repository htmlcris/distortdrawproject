import 'server-only';
import { connection } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { normalizeSupabaseUrl } from './supabase/config';
import {
  DESIGNS,
  GARMENTS,
  buildReferenceGarmentOptions,
  type DesignProduct,
  type GarmentType,
  type GarmentVariantOption,
  type MainCategory,
  type ProductColor,
} from './mock-data';

export interface CatalogResult {
  designs: DesignProduct[];
  source: 'supabase' | 'unavailable';
  notice?: string;
}

const SIZE_ORDER = ['XS', 'S', 'M', 'L', 'XL'];
const COLOR_ORDER: ProductColor[] = ['negro', 'blanco', 'beige'];
const GARMENT_ORDER: GarmentType[] = [
  'camiseta-clasica',
  'camiseta-oversize',
  'hoodie-clasico',
  'hoodie-oversize',
];

interface ArtworkRow {
  id: string;
  code: string;
  slug: string;
  title: string;
  subtitle: string | null;
  description: string | null;
  phrase: string | null;
  drawing_art_url: string | null;
  front_back_mockup_url: string | null;
  is_featured: boolean;
  sort_order: number;
  is_active: boolean;
}

interface ProductRow {
  id: string;
  artwork_id: string;
  garment_silhouette: GarmentType | null;
  is_active: boolean;
}

interface VariantRow {
  id: string;
  product_id: string;
  garment_silhouette: GarmentType;
  size_or_dimension: string;
  color: ProductColor;
  current_price: number;
  is_available: boolean;
}

interface ImageRow {
  product_id: string;
  image_url: string;
  alt_text: string;
  is_primary: boolean;
  sort_order: number;
}

function sortSizes(sizes: Iterable<string>): string[] {
  return Array.from(new Set(sizes)).sort((a, b) => {
    const ia = SIZE_ORDER.indexOf(a);
    const ib = SIZE_ORDER.indexOf(b);
    if (ia === -1 && ib === -1) return a.localeCompare(b);
    if (ia === -1) return 1;
    if (ib === -1) return -1;
    return ia - ib;
  });
}

function sortColors(colors: Iterable<ProductColor>): ProductColor[] {
  return Array.from(new Set(colors)).sort(
    (a, b) => COLOR_ORDER.indexOf(a) - COLOR_ORDER.indexOf(b)
  );
}

/**
 * Carga el catálogo real desde Supabase (artworks, products, product_variants, product_images),
 * preservando la relación exacta Diseño -> Prenda -> Colores disponibles -> Tallas por color -> Precio real en BD.
 */
export async function fetchLiveCatalog(): Promise<CatalogResult> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    return {
      designs: [],
      source: 'unavailable',
      notice: 'Supabase no está configurado en las variables de entorno públicas.',
    };
  }

  try {
    const supabase = createClient(normalizeSupabaseUrl(url), anonKey, {
      auth: { persistSession: false },
      global: {
        fetch: (input, init) =>
          fetch(input, {
            ...init,
            signal: AbortSignal.timeout(10000),
            cache: 'no-store',
          }),
      },
    });

    const fetchAllVariants = async () => {
      const pageSize = 1000;
      const all: VariantRow[] = [];
      let from = 0;
      while (true) {
        const res = await supabase
          .from('product_variants')
          .select('id, product_id, garment_silhouette, size_or_dimension, color, current_price, is_available')
          .eq('is_available', true)
          .range(from, from + pageSize - 1);
        if (res.error) return { data: null, error: res.error };
        const rows = (res.data ?? []) as VariantRow[];
        all.push(...rows);
        if (rows.length < pageSize) break;
        from += pageSize;
      }
      return { data: all, error: null };
    };

    const [artRes, prodRes, varRes, imgRes] = await Promise.all([
      supabase
        .from('artworks')
        .select('id, code, slug, title, subtitle, description, phrase, drawing_art_url, front_back_mockup_url, is_featured, sort_order, is_active')
        .eq('is_active', true)
        .order('sort_order', { ascending: true }),
      supabase
        .from('products')
        .select('id, artwork_id, garment_silhouette, is_active')
        .eq('is_active', true),
      fetchAllVariants(),
      supabase
        .from('product_images')
        .select('product_id, image_url, alt_text, is_primary, sort_order')
        .order('sort_order', { ascending: true }),
    ]);

    const firstError =
      artRes.error || prodRes.error || varRes.error || imgRes.error;

    if (firstError) {
      const msg = String(firstError.message || '');
      const isNetworkOrDns =
        msg.toLowerCase().includes('fetch failed') ||
        msg.toLowerCase().includes('enotfound') ||
        msg.toLowerCase().includes('timeout');

      console.error('[catalog] Supabase query failed', {
        code: firstError.code || 'NETWORK',
        isNetworkOrDns,
        artworksErr: Boolean(artRes.error),
        productsErr: Boolean(prodRes.error),
        variantsErr: Boolean(varRes.error),
        imagesErr: Boolean(imgRes.error),
      });

      return {
        designs: [],
        source: 'unavailable',
        notice: isNetworkOrDns
          ? 'No se pudo conectar con el servidor de Supabase (verifica en tu panel que el proyecto esté activo y que NEXT_PUBLIC_SUPABASE_URL sea correcto).'
          : 'No se pudo consultar el catálogo en Supabase en este momento.',
      };
    }

    const artworks = (artRes.data ?? []) as ArtworkRow[];
    if (artworks.length === 0) {
      return {
        designs: [],
        source: 'unavailable',
        notice: 'La tabla de obras en Supabase aún no tiene registros publicados.',
      };
    }

    const products = (prodRes.data ?? []) as ProductRow[];
    const variants = (varRes.data ?? []) as VariantRow[];
    const images = (imgRes.data ?? []) as ImageRow[];

    const refBySlug = new Map(DESIGNS.map((d) => [d.slug, d]));

    const designs: DesignProduct[] = artworks.map((art) => {
      const refDesign = refBySlug.get(art.slug);
      const artProducts = products.filter((p) => p.artwork_id === art.id);
      const artProductIds = new Set(artProducts.map((p) => p.id));
      const artVariants = variants.filter((v) => artProductIds.has(v.product_id));
      const artImages = images.filter((i) => artProductIds.has(i.product_id));

      // Construir garmentOptions exclusivamente desde las variantes reales de Supabase
      const garmentOptions: Partial<Record<GarmentType, GarmentVariantOption>> = {};

      for (const g of GARMENT_ORDER) {
        const gVariants = artVariants.filter((v) => v.garment_silhouette === g);
        if (gVariants.length === 0) continue;

        const colors = sortColors(
          gVariants
            .map((v) => v.color)
            .filter((c): c is ProductColor => COLOR_ORDER.includes(c))
        );

        const sizesByColor: Partial<Record<ProductColor, string[]>> = {};
        for (const color of colors) {
          sizesByColor[color] = sortSizes(
            gVariants
              .filter((v) => v.color === color)
              .map((v) => v.size_or_dimension)
          );
        }

        const prices = gVariants
          .map((v) => Number(v.current_price))
          .filter((p) => Number.isFinite(p) && p >= 0);

        const garmentPrice =
          prices.length > 0 ? Math.min(...prices) : GARMENTS[g].price;

        garmentOptions[g] = {
          garment: g,
          price: garmentPrice,
          availableColors: colors,
          sizesByColor,
        };
      }

      const availableGarments = GARMENT_ORDER.filter((g) => Boolean(garmentOptions[g]));
      const defaultGarment: GarmentType =
        (refDesign && availableGarments.includes(refDesign.defaultGarment)
          ? refDesign.defaultGarment
          : availableGarments[0]) ?? 'camiseta-clasica';

      const mainCategory: MainCategory =
        refDesign?.mainCategory ?? GARMENTS[defaultGarment].mainCategory;

      // Imágenes por color desde Supabase + preservación de mockups de color originales del diseño
      const colorVariants: Partial<Record<ProductColor, string>> = {
        ...(refDesign?.colorVariants || {}),
      };
      for (const img of artImages) {
        const lower = `${img.image_url} ${img.alt_text}`.toLowerCase();
        if (lower.includes('negro') && !colorVariants.negro) colorVariants.negro = img.image_url;
        if (lower.includes('blanco') && !colorVariants.blanco) colorVariants.blanco = img.image_url;
        if (lower.includes('beige') && !colorVariants.beige) colorVariants.beige = img.image_url;
      }

      const primaryImg =
        art.front_back_mockup_url ||
        artImages.find((i) => i.is_primary)?.image_url ||
        artImages[0]?.image_url ||
        refDesign?.frontBackMockup ||
        '/brand/logo-distortdraw.png';

      return {
        id: art.id,
        slug: art.slug,
        title: art.title,
        subtitle: art.subtitle || refDesign?.subtitle || 'Obra original de autor',
        description: art.description || refDesign?.description || '',
        phrase: art.phrase || refDesign?.phrase || 'EN LA DISTORSIÓN TAMBIÉN HAY BELLEZA',
        frontBackMockup: primaryImg,
        colorVariants: Object.keys(colorVariants).length > 0 ? colorVariants : undefined,
        garmentColorVariants: refDesign?.garmentColorVariants,
        drawingArt: art.drawing_art_url || refDesign?.drawingArt || undefined,
        defaultGarment,
        availableGarments,
        garmentOptions,
        mainCategory,
        isFeatured: art.is_featured,
        hasCleanPhoto: true,
      };
    });

    return {
      designs,
      source: 'supabase',
    };
  } catch {
    return {
      designs: [],
      source: 'unavailable',
      notice: 'No fue posible establecer conexión con Supabase (host inalcanzable).',
    };
  }
}

/**
 * MODO DEMO TEMPORAL PARA PRESENTACIÓN (sin conexión a Supabase).
 * La integración original `fetchLiveCatalog()` se conserva íntegra arriba.
 * Para restaurar la consulta en vivo después de la presentación:
 * define CATALOG_SOURCE=supabase o cambia este valor a `false`.
 */
export const TEMPORARY_DEMO_LOCAL_CATALOG = process.env.CATALOG_SOURCE !== 'supabase';

function buildLocalDemoDesigns(): DesignProduct[] {
  return DESIGNS.map((d) => ({
    ...d,
    garmentOptions: buildReferenceGarmentOptions(d.availableGarments),
  }));
}

/**
 * Obtiene el catálogo para la vitrina:
 * - En modo demo temporal (presentación), sirve instantáneamente los 19 diseños,
 *   precios, colores, tallas e imágenes existentes del proyecto sin bloquear por DNS.
 * - Al restaurar Supabase (`CATALOG_SOURCE=supabase`), consulta `fetchLiveCatalog()`.
 */
export async function getStorefrontCatalog(): Promise<{
  designs: DesignProduct[];
  liveSource: boolean;
  statusNotice?: string;
}> {
  if (TEMPORARY_DEMO_LOCAL_CATALOG) {
    return {
      designs: buildLocalDemoDesigns(),
      liveSource: false,
      statusNotice: undefined,
    };
  }

  // Only the bundled demo can be rendered at build time.
  await connection();
  const live = await fetchLiveCatalog();
  if (live.source === 'supabase' && live.designs.length > 0) {
    return {
      designs: live.designs,
      liveSource: true,
    };
  }

  return {
    designs: buildLocalDemoDesigns(),
    liveSource: false,
    statusNotice:
      live.notice ||
      'Catálogo en modo vista previa visual: la base de datos Supabase no respondió en esta carga.',
  };
}

export async function getStorefrontDesignBySlug(slug: string): Promise<{
  design: DesignProduct | undefined;
  liveSource: boolean;
  statusNotice?: string;
}> {
  const catalog = await getStorefrontCatalog();
  return {
    design: catalog.designs.find((d) => d.slug === slug),
    liveSource: catalog.liveSource,
    statusNotice: catalog.statusNotice,
  };
}
