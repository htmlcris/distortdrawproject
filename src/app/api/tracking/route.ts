import crypto from 'crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServiceClient } from '@/lib/supabase/service';

const trackingRequestSchema = z.object({
  orderNumber: z.string().trim().min(4).max(40),
  trackingToken: z
    .string()
    .trim()
    .regex(/^[a-f0-9]{48}$/i),
});

const UNIFORM_NOT_FOUND = {
  error: 'No se encontró ningún pedido con los datos proporcionados.',
};

function timingSafeHexEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

/**
 * Consulta segura de seguimiento de pedido para invitados.
 * - Solo acepta POST con token en el cuerpo (nunca en parámetros de URL).
 * - Nunca registra el token en logs.
 * - Respuesta uniforme 404 para cualquier pedido o token inválido.
 */
export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(UNIFORM_NOT_FOUND, { status: 404 });
  }

  const parsed = trackingRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(UNIFORM_NOT_FOUND, { status: 404 });
  }

  const { orderNumber, trackingToken } = parsed.data;
  const tokenHash = crypto
    .createHash('sha256')
    .update(trackingToken.toLowerCase())
    .digest('hex');

  let supabase;
  try {
    supabase = createSupabaseServiceClient();
  } catch {
    return NextResponse.json(
      { error: 'El servicio de seguimiento no está disponible en este momento.' },
      { status: 503 }
    );
  }

  try {
    const { data: order, error } = await supabase
      .from('orders')
      .select(
        'id, order_number, tracking_token_hash, status, subtotal_items, shipping_fee_charged, total_amount, estimated_delivery_date, courier_name, tracking_number, created_at, updated_at'
      )
      .eq('order_number', orderNumber)
      .maybeSingle();

    if (
      error ||
      !order ||
      !timingSafeHexEquals(order.tracking_token_hash, tokenHash)
    ) {
      return NextResponse.json(UNIFORM_NOT_FOUND, { status: 404 });
    }

    const [itemsRes, paymentsRes, eventsRes] = await Promise.all([
      supabase
        .from('order_items')
        .select('id, artwork_title_snapshot, silhouette_snapshot, size_or_dimension_snapshot, quantity, unit_price_snapshot, total_item_price')
        .eq('order_id', order.id),
      supabase
        .from('payment_transactions')
        .select('id, status, voucher_upload_state, amount_declared, rejection_reason, created_at')
        .eq('order_id', order.id)
        .order('created_at', { ascending: false }),
      supabase
        .from('order_tracking_events')
        .select('id, status, description, location, occurred_at')
        .eq('order_id', order.id)
        .order('occurred_at', { ascending: false }),
    ]);

    return NextResponse.json(
      {
        order: {
          orderNumber: order.order_number,
          status: order.status,
          subtotalItems: order.subtotal_items,
          shippingFeeCharged: order.shipping_fee_charged,
          totalAmount: order.total_amount,
          estimatedDeliveryDate: order.estimated_delivery_date,
          courierName: order.courier_name,
          trackingNumber: order.tracking_number,
          createdAt: order.created_at,
          updatedAt: order.updated_at,
        },
        items: itemsRes.data || [],
        payments: paymentsRes.data || [],
        events: eventsRes.data || [],
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { error: 'No se pudo consultar el seguimiento en este momento.' },
      { status: 503 }
    );
  }
}
