import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { requireOwnerApi } from '@/lib/supabase/admin-api';

const updateVariantSchema = z.object({
  variantId: z.string().uuid(),
  currentPrice: z.number().min(0).max(1000).optional(),
  currentCostGarment: z.number().min(0).max(1000).optional(),
  currentCostPrint: z.number().min(0).max(1000).optional(),
  isAvailable: z.boolean().optional(),
});

const addImageSchema = z.object({
  productId: z.string().uuid(),
  imageUrl: z.string().trim().min(1).max(500),
  altText: z.string().trim().min(2).max(200),
  isPrimary: z.boolean().optional(),
});

export async function GET() {
  const auth = await requireOwnerApi();
  if (!auth.ok) return auth.response;

  const [cats, arts, prods, vars, imgs] = await Promise.all([
    auth.supabase.from('categories').select('*').order('display_order'),
    auth.supabase.from('artworks').select('*').order('sort_order'),
    auth.supabase.from('products').select('*').order('created_at', { ascending: false }),
    auth.supabase.from('product_variants').select('*').order('sku'),
    auth.supabase.from('product_images').select('*').order('sort_order'),
  ]);

  if (cats.error || arts.error || prods.error || vars.error || imgs.error) {
    return NextResponse.json(
      { error: 'No se pudo consultar el catálogo en Supabase.' },
      { status: 500 }
    );
  }

  return NextResponse.json({
    categories: cats.data || [],
    artworks: arts.data || [],
    products: prods.data || [],
    variants: vars.data || [],
    images: imgs.data || [],
  });
}

export async function PATCH(request: NextRequest) {
  const auth = await requireOwnerApi();
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 });
  }

  const parsed = updateVariantSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Datos de variante inválidos.' }, { status: 400 });
  }

  const { variantId, currentPrice, currentCostGarment, currentCostPrint, isAvailable } = parsed.data;
  const payload: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (currentPrice !== undefined) payload.current_price = currentPrice;
  if (currentCostGarment !== undefined) payload.current_cost_garment = currentCostGarment;
  if (currentCostPrint !== undefined) payload.current_cost_print = currentCostPrint;
  if (isAvailable !== undefined) payload.is_available = isAvailable;

  // Modificar product_variants NO altera jamás los snapshots históricos en order_items
  const { data, error } = await auth.supabase
    .from('product_variants')
    .update(payload)
    .eq('id', variantId)
    .select('*')
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: 'No se pudo actualizar la variante.' },
      { status: 500 }
    );
  }

  return NextResponse.json({ variant: data });
}

export async function POST(request: NextRequest) {
  const auth = await requireOwnerApi();
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 });
  }

  const parsed = addImageSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Datos de imagen inválidos.' }, { status: 400 });
  }

  const { productId, imageUrl, altText, isPrimary } = parsed.data;
  const { data, error } = await auth.supabase
    .from('product_images')
    .insert({
      product_id: productId,
      image_url: imageUrl,
      alt_text: altText,
      is_primary: Boolean(isPrimary),
    })
    .select('*')
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: 'No se pudo registrar la imagen del producto.' },
      { status: 500 }
    );
  }

  return NextResponse.json({ image: data }, { status: 201 });
}
