import 'server-only';
import { z } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Capa de servicio logística para Sendifico (Ecuador).
 * Documentación oficial: https://developers.sendifico.com
 *
 * REGLAS OBLIGATORIAS:
 * - Nunca inventar tarifas ni simular respuestas exitosas si faltan credenciales o cobertura.
 * - Evitar guías duplicadas verificando `public.shipments` antes de emitir una guía.
 * - Solo permitir emisión de guía cuando el pedido tenga pago verificado (`PAYMENT_VERIFIED` o posterior).
 */

export interface ShippingPackageInput {
  totalGarments: number;
  weightKg: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
}

export interface ShippingDestinationInput {
  province: string;
  city: string;
  streetAddress: string;
  territoryBaseId?: string;
  postalCode?: string;
}

export interface CarrierRateOption {
  quotationId: number;
  quoteId?: string;
  expiresAt?: string;
  carrierCode: string;
  carrierName: string;
  serviceName: string;
  rateUsd: number;
  estimatedDays: number;
  currency: 'USD';
}

export interface ShippingQuoteResult {
  territories?: { id: string; name: string }[];
  destination?: { id: string; name: string };
  status: 'SELECT_TERRITORY' | 'QUOTED' | 'NO_COVERAGE' | 'NOT_CONFIGURED' | 'PROVIDER_ERROR';
  provider: 'SENDIFICO';
  rates: CarrierRateOption[];
  message: string;
  whatsappFallbackUrl: string;
}

const WHATSAPP_NUMBER = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || '';

export function buildWhatsappLogisticsUrl(contextText: string): string {
  const cleanPhone = WHATSAPP_NUMBER.replace(/[^\d]/g, '');
  const encoded = encodeURIComponent(contextText);
  return cleanPhone
    ? `https://wa.me/${cleanPhone}?text=${encoded}`
    : '';
}

export function estimatePackageDimensions(totalGarments: number): ShippingPackageInput {
  const qty = Math.max(1, totalGarments);
  return {
    totalGarments: qty,
    // Sendifico EC rechazó paquetes de 0,45 y 0,5 kg. Usamos 1 kg como mínimo estimado.
    weightKg: Math.max(1, Math.round(qty * 45) / 100),
    lengthCm: 32,
    widthCm: 26,
    heightCm: Math.min(40, 6 + qty * 4),
  };
}


const base = 'https://api.sendifico.com/api/public';
const id = z.number().int().positive().safe();
const territory = z.object({
  territoryBaseId: z.string().min(1),
  territory1Name: z.string(),
  territory2Name: z.string(),
  territory3Name: z.string(),
});
const rate = z.object({
  quotationId: id,
  available: z.literal(true),
  currency: z.literal('USD'),
  priceTotal: z.number().positive().finite(),
  carrierToken: z.string().min(1),
  estimateDays: z.number().int().nonnegative(),
});

export function isSendificoConfigured() {
  return !!process.env.SENDIFICO_API_KEY?.trim() &&
    id.safeParse(Number(process.env.SENDIFICO_SENDER_ADDRESS_ID)).success;
}

class ProviderError extends Error {
  constructor(readonly status: number) { super('Sendifico HTTP ' + status); }
}

