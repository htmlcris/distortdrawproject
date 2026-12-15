import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { requireOwnerApi } from '@/lib/supabase/admin-api';
import {
  createShipmentDraft,
  isSendificoConfigured,
  querySendificoTracking,
  registerShippingIncident,
} from '@/lib/shipping/sendifico';

const createManualShipmentSchema = z.object({
  action: z.literal('register_manual'),
  orderId: z.string().uuid(),
  courierName: z.string().trim().min(2).max(100),
  trackingNumber: z.string().trim().min(3).max(120),
  shippingCostActual: z.number().min(0).max(500).optional(),
});

const createSendificoGuideSchema = z.object({
  action: z.literal('create_sendifico_guide'),
  orderId: z.string().uuid(),
});

const incidentSchema = z.object({
  action: z.literal('register_incident'),
  orderId: z.string().uuid(),
  description: z.string().trim().min(5).max(500),
  location: z.string().trim().max(120).optional(),
  markFailed: z.boolean().optional(),
});

const syncTrackingSchema = z.object({
  action: z.literal('sync_tracking'),
  trackingNumber: z.string().trim().min(3).max(120).optional(),
  orderId: z.string().uuid().optional(),
}).refine(data => data.orderId || data.trackingNumber);

export async function GET() {
  const auth = await requireOwnerApi();
  if (!auth.ok) return auth.response;

  const [shipments, zones, events] = await Promise.all([
    auth.supabase
      .from('shipments')
      .select('*, orders(order_number, customer_name, shipping_address, status)')
      .order('created_at', { ascending: false })
      .limit(100),
    auth.supabase
      .from('shipping_zones')
      .select('*')
      .order('province', { ascending: true }),
    auth.supabase
      .from('order_tracking_events')
      .select('*, orders(order_number)')
      .order('occurred_at', { ascending: false })
      .limit(100),
  ]);

  if (shipments.error || zones.error || events.error) {
    return NextResponse.json(
      { error: 'No se pudo consultar la información logística.' },
      { status: 500 }
    );
  }

  return NextResponse.json({
    sendificoConfigured: isSendificoConfigured(),
    shipments: shipments.data || [],
    zones: zones.data || [],
    events: events.data || [],
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireOwnerApi();
  if (!auth.ok) return auth.response;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 });
  }

  if (body.action === 'register_incident') {
    const parsed = incidentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Datos de incidencia inválidos.' }, { status: 400 });
    }
    const res = await registerShippingIncident(auth.supabase, parsed.data);
    return NextResponse.json(res, { status: res.ok ? 201 : 500 });
  }

  if (body.action === 'sync_tracking') {
    const parsed = syncTrackingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Número de guía inválido.' }, { status: 400 });
    }
    const lookup = auth.supabase.from('shipments').select('provider_shipment_id');
    const { data } = await (parsed.data.orderId
      ? lookup.eq('order_id', parsed.data.orderId)
      : lookup.eq('tracking_number', parsed.data.trackingNumber)).single();
    if (!data?.provider_shipment_id) return NextResponse.json({ error: 'Sin envío vinculado.' }, { status: 404 });
    try {
      return NextResponse.json(await querySendificoTracking(data.provider_shipment_id));
    } catch {
      return NextResponse.json({ error: 'No se pudo consultar Sendifico.' }, { status: 502 });
    }
  }

  if (body.action === 'create_sendifico_guide') {
    const parsed = createSendificoGuideSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: 'Pedido inválido.' }, { status: 400 });
    const result = await createShipmentDraft(auth.supabase, parsed.data.orderId);
    return NextResponse.json(result, { status: result.status === 'DRAFT' ? 201 : 409 });
  }

  // Registro manual de guía (evitando duplicados y exigiendo pago verificado)
  const parsedManual = createManualShipmentSchema.safeParse(body);
  if (!parsedManual.success) {
    return NextResponse.json({ error: 'Datos de despacho inválidos.' }, { status: 400 });
  }

  const { orderId, courierName, trackingNumber, shippingCostActual } = parsedManual.data;

  const { data: existing } = await auth.supabase
    .from('shipments')
    .select('id, tracking_number')
    .eq('order_id', orderId)
    .maybeSingle();

  if (existing?.tracking_number) {
    return NextResponse.json(
      { error: 'Este pedido ya tiene una guía registrada. Se bloqueó el duplicado.' },
      { status: 409 }
    );
  }

  const { data: order } = await auth.supabase
    .from('orders')
    .select('id, status')
    .eq('id', orderId)
    .single();

  if (!order) {
    return NextResponse.json({ error: 'Pedido no encontrado.' }, { status: 404 });
  }

  if (order.status !== 'PACKAGED') {
    return NextResponse.json(
      {
        error: `El pedido debe estar en estado PACKAGED antes de registrar el despacho (estado actual: ${order.status}).`,
      },
      { status: 409 }
    );
  }

  const { data: verifiedPayment } = await auth.supabase
    .from('payment_transactions')
    .select('id')
    .eq('order_id', orderId)
    .eq('status', 'VERIFIED')
    .limit(1)
    .maybeSingle();

  if (!verifiedPayment) {
    return NextResponse.json(
      { error: 'No se puede despachar un pedido sin pago verificado.' },
      { status: 409 }
    );
  }

  const shipmentValues = {
    courier_name: courierName, tracking_number: trackingNumber,
    shipping_cost_actual: shippingCostActual ?? null,
    shipped_at: new Date().toISOString(), status: 'IN_TRANSIT',
  };
  const shipments = auth.supabase.from('shipments');
  const { data: shipment, error: shipErr } = await (existing
    ? shipments.update(shipmentValues).eq('id', existing.id).is('tracking_number', null)
    : shipments.insert({ order_id: orderId, ...shipmentValues }))
    .select('*')
    .single();

  if (shipErr || !shipment) {
    return NextResponse.json(
      { error: 'No se pudo registrar el despacho.' },
      { status: 500 }
    );
  }

  await auth.supabase
    .from('orders')
    .update({
      courier_name: courierName,
      tracking_number: trackingNumber,
      status: 'SHIPPED',
    })
    .eq('id', orderId);

  await auth.supabase.from('order_tracking_events').insert({
    order_id: orderId,
    status: 'SHIPPED',
    description: `Despachado con ${courierName}. Guía: ${trackingNumber}`,
    source: 'ADMIN',
  });

  return NextResponse.json({ shipment }, { status: 201 });
}
