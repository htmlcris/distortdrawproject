import crypto from 'crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServiceClient } from '@/lib/supabase/service';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import {
  calculateOrderSnapshotProfit,
  PRODUCTION_COST_TEMPLATE,
} from '@/lib/finances';

const orderItemInputSchema = z.object({
  designSlug: z.string().trim().min(1).max(120),
  garment: z.enum([
    'camiseta-clasica',
    'camiseta-oversize',
    'hoodie-clasico',
    'hoodie-oversize',
  ]),
  size: z.enum(['XS', 'S', 'M', 'L', 'XL']),
  color: z.enum(['negro', 'blanco', 'beige']),
  quantity: z.number().int().min(1).max(20),
});

const createOrderSchema = z.object({
  customerName: z.string().trim().min(3, 'Nombre completo requerido').max(140),
  customerEmail: z.string().trim().email('Correo electrónico inválido').max(254),
  customerPhone: z.string().trim().min(7, 'Teléfono inválido').max(30),
  // Cédula opcional según LOPDP Ecuador: solo si el transportista la requiere
  customerIdCard: z
    .string()
    .trim()
    .regex(/^[0-9]{10,13}$/, 'Identificación debe tener entre 10 y 13 dígitos')
    .optional()
    .or(z.literal('')),
  province: z.string().trim().min(2).max(80),
  city: z.string().trim().min(2).max(80),
  shippingAddress: z.string().trim().min(6, 'Dirección de envío requerida').max(300),
  shippingReference: z.string().trim().max(200).optional().or(z.literal('')),
  shippingQuoteId: z.string().uuid().optional(),
  selectedCarrierName: z.string().trim().max(100).optional(),
  idempotencyKey: z.string().uuid().optional(),
  items: z.array(orderItemInputSchema).min(1, 'Agrega al menos una prenda').max(20),
});

// Protección en proceso contra envíos duplicados concurrentes / doble clic
const recentIdempotencyKeys = new Map<string, number>();
const IDEMPOTENCY_TTL_MS = 5 * 60 * 1000;

function registerOrRejectIdempotencyKey(key: string): boolean {
  const now = Date.now();
  for (const [k, ts] of recentIdempotencyKeys.entries()) {
    if (now - ts > IDEMPOTENCY_TTL_MS) recentIdempotencyKeys.delete(k);
  }
  if (recentIdempotencyKeys.has(key)) {
    return false;
  }
  recentIdempotencyKeys.set(key, now);
  return true;
}

function getBankTransferInstructions() {
  const bank = process.env.NEXT_PUBLIC_BANK_NAME || 'Banco Pichincha';
  const accountType = process.env.NEXT_PUBLIC_BANK_ACCOUNT_TYPE || null;
  const accountNumber = process.env.NEXT_PUBLIC_BANK_ACCOUNT_NUMBER || null;
  const accountHolder = process.env.NEXT_PUBLIC_BANK_ACCOUNT_HOLDER || null;
  const accountId = process.env.NEXT_PUBLIC_BANK_ACCOUNT_ID || null;
  const configured = Boolean(accountNumber && accountHolder);

  return {
    bank,
    accountType,
    accountNumber,
    accountHolder,
    accountId,
    configured,
    note: configured
      ? 'Realiza la transferencia por el total exacto y sube tu comprobante para revisión manual del propietario.'
      : 'Realiza la transferencia a la cuenta oficial de Banco Pichincha confirmada por DISTORTDRAW STUDIO (los datos bancarios públicos se configuran vía variables NEXT_PUBLIC_BANK_*). Luego sube tu comprobante para revisión manual.',
  };
}