async function request(path: string, body?: unknown) {
  const key = process.env.SENDIFICO_API_KEY?.trim();
  if (!key) throw new Error('Falta la clave de Sendifico');
  const response = await fetch(base + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      'x-api-key': key,
      'x-sendifico-api-version': '2026-01-01',
      'x-sendifico-country': 'EC',
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new ProviderError(response.status);
  return z.object({ payload: z.unknown() }).parse(await response.json()).payload;
}

function cached<T>(load: () => Promise<T>, ttl: number) {
  let entry: { expires: number; value: Promise<T> } | undefined;
  return () => {
    if (!entry || entry.expires <= Date.now()) {
      const value = load();
      entry = { expires: Date.now() + ttl, value };
      value.catch(() => { if (entry?.value === value) entry = undefined; });
    }
    return entry.value;
  };
}

const territories = cached(async () =>
  z.object({ data: territory.array() }).parse(await request('/territory')).data, 86400000);

const sender = cached(async () => {
  const senderId = Number(process.env.SENDIFICO_SENDER_ADDRESS_ID);
  const schema = z.object({
    pageCount: z.number().int(),
    data: z.array(z.object({
      addressId: id, addressType: z.string(), country: z.string(), territoryBaseId: z.string(),
    })),
  });
  for (let page = 1; ; page++) {
    const list = schema.parse(await request('/address?page=' + page));
    const origin = list.data.find(a => a.addressId === senderId && a.addressType === 'sender' && a.country === 'EC');
    if (origin) return { territoryBaseId: origin.territoryBaseId, country: 'EC' };
    if (page >= list.pageCount) throw new Error('Remitente no encontrado');
  }
}, 3600000);

function parcel(pkg: ShippingPackageInput) {
  return { weight: pkg.weightKg, length: pkg.lengthCm, width: pkg.widthCm, height: pkg.heightCm };
}

function normalize(value: string) {
  return value.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export async function quoteShippingWithSendifico(
  dest: ShippingDestinationInput, pkg: ShippingPackageInput
): Promise<ShippingQuoteResult> {
  const fallback = {
    provider: 'SENDIFICO' as const, rates: [],
    whatsappFallbackUrl: buildWhatsappLogisticsUrl('Quiero consultar el envío a ' + dest.city + ', ' + dest.province),
  };
  if (!isSendificoConfigured()) return {
    ...fallback, status: 'NOT_CONFIGURED', message: 'La cotización automática aún no está disponible.',
  };
  try {
    const matches = (await territories())
      .filter(t => normalize(t.territory1Name) === normalize(dest.province) &&
        normalize(t.territory2Name) === normalize(dest.city))
      .map(t => ({ id: t.territoryBaseId, name: t.territory3Name }))
      .sort((a,b) => a.name.localeCompare(b.name, 'es'));
    if (!matches.length) return {
      ...fallback, status: 'NO_COVERAGE', message: 'Revisa el nombre de la provincia y del cantón.',
    };
    const destination = dest.territoryBaseId ? matches.find(t => t.id === dest.territoryBaseId)
      : matches.length === 1 ? matches[0] : undefined;
    if (!destination) return {
      ...fallback, status: 'SELECT_TERRITORY', territories: matches,
      message: 'Selecciona la parroquia de entrega para cotizar.',
    };
    const result = await request('/quotation', {
      senderAddress: await sender(),
      recipientAddress: { country: 'EC', territoryBaseId: destination.id },
      parcel: parcel(pkg), goodsCurrency: 'USD',
    });
    const rows = z.object({ data: z.array(z.object({ available: z.boolean() }).passthrough()) }).parse(result);
    const rates: CarrierRateOption[] = [];
    for (const row of rows.data) {
      if (!row.available) continue;
      const parsed = rate.safeParse(row);
      if (!parsed.success) continue;
      const r = parsed.data;
      rates.push({
        quotationId: r.quotationId,
        carrierCode: r.carrierToken,
        carrierName: r.carrierToken.replace(/^ec_/i, '').replaceAll('_', ' ').toUpperCase(),
        serviceName: 'Envío a domicilio', rateUsd: r.priceTotal, estimatedDays: r.estimateDays, currency: 'USD',
      });
    }
    if (!rates.length && rows.data.some(r => r.available)) throw new Error('Tarifas inválidas');
    return rates.length
      ? { ...fallback, status: 'QUOTED', destination, rates: rates.sort((a,b) => a.rateUsd - b.rateUsd), message: 'Tarifas disponibles.' }
      : { ...fallback, status: 'NO_COVERAGE', message: 'Sin tarifas disponibles para este destino.' };
  } catch {
    return { ...fallback, status: 'PROVIDER_ERROR', message: 'No pudimos consultar el envío. Inténtalo de nuevo.' };
  }
}


export async function createShipmentDraft(supabase: SupabaseClient, orderId: string) {
  if (!isSendificoConfigured()) return { status: 'NOT_CONFIGURED', message: 'Configura Sendifico.' };
  const { data: order } = await supabase.from('orders')
    .select('status, tracking_number, shipping_quote_id, customer_name, customer_phone, shipping_address, shipping_reference, order_items(quantity)')
    .eq('id', orderId).single();
  if (!order || !['PAYMENT_VERIFIED','IN_PRODUCTION','QUALITY_CHECK','PACKAGED'].includes(order.status)) {
    return { status: 'PAYMENT_REQUIRED', message: 'El pedido debe estar pagado y pendiente de despacho.' };
  }
  const [payment, existing, quote] = await Promise.all([
    supabase.from('payment_transactions').select('id').eq('order_id', orderId).eq('status','VERIFIED').limit(1).maybeSingle(),
    supabase.from('shipments').select('id').eq('order_id', orderId).maybeSingle(),
    supabase.from('shipping_quotes').select('request_payload, carrier_name').eq('id', order.shipping_quote_id).eq('order_id', orderId).single(),
  ]);
  if (existing.error || payment.error || quote.error) {
    return { status: 'PROVIDER_ERROR', message: 'No se pudo validar el pedido y su cotización.' };
  }
  if (existing.data || order.tracking_number) return { status: 'ALREADY_EXISTS', message: 'El pedido ya tiene un envío.' };
  if (!payment.data) return { status: 'PAYMENT_REQUIRED', message: 'Falta verificar el pago.' };
  const territoryBaseId = quote.data?.request_payload?.destination?.id;
  const qty = order.order_items.reduce((sum: number, row: {quantity: number}) => sum + row.quantity, 0);
  if (!territoryBaseId || qty !== quote.data?.request_payload?.totalGarments) {
    return { status: 'PROVIDER_ERROR', message: 'La cotización no corresponde al paquete o no incluye parroquia.' };
  }
  const digits = order.customer_phone.replace(/\D/g, '');
  const phone = '+' + (digits.startsWith('593') ? digits : '593' + digits.replace(/^0/, ''));
  if (!/^\+593[1-9]\d{7,8}$/.test(phone)) return { status: 'PROVIDER_ERROR', message: 'Revisa el teléfono del destinatario.' };
  try {
    const response = await request('/shipment', {
      senderAddressId: Number(process.env.SENDIFICO_SENDER_ADDRESS_ID),
      recipientAddress: {
        fullName: order.customer_name, phone, country: 'EC', territoryBaseId,
        streetLine1: order.shipping_address, reference: order.shipping_reference || undefined,
      },
      parcel: parcel(estimatePackageDimensions(qty)),
      contents: ['clothes'], goodsCurrency: 'USD', extId: orderId,
    });
    const draft = z.object({ shipmentId: id, isPaid: z.literal(false) }).parse(response);
    const providerShipmentId = String(draft.shipmentId);
    const { error } = await supabase.from('shipments').insert({
      order_id: orderId, courier_name: quote.data?.carrier_name, status: 'PENDING',
      provider_shipment_id: providerShipmentId,
    });
    if (error) return { status: 'PROVIDER_ERROR', providerShipmentId,
      message: 'Borrador ' + providerShipmentId + ' creado en Sendifico pero sin guardar localmente. Revisa antes de reintentar.' };
    return { status: 'DRAFT', providerShipmentId,
      message: 'Borrador ' + providerShipmentId + ' creado sin cargo. Revisa la tarifa y compra la guía en Sendifico.' };
  } catch (error) {
    return { status: 'PROVIDER_ERROR', message: error instanceof ProviderError && error.status === 409
      ? 'Sendifico ya tiene este pedido. Revisa el borrador en tu cuenta.'
      : 'No se pudo confirmar el borrador. Revisa Sendifico antes de reintentar.' };
  }
}

export async function querySendificoTracking(providerShipmentId: string) {
  if (!/^\d+$/.test(providerShipmentId)) throw new Error('ID inválido');
  const data = z.object({
    shipmentId: id, status: z.string(), trackingNumber: z.string().nullable(),
  }).parse(await request('/shipment/' + providerShipmentId));
  if (String(data.shipmentId) !== providerShipmentId) throw new Error('Envío incorrecto');
  return { status: 'OK', trackingNumber: data.trackingNumber, carrierStatus: data.status, events: [] };
}

export async function registerShippingIncident(
  supabase: SupabaseClient,
  input: {
    orderId: string;
    description: string;
    location?: string;
    markFailed?: boolean;
  }
): Promise<{ ok: boolean; error?: string }> {
  const { error: eventErr } = await supabase.from('order_tracking_events').insert({
    order_id: input.orderId,
    status: 'INCIDENT',
    description: input.description.trim(),
    location: input.location?.trim() || null,
    source: 'ADMIN_INCIDENT',
  });

  if (eventErr) {
    return { ok: false, error: 'No se pudo registrar la incidencia.' };
  }

  if (input.markFailed) {
    await supabase
      .from('shipments')
      .update({ status: 'FAILED', updated_at: new Date().toISOString() })
      .eq('order_id', input.orderId);
  }

  return { ok: true };
}
