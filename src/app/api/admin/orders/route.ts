import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { requireOwnerApi } from '@/lib/supabase/admin-api';
import { enqueueNotification } from '@/lib/notifications';
import { ORDER_STATUSES, isValidOrderTransition } from '@/lib/order-status';

const updateOrderSchema = z.object({
  orderId: z.string().uuid(),
  status: z.enum(ORDER_STATUSES).optional(),
  estimatedDeliveryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  courierName: z.string().trim().max(100).nullable().optional(),
  trackingNumber: z.string().trim().max(120).nullable().optional(),
  eventDescription: z.string().trim().max(300).optional(),
});

export async function GET(request: NextRequest) {
  const auth = await requireOwnerApi();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const status = searchParams.get('status');
  const q = searchParams.get('q')?.trim();

  let query = auth.supabase
    .from('orders')
    .select(
      'id, order_number, customer_name, customer_email, customer_phone, shipping_address, subtotal_items, shipping_fee_charged, total_amount, status, estimated_delivery_date, courier_name, tracking_number, created_at, updated_at, order_items(id, artwork_title_snapshot, silhouette_snapshot, size_or_dimension_snapshot, quantity, unit_price_snapshot, total_item_price), payment_transactions(id, status, voucher_upload_state, amount_declared, transaction_reference, voucher_storage_object_path, rejection_reason, created_at)'
    )
    .order('created_at', { ascending: false })
    .limit(100);

  if (status && status !== 'ALL') {
    query = query.eq('status', status);
  }
  if (q) {
    query = query.or(
      `order_number.ilike.%${q}%,customer_name.ilike.%${q}%,customer_email.ilike.%${q}%`
    );
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json(
      { error: 'No se pudieron consultar los pedidos.' },
      { status: 500 }
    );
  }

  return NextResponse.json({ orders: data || [] });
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

  const parsed = updateOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Datos de actualización inválidos.' },
      { status: 400 }
    );
  }

  const {
    orderId,
    status,
    estimatedDeliveryDate,
    courierName,
    trackingNumber,
    eventDescription,
  } = parsed.data;

  // Validar estado actual y transiciones permitidas por la máquina de estados V7
  const { data: currentOrder, error: fetchErr } = await auth.supabase
    .from('orders')
    .select('id, status')
    .eq('id', orderId)
    .single();

  if (fetchErr || !currentOrder) {
    return NextResponse.json({ error: 'Pedido no encontrado.' }, { status: 404 });
  }

  if (status && !isValidOrderTransition(currentOrder.status, status)) {
    return NextResponse.json(
      {
        error: `Transición de estado no permitida: ${currentOrder.status} → ${status}.`,
      },
      { status: 409 }
    );
  }

  // Regla de negocio crítica: ningún pedido pasa a producción sin pago VERIFIED
  if (
    status &&
    ['PAYMENT_VERIFIED', 'IN_PRODUCTION', 'QUALITY_CHECK', 'PACKAGED', 'SHIPPED', 'DELIVERED'].includes(
      status
    )
  ) {
    const { data: verifiedPayment } = await auth.supabase
      .from('payment_transactions')
      .select('id')
      .eq('order_id', orderId)
      .eq('status', 'VERIFIED')
      .limit(1)
      .maybeSingle();

    if (!verifiedPayment) {
      return NextResponse.json(
        {
          error:
            'El pedido no puede avanzar sin un pago verificado por el propietario.',
        },
        { status: 409 }
      );
    }
  }

  const updatePayload: Record<string, unknown> = {};
  if (status !== undefined) updatePayload.status = status;
  if (estimatedDeliveryDate !== undefined)
    updatePayload.estimated_delivery_date = estimatedDeliveryDate;
  if (courierName !== undefined) updatePayload.courier_name = courierName;
  if (trackingNumber !== undefined) updatePayload.tracking_number = trackingNumber;

  const { data: updated, error } = await auth.supabase
    .from('orders')
    .update(updatePayload)
    .eq('id', orderId)
    .select('id, order_number, status, customer_email, estimated_delivery_date, courier_name, tracking_number')
    .single();

  if (error || !updated) {
    return NextResponse.json(
      { error: 'No se pudo actualizar el estado operativo del pedido.' },
      { status: 409 }
    );
  }

  if (status) {
    await auth.supabase.from('order_tracking_events').insert({
      order_id: orderId,
      status,
      description:
        eventDescription || `Estado actualizado a ${status} por administración.`,
      source: 'ADMIN',
    });

    if (status === 'IN_PRODUCTION' || status === 'SHIPPED') {
      await enqueueNotification(auth.supabase, {
        orderId,
        channel: 'EMAIL',
        recipient: updated.customer_email,
        templateName: status === 'SHIPPED' ? 'ORDER_SHIPPED' : 'PRODUCTION_UPDATED',
        payload: {
          orderNumber: updated.order_number,
          status,
          trackingNumber: updated.tracking_number,
          courierName: updated.courier_name,
        },
      });
    }
  }

  return NextResponse.json({ order: updated });
}
