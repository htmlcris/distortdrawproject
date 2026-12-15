import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { requireOwnerApi } from '@/lib/supabase/admin-api';
import { enqueueNotification } from '@/lib/notifications';

const reviewSchema = z.object({
  paymentId: z.string().uuid(),
  status: z.enum(['VERIFIED', 'REJECTED']),
  rejectionReason: z.string().trim().max(400).optional(),
  reviewNote: z.string().trim().max(400).optional(),
});

export async function GET() {
  const auth = await requireOwnerApi();
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.supabase
    .from('payment_transactions')
    .select(
      'id, order_id, bank_destination, transaction_reference, amount_declared, status, voucher_upload_state, voucher_storage_object_path, rejection_reason, review_note, verified_at, created_at, orders(order_number, customer_name, total_amount, status)'
    )
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) {
    return NextResponse.json(
      { error: 'No se pudieron consultar los pagos.' },
      { status: 500 }
    );
  }

  return NextResponse.json({ payments: data || [] });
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

  const parsed = reviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Datos de revisión inválidos.' },
      { status: 400 }
    );
  }

  const { paymentId, status, rejectionReason, reviewNote } = parsed.data;
  if (status === 'REJECTED' && (!rejectionReason || !rejectionReason.trim())) {
    return NextResponse.json(
      { error: 'Debes indicar el motivo del rechazo.' },
      { status: 400 }
    );
  }

  // Invocar RPC protegido V7 (comprueba is_admin() y registra audit_logs atómicamente)
  const { data: reviewedId, error: rpcErr } = await auth.supabase.rpc(
    'review_payment_transaction',
    {
      p_payment_id: paymentId,
      p_status: status,
      p_rejection_reason: status === 'REJECTED' ? rejectionReason : null,
      p_review_note: reviewNote || null,
    }
  );

  if (rpcErr) {
    return NextResponse.json(
      {
        error:
          'No se pudo completar la revisión del pago. Verifica que el comprobante esté en estado UPLOADED y pendiente.',
      },
      { status: 409 }
    );
  }

  // Consultar el pedido relacionado para actualizar estado si fue VERIFIED y encolar notificación
  const { data: paymentRow } = await auth.supabase
    .from('payment_transactions')
    .select('order_id, orders(order_number, customer_email, status)')
    .eq('id', paymentId)
    .maybeSingle();

  if (paymentRow?.order_id) {
    if (status === 'VERIFIED') {
      await auth.supabase
        .from('orders')
        .update({ status: 'PAYMENT_VERIFIED' })
        .eq('id', paymentRow.order_id);

      await auth.supabase.from('order_tracking_events').insert({
        order_id: paymentRow.order_id,
        status: 'PAYMENT_VERIFIED',
        description: 'Transferencia verificada manualmente por el propietario.',
        source: 'ADMIN',
      });
    } else {
      await auth.supabase.from('order_tracking_events').insert({
        order_id: paymentRow.order_id,
        status: 'PAYMENT_REJECTED',
        description: `Comprobante rechazado: ${rejectionReason}`,
        source: 'ADMIN',
      });
    }

    const orderRef = Array.isArray(paymentRow.orders)
      ? paymentRow.orders[0]
      : paymentRow.orders;

    if (orderRef?.customer_email) {
      await enqueueNotification(auth.supabase, {
        orderId: paymentRow.order_id,
        channel: 'EMAIL',
        recipient: orderRef.customer_email,
        templateName: status === 'VERIFIED' ? 'PAYMENT_VERIFIED' : 'PAYMENT_REJECTED',
        payload: {
          orderNumber: orderRef.order_number,
          status,
          rejectionReason: rejectionReason || null,
        },
      });
    }
  }

  return NextResponse.json({ paymentId: reviewedId, status });
}