function normalizeGeo(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

function generateOrderNumber(): string {
  const year = new Date().getFullYear();
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `DD-${year}-${suffix}`;
}

/**
 * Crea un pedido como invitado validando precios, costos y envío exclusivamente en servidor (Supabase).
 * Nunca confía en precios enviados desde el navegador.
 */
export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Solicitud JSON inválida.' }, { status: 400 });
  }

  const parsed = createOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: 'Revisa los datos del formulario antes de continuar.',
        fields: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const headerIdem = request.headers.get('idempotency-key')?.trim();
  const idempotencyKey = data.idempotencyKey || (headerIdem && z.string().uuid().safeParse(headerIdem).success ? headerIdem : undefined);

  if (idempotencyKey && !registerOrRejectIdempotencyKey(idempotencyKey)) {
    return NextResponse.json(
      {
        error: 'Esta solicitud de pedido ya fue enviada. Evitamos crear un pedido duplicado.',
        code: 'DUPLICATE_ORDER_REQUEST',
      },
      { status: 409 }
    );
  }

  const releaseIdempotency = () => {
    if (idempotencyKey) recentIdempotencyKeys.delete(idempotencyKey);
  };

  let supabase;
  try {
    supabase = createSupabaseServiceClient();
  } catch {
    releaseIdempotency();
    return NextResponse.json(
      { error: 'El servicio de pedidos no está disponible en este momento.' },
      { status: 503 }
    );
  }

  try {
    // 1. Resolver cada artículo contra el catálogo real en Supabase (Zero-Trust: nunca usar precios del cliente)
    const slugs = Array.from(new Set(data.items.map((i) => i.designSlug)));

    const { data: artworks, error: artErr } = await supabase
      .from('artworks')
      .select('id, slug, title')
      .in('slug', slugs)
      .eq('is_active', true);

    if (artErr) {
      releaseIdempotency();
      return NextResponse.json(
        { error: 'No se pudo conectar con la base de datos del catálogo.' },
        { status: 503 }
      );
    }

    const artworkBySlug = new Map((artworks || []).map((a) => [a.slug, a]));
    if (artworkBySlug.size !== slugs.length) {
      releaseIdempotency();
      return NextResponse.json(
        { error: 'Uno o más diseños seleccionados no están disponibles en el catálogo.' },
        { status: 400 }
      );
    }

    const artworkIds = (artworks || []).map((a) => a.id);
    const { data: products, error: prodErr } = await supabase
      .from('products')
      .select('id, artwork_id, product_type, garment_silhouette')
      .in('artwork_id', artworkIds)
      .eq('is_active', true);

    if (prodErr || !products || products.length === 0) {
      releaseIdempotency();
      return NextResponse.json(
        { error: 'No se encontraron productos activos para los diseños elegidos.' },
        { status: 400 }
      );
    }

    const productIds = products.map((p) => p.id);
    const { data: variants, error: varErr } = await supabase
      .from('product_variants')
      .select(
        'id, product_id, garment_silhouette, size_or_dimension, color, current_price, current_cost_garment, current_cost_print, is_available'
      )
      .in('product_id', productIds)
      .eq('is_available', true);

    if (varErr || !variants) {
      releaseIdempotency();
      return NextResponse.json(
        { error: 'No se pudieron verificar las variantes de producto en el servidor.' },
        { status: 503 }
      );
    }

    const resolvedItems: Array<{
      product_variant_id: string;
      quantity: number;
      unit_price_snapshot: number;
      cost_garment_snapshot: number;
      cost_print_snapshot: number;
      cost_packaging_snapshot: number;
      cost_design_royalty_snapshot: number;
      product_type_snapshot: string;
      silhouette_snapshot: string;
      size_or_dimension_snapshot: string;
      artwork_title_snapshot: string;
      total_item_price: number;
    }> = [];

    let subtotalItems = 0;
    let totalGarmentCost = 0;
    let totalPrintCost = 0;
    let totalPackagingCost = 0;
    let totalSupplierFreight = 0;
    let totalDesignLabor = 0;

    for (const reqItem of data.items) {
      const art = artworkBySlug.get(reqItem.designSlug);
      if (!art) {
        releaseIdempotency();
        return NextResponse.json({ error: 'Diseño no válido.' }, { status: 400 });
      }

      const matchingProducts = products.filter((p) => p.artwork_id === art.id);
      const matchingProductIds = new Set(matchingProducts.map((p) => p.id));

      const variant = variants.find(
        (v) =>
          matchingProductIds.has(v.product_id) &&
          v.garment_silhouette === reqItem.garment &&
          v.size_or_dimension === reqItem.size &&
          v.color === reqItem.color
      );

      if (!variant) {
        releaseIdempotency();
        return NextResponse.json(
          {
            error: `La variante ${art.title} (${reqItem.garment}, talla ${reqItem.size}, color ${reqItem.color}) no está disponible.`,
          },
          { status: 400 }
        );
      }

      const prod = matchingProducts.find((p) => p.id === variant.product_id);
      const costTpl = PRODUCTION_COST_TEMPLATE.find((t) => t.garmentId === reqItem.garment);
      const unitPrice = Number(variant.current_price);
      const costGarment = Number(variant.current_cost_garment || 0);
      const costPrint = Number(variant.current_cost_print || 0);
      const costPackaging = costTpl?.referencePackagingCost ?? 0.1;
      const costDesign = costTpl?.referenceDesignLabor ?? 2.0;
      const costSupplierFreight = costTpl?.referenceSupplierFreight ?? 0;
      const lineTotal = Math.round(unitPrice * reqItem.quantity * 100) / 100;

      subtotalItems += lineTotal;
      totalGarmentCost += costGarment * reqItem.quantity;
      totalPrintCost += costPrint * reqItem.quantity;
      totalPackagingCost += costPackaging * reqItem.quantity;
      totalSupplierFreight += costSupplierFreight * reqItem.quantity;
      totalDesignLabor += costDesign * reqItem.quantity;

      resolvedItems.push({
        product_variant_id: variant.id,
        quantity: reqItem.quantity,
        unit_price_snapshot: unitPrice,
        cost_garment_snapshot: costGarment,
        cost_print_snapshot: costPrint,
        cost_packaging_snapshot: costPackaging,
        cost_design_royalty_snapshot: costDesign,
        product_type_snapshot: prod?.product_type || 'TEXTILE',
        silhouette_snapshot: reqItem.garment,
        size_or_dimension_snapshot: reqItem.size,
        artwork_title_snapshot: art.title,
        total_item_price: lineTotal,
      });
    }

    subtotalItems = Math.round(subtotalItems * 100) / 100;

    // 2. Detectar si el cliente está autenticado (soporta tanto cuentas de clientes como invitados)
    let authUserId: string | null = null;
    let customerId: string | null = null;
    try {
      const ssrSupabase = await createSupabaseServerClient();
      const { data: authData } = await ssrSupabase.auth.getUser();
      if (authData?.user) {
        authUserId = authData.user.id;
        const { data: existingCustomer } = await supabase
          .from('customers')
          .select('id')
          .eq('auth_user_id', authUserId)
          .maybeSingle();
        if (existingCustomer) {
          customerId = existingCustomer.id;
        }
      }
    } catch {
      // Continuar como invitado si no hay sesión
    }

    // 2b. Resolver cotización de envío desde servidor (Decisión confirmada: `quote` puro — nunca inventar tarifa ni usar zonas vacías)
    const shippingZoneId: string | null = null;
    const totalOrderGarments = data.items.reduce((sum, i) => sum + i.quantity, 0);

    if (!data.shippingQuoteId) {
      releaseIdempotency();
      return NextResponse.json(
        {
          error:
            'Consulta el envío y elige una tarifa vigente antes de confirmar el pedido.',
          code: 'SHIPPING_QUOTE_REQUIRED',
        },
        { status: 422 }
      );
    }

    const { data: quote, error: quoteErr } = await supabase
      .from('shipping_quotes')
      .select(
        'id, auth_user_id, customer_id, quoted_amount, status, expires_at, order_id, currency, carrier_name, destination_province, destination_city, request_payload'
      )
      .eq('id', data.shippingQuoteId)
      .maybeSingle();

    if (quoteErr || !quote) {
      releaseIdempotency();
      return NextResponse.json(
        {
          error: 'La cotización de envío indicada no existe. Solicita una nueva cotización.',
          code: 'SHIPPING_QUOTE_NOT_FOUND',
        },
        { status: 422 }
      );
    }

    if (quote.status !== 'QUOTED' || quote.order_id !== null) {
      releaseIdempotency();
      return NextResponse.json(
        {
          error: 'Esta cotización de envío ya fue utilizada o invalidada. Solicita una nueva cotización.',
          code: 'SHIPPING_QUOTE_REUSED',
        },
        { status: 409 }
      );
    }

    const expired = !quote.expires_at || new Date(quote.expires_at) <= new Date();
    if (expired) {
      releaseIdempotency();
      return NextResponse.json(
        {
          error: 'La cotización de envío ha expirado. Consulta nuevamente el envío antes de confirmar.',
          code: 'SHIPPING_QUOTE_EXPIRED',
        },
        { status: 422 }
      );
    }

    if (quote.quoted_amount === null || Number(quote.quoted_amount) < 0 || quote.currency !== 'USD') {
      releaseIdempotency();
      return NextResponse.json(
        {
          error: 'La cotización no contiene una tarifa válida en USD.',
          code: 'SHIPPING_QUOTE_INVALID',
        },
        { status: 422 }
      );
    }

    if (
      (quote.auth_user_id && quote.auth_user_id !== authUserId) ||
      (quote.customer_id && quote.customer_id !== customerId)
    ) {
      releaseIdempotency();
      return NextResponse.json(
        {
          error: 'La cotización de envío corresponde a otra sesión de cliente. Solicita una nueva cotización.',
          code: 'SHIPPING_QUOTE_OWNER_MISMATCH',
        },
        { status: 403 }
      );
    }

    if (
      (quote.destination_province &&
        normalizeGeo(quote.destination_province) !== normalizeGeo(data.province)) ||
      (quote.destination_city &&
        normalizeGeo(quote.destination_city) !== normalizeGeo(data.city))
    ) {
      releaseIdempotency();
      return NextResponse.json(
        {
          error: 'El destino del pedido no coincide con la cotización seleccionada. Vuelve a cotizar el envío.',
          code: 'SHIPPING_QUOTE_DESTINATION_MISMATCH',
        },
        { status: 422 }
      );
    }

    const quotedGarments =
      quote.request_payload &&
      typeof quote.request_payload === 'object' &&
      'totalGarments' in quote.request_payload
        ? Number((quote.request_payload as { totalGarments?: unknown }).totalGarments)
        : null;

    if (quotedGarments !== null && Number.isFinite(quotedGarments) && quotedGarments !== totalOrderGarments) {
      releaseIdempotency();
      return NextResponse.json(
        {
          error: 'La cantidad de prendas cambió después de cotizar el envío. Vuelve a cotizar antes de confirmar.',
          code: 'SHIPPING_QUOTE_PACKAGE_MISMATCH',
        },
        { status: 422 }
      );
    }

    const destination = z.object({ destination: z.object({ name: z.string() }) }).safeParse(quote.request_payload);
    const parish = destination.success ? destination.data.destination.name : '';
    const verifiedQuoteId = quote.id;
    const shippingFeeCharged = Number(quote.quoted_amount);
    const resolvedCarrierName = quote.carrier_name || data.selectedCarrierName || null;

    const orderSource = authUserId ? 'REGISTERED' : 'GUEST';
    const totalAmount = Math.round((subtotalItems + shippingFeeCharged) * 100) / 100;

    // 2b. Protección contra pedidos duplicados recientes en BD (mismo correo + total exacto en últimos 2 min)
    const twoMinutesAgo = new Date(Date.now() - 2 * 60 * 1000).toISOString();
    const { data: recentDuplicate } = await supabase
      .from('orders')
      .select('id, order_number')
      .eq('customer_email', data.customerEmail)
      .eq('total_amount', totalAmount)
      .eq('status', 'PENDING_PAYMENT')
      .gte('created_at', twoMinutesAgo)
      .limit(1)
      .maybeSingle();

    if (recentDuplicate) {
      return NextResponse.json(
        {
          error: `Ya existe un pedido reciente pendiente de pago por el mismo importe (#${recentDuplicate.order_number}). Espera unos minutos o usa ese pedido para subir tu comprobante.`,
          code: 'DUPLICATE_RECENT_ORDER',
        },
        { status: 409 }
      );
    }

    // 3. Generar token criptográfico de 192 bits (48 caracteres hex) y almacenar SOLO el hash SHA-256
    const trackingToken = crypto.randomBytes(24).toString('hex');
    const trackingTokenHash = crypto
      .createHash('sha256')
      .update(trackingToken)
      .digest('hex');
    const orderNumber = generateOrderNumber();

    // 4. Insertar pedido en estado PENDING_PAYMENT (exigido por trigger V7)
    const { data: insertedOrder, error: orderErr } = await supabase
      .from('orders')
      .insert({
        order_number: orderNumber,
        tracking_token_hash: trackingTokenHash,
        customer_name: data.customerName,
        customer_email: data.customerEmail,
        customer_phone: data.customerPhone,
        customer_id_card: data.customerIdCard || null,
        shipping_address: [data.shippingAddress, parish, data.city, data.province].filter(Boolean).join(', '),
        shipping_reference: data.shippingReference || null,
        shipping_zone_id: shippingZoneId,
        shipping_quote_id: verifiedQuoteId,
        customer_id: customerId,
        auth_user_id: authUserId,
        subtotal_items: subtotalItems,
        shipping_fee_charged: shippingFeeCharged,
        discount_amount: 0,
        total_amount: totalAmount,
        status: 'PENDING_PAYMENT',
        courier_name: resolvedCarrierName,
        currency: 'USD',
        payment_method: 'BANK_TRANSFER_PICHINCHA',
        source: orderSource,
      })
      .select('id, order_number, status, subtotal_items, shipping_fee_charged, total_amount, created_at')
      .single();

    if (orderErr || !insertedOrder) {
      releaseIdempotency();
      const errCode = orderErr?.code || '';
      const errMsg = orderErr?.message || '';
      if (errCode === '23505' || errMsg.includes('SHIPPING_QUOTE_REUSED')) {
        return NextResponse.json(
          {
            error: 'Esta cotización de envío ya fue consumida por otro pedido. Solicita una nueva cotización.',
            code: 'SHIPPING_QUOTE_REUSED',
          },
          { status: 409 }
        );
      }
      if (errMsg.includes('SHIPPING_QUOTE_EXPIRED')) {
        return NextResponse.json(
          {
            error: 'La cotización de envío expiró durante el procesamiento. Solicita una nueva cotización.',
            code: 'SHIPPING_QUOTE_EXPIRED',
          },
          { status: 422 }
        );
      }
      if (errMsg.includes('SHIPPING_QUOTE_OWNER_MISMATCH')) {
        return NextResponse.json(
          {
            error: 'La cotización de envío corresponde a otra cuenta de cliente.',
            code: 'SHIPPING_QUOTE_OWNER_MISMATCH',
          },
          { status: 403 }
        );
      }
      if (errMsg.includes('SHIPPING_QUOTE_')) {
        return NextResponse.json(
          {
            error: 'La cotización de envío no es válida para este pedido. Vuelve a cotizar el envío.',
            code: 'SHIPPING_QUOTE_INVALID',
          },
          { status: 422 }
        );
      }
      return NextResponse.json(
        { error: 'No se pudo registrar el pedido en la base de datos.' },
        { status: 500 }
      );
    }

    // 5. Insertar snapshots históricos inmutables de artículos
    const itemsToInsert = resolvedItems.map((item) => ({
      ...item,
      order_id: insertedOrder.id,
    }));

    const { error: itemsErr } = await supabase
      .from('order_items')
      .insert(itemsToInsert);

    if (itemsErr) {
      return NextResponse.json(
        { error: 'El pedido se creó pero falló el registro de artículos históricos.' },
        { status: 500 }
      );
    }

    // 6. Insertar snapshot financiero inicial (separando ingreso de prenda, flete proveedor y flete courier)
    const profit = calculateOrderSnapshotProfit({
      grossItemsIncome: subtotalItems,
      shippingFeeCollected: shippingFeeCharged,
      directGarmentCost: totalGarmentCost,
      directPrintCost: totalPrintCost,
      packagingLabelsCost: totalPackagingCost,
      supplierFreightAllocated: totalSupplierFreight,
      designLaborCost: totalDesignLabor,
      shippingActualCost: 0,
    });

    await supabase.from('order_financial_snapshots').insert({
      order_id: insertedOrder.id,
      gross_items_income: subtotalItems,
      shipping_fee_collected: shippingFeeCharged,
      direct_garment_cost: Math.round(totalGarmentCost * 100) / 100,
      direct_print_cost: Math.round(totalPrintCost * 100) / 100,
      packaging_labels_cost: Math.round(totalPackagingCost * 100) / 100,
      supplier_freight_allocated: Math.round(totalSupplierFreight * 100) / 100,
      design_labor_cost: Math.round(totalDesignLabor * 100) / 100,
      shipping_actual_cost: 0,
      net_profit: profit.netProfit,
    });

    // 7. La cotización ya fue marcada ACCEPTED atómicamente por el trigger M3 (consume_order_shipping_quote).
    // Registrar evento inicial de seguimiento y auditoría.
    await supabase.from('order_tracking_events').insert({
      order_id: insertedOrder.id,
      status: 'PENDING_PAYMENT',
      description: 'Pedido recibido. Pendiente de transferencia bancaria y verificación manual.',
      source: 'SYSTEM',
    });

    await supabase.from('audit_logs').insert({
      action: orderSource === 'REGISTERED' ? 'ORDER_CREATED_REGISTERED' : 'ORDER_CREATED_GUEST',
      table_affected: 'orders',
      record_id: insertedOrder.id,
      new_state: {
        order_number: insertedOrder.order_number,
        status: 'PENDING_PAYMENT',
        subtotal_items: subtotalItems,
        shipping_fee_charged: shippingFeeCharged,
        shipping_quote_id: verifiedQuoteId,
        total_amount: totalAmount,
      },
    });

    return NextResponse.json(
      {
        orderId: insertedOrder.id,
        orderNumber: insertedOrder.order_number,
        status: insertedOrder.status,
        subtotalItems: insertedOrder.subtotal_items,
        shippingFeeCharged: insertedOrder.shipping_fee_charged,
        totalAmount: insertedOrder.total_amount,
        trackingToken, // Se entrega UNA SOLA VEZ al cliente; nunca se guarda en texto plano
        bankTransfer: getBankTransferInstructions(),
      },
      { status: 201 }
    );
  } catch {
    if (idempotencyKey) recentIdempotencyKeys.delete(idempotencyKey);
    return NextResponse.json(
      { error: 'Error de conexión con la base de datos al procesar el pedido.' },
      { status: 503 }
    );
  }
}
