'use client';

import React, { useState, useEffect, useRef, type FormEvent } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  ShoppingBag,
  Truck,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  Upload,
  Copy,
  MessageCircle,
  ArrowLeft,
} from 'lucide-react';
import { useCart } from '@/components/CartContext';
import type { CarrierRateOption, ShippingQuoteResult } from '@/lib/shipping/sendifico';

type QuoteResponse = ShippingQuoteResult;

interface CreatedOrderResponse {
  orderId: string;
  orderNumber: string;
  status: string;
  subtotalItems: number;
  shippingFeeCharged: number;
  totalAmount: number;
  trackingToken: string;
  bankTransfer: {
    bank: string;
    accountType?: string | null;
    accountNumber?: string | null;
    accountHolder?: string | null;
    accountId?: string | null;
    configured?: boolean;
    note: string;
  };
}

export default function CheckoutClient() {
  const { items, hydrated, totalItems, subtotalDisplay, clearCart } = useCart();
  const quoteRequestIdRef = useRef(0);

  // Datos del cliente invitado
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerIdCard, setCustomerIdCard] = useState('');
  const [province, setProvince] = useState('');
  const [city, setCity] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [shippingReference, setShippingReference] = useState('');
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);

  useEffect(() => {
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return;
    fetch('/api/account/profile')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data?.customer) return;
        setSignedInEmail(data.customer.email || null);
        if (data.customer.full_name) setCustomerName((prev) => prev || data.customer.full_name);
        if (data.customer.email) setCustomerEmail((prev) => prev || data.customer.email);
        if (data.customer.phone) setCustomerPhone((prev) => prev || data.customer.phone);
      })
      .catch(() => {});
  }, []);

  // Cotización Sendifico
  const [parishes, setParishes] = useState<{ id: string; name: string }[]>([]);
  const [parish, setParish] = useState('');
  const [quoting, setQuoting] = useState(false);
  const [quoteResult, setQuoteResult] = useState<QuoteResponse | null>(null);
  const [selectedCarrier, setSelectedCarrier] = useState<CarrierRateOption | null>(null);

  // Invalida automáticamente cualquier cotización previa si cambia provincia, ciudad o cantidad de prendas
  useEffect(() => {
    setParishes([]);
    setParish('');
    invalidateShippingQuote();
  }, [province, city, totalItems]);

  // Pedido creado + llave de idempotencia anti-duplicados
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() =>
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : ''
  );
  const [submitting, setSubmitting] = useState(false);
  const [orderError, setOrderError] = useState('');
  const [createdOrder, setCreatedOrder] = useState<CreatedOrderResponse | null>(null);
  const [copyStatus, setCopyStatus] = useState('');

  // Subida de comprobante
  const [voucherFile, setVoucherFile] = useState<File | null>(null);
  const [voucherRef, setVoucherRef] = useState('');
  const [uploadingVoucher, setUploadingVoucher] = useState(false);
  const [voucherMessage, setVoucherMessage] = useState('');
  const [voucherError, setVoucherError] = useState('');

  const shippingCostDisplay = selectedCarrier ? selectedCarrier.rateUsd : null;
  const totalDisplay =
    shippingCostDisplay !== null
      ? Math.round((subtotalDisplay + shippingCostDisplay) * 100) / 100
      : null;

  function invalidateShippingQuote() {
    quoteRequestIdRef.current += 1;
    setQuoteResult(null);
    setSelectedCarrier(null);
    setQuoting(false);
    setOrderError('');
  }

  async function handleQuoteShipping() {
    setQuoteResult(null);
    setSelectedCarrier(null);
    setOrderError('');

    if (!province.trim() || !city.trim()) {
      setOrderError('Escribe la provincia y la ciudad para consultar el envío.');
      return;
    }

    const requestId = ++quoteRequestIdRef.current;
    setQuoting(true);

    try {
      const res = await fetch('/api/shipping/quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          province: province.trim(),
          city: city.trim(),
          territoryBaseId: parish || undefined,
          streetAddress: shippingAddress.trim() || `${city.trim()}, ${province.trim()}`,
          totalGarments: Math.max(1, totalItems),
        }),
      });
      const data = (await res.json()) as QuoteResponse & { error?: string };
      if (requestId !== quoteRequestIdRef.current) return;
      if (!res.ok) {
        setOrderError(data.error || 'No se pudo cotizar el envío.');
        return;
      }
      if (data.status === 'SELECT_TERRITORY') {
        setParishes(data.territories ?? []);
        setParish('');
        requestAnimationFrame(() => {
          if (requestId === quoteRequestIdRef.current) document.getElementById('shipping-parish')?.focus();
        });
        return;
      }
      setQuoteResult(data);
      if (data.status === 'QUOTED' && data.rates.length > 0) {
        setSelectedCarrier(data.rates[0]);
      }
    } catch {
      if (requestId === quoteRequestIdRef.current) {
        setOrderError('Error de red al consultar tarifas de envío.');
      }
    } finally {
      if (requestId === quoteRequestIdRef.current) setQuoting(false);
    }
  }

  useEffect(() => {
    if (orderError) document.getElementById('order-error')?.focus();
  }, [orderError]);

  async function handleCreateOrder(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setOrderError('');

    if (!selectedCarrier?.quoteId) {
      setOrderError(
        'Consulta el envío y selecciona una tarifa antes de confirmar tu pedido.'
      );
      return;
    }

    setSubmitting(true);

    try {
      const requestIdemKey =
        idempotencyKey ||
        (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : undefined);
      if (requestIdemKey && !idempotencyKey) setIdempotencyKey(requestIdemKey);

      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(requestIdemKey ? { 'Idempotency-Key': requestIdemKey } : {}),
        },
        body: JSON.stringify({
          customerName,
          customerEmail,
          customerPhone,
          customerIdCard,
          province,
          city,
          shippingAddress,
          shippingReference,
          shippingQuoteId: selectedCarrier.quoteId,
          selectedCarrierName: selectedCarrier.carrierName,
          idempotencyKey: requestIdemKey,
          items: items.map((i) => ({
            designSlug: i.designSlug,
            garment: i.garment,
            size: i.size,
            color: i.color,
            quantity: i.quantity,
          })),
        }),
      });

      const data = (await res.json()) as CreatedOrderResponse & { error?: string; code?: string };
      if (!res.ok) {
        if (data.code?.startsWith('SHIPPING_QUOTE_')) invalidateShippingQuote();
        setOrderError(data.error || 'No se pudo crear el pedido.');
        // Si falló por validación/cobertura (no por duplicado), regenerar llave para permitir reintento tras corregir
        if (res.status !== 409 && typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
          setIdempotencyKey(crypto.randomUUID());
        }
        return;
      }

      setCreatedOrder(data);
      clearCart();
    } catch {
      setOrderError('Error de conexión al crear el pedido.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUploadVoucher(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!createdOrder || !voucherFile) return;

    setUploadingVoucher(true);
    setVoucherError('');
    setVoucherMessage('');

    try {
      const formData = new FormData();
      formData.append('orderNumber', createdOrder.orderNumber);
      formData.append('trackingToken', createdOrder.trackingToken);
      formData.append('transactionReference', voucherRef);
      formData.append('amountDeclared', String(createdOrder.totalAmount));
      formData.append('file', voucherFile);

      const res = await fetch('/api/payments/voucher', {
        method: 'POST',
        body: formData,
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setVoucherError(data.error || 'No se pudo subir el comprobante.');
        return;
      }
      setVoucherMessage(
        data.message ||
          'Comprobante recibido. Queda pendiente de aprobación manual del propietario.'
      );
      setVoucherFile(null);
      setVoucherRef('');
    } catch {
      setVoucherError('Error de red al subir el comprobante.');
    } finally {
      setUploadingVoucher(false);
    }
  }

  // Vista post-creación del pedido: token único + instrucciones transferencia + subida de comprobante
  if (createdOrder) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-8">
        <div className="bg-[#121212] border border-[#262626] rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex items-center gap-3 text-emerald-400">
            <CheckCircle2 className="w-7 h-7 flex-shrink-0" />
            <div>
              <p className="text-caption font-mono uppercase tracking-widest text-distort-red-text font-bold">
                PEDIDO REGISTRADO · PENDIENTE DE PAGO
              </p>
              <h1 className="text-2xl font-black text-white uppercase">
                Pedido #{createdOrder.orderNumber}
              </h1>
            </div>
          </div>

          {/* Token privado de rastreo (mostrado una sola vez) */}
          <div className="p-4 bg-[#1a0d0d] border border-[#4a1818] rounded-xl space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-distort-red-text">
              Guarda tu código privado de rastreo (se muestra una sola vez)
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <code className="flex-1 min-w-32 select-all break-all bg-black px-3 py-2 rounded border border-[#333] text-xs font-mono text-white">
                {createdOrder.trackingToken}
              </code>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(createdOrder.trackingToken);
                    setCopyStatus('Código copiado');
                  } catch {
                    setCopyStatus('Selecciona el código y cópialo manualmente.');
                  }
                }}
                className="inline-flex min-h-11 items-center gap-1.5 px-3 py-2 bg-[#222] hover:bg-[#333] text-xs font-mono text-white rounded"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copiar</span>
              </button>
            </div>
            <p className="text-caption text-gray-400">
              <span role="status" className="block">{copyStatus}</span>
              Lo necesitarás junto con el número de pedido para consultar el estado en{' '}
              <Link href="/rastreo" className="text-distort-red-text underline">
                /rastreo
              </Link>
              .
            </p>
          </div>

          {/* Resumen de importes */}
          <div className="bg-[#0c0c0c] border border-[#222] rounded-xl p-4 space-y-2 text-xs font-mono">
            <div className="flex justify-between">
              <span className="text-gray-400">Subtotal prendas:</span>
              <span className="text-white">${Number(createdOrder.subtotalItems).toFixed(2)} USD</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">Costo de envío:</span>
              <span className="text-white">${Number(createdOrder.shippingFeeCharged).toFixed(2)} USD</span>
            </div>
            <div className="flex justify-between border-t border-[#222] pt-2 text-sm font-black">
              <span className="text-white">Total a transferir ({createdOrder.bankTransfer.bank}):</span>
              <span className="text-distort-red-text">${Number(createdOrder.totalAmount).toFixed(2)} USD</span>
            </div>
          </div>

          {/* Instrucciones de Transferencia Bancaria */}
          <div className="bg-[#0e0e0e] border border-[#282828] rounded-xl p-4 space-y-2 text-xs">
            <p className="font-mono text-caption uppercase tracking-wider text-distort-red-text font-bold">
              Instrucciones de transferencia bancaria
            </p>
            <p className="text-gray-300 leading-relaxed">{createdOrder.bankTransfer.note}</p>
            {createdOrder.bankTransfer.configured && (
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 font-mono text-caption border-t border-[#222]">
                <div>
                  <dt className="text-gray-500">Banco</dt>
                  <dd className="text-white font-bold">{createdOrder.bankTransfer.bank}</dd>
                </div>
                {createdOrder.bankTransfer.accountType && (
                  <div>
                    <dt className="text-gray-500">Tipo de cuenta</dt>
                    <dd className="text-white font-bold">{createdOrder.bankTransfer.accountType}</dd>
                  </div>
                )}
                {createdOrder.bankTransfer.accountNumber && (
                  <div>
                    <dt className="text-gray-500">Número de cuenta</dt>
                    <dd className="text-white font-bold">{createdOrder.bankTransfer.accountNumber}</dd>
                  </div>
                )}
                {createdOrder.bankTransfer.accountHolder && (
                  <div>
                    <dt className="text-gray-500">Titular</dt>
                    <dd className="text-white font-bold">{createdOrder.bankTransfer.accountHolder}</dd>
                  </div>
                )}
                {createdOrder.bankTransfer.accountId && (
                  <div>
                    <dt className="text-gray-500">Cédula / RUC</dt>
                    <dd className="text-white font-bold">{createdOrder.bankTransfer.accountId}</dd>
                  </div>
                )}
              </dl>
            )}
          </div>

          {/* Formulario de subida segura de comprobante */}
          <form onSubmit={handleUploadVoucher} className="space-y-4 border-t border-[#222] pt-6">
            <div className="flex items-center gap-2 text-white">
              <Upload className="w-4 h-4 text-distort-red-text" />
              <h2 className="text-sm font-black uppercase tracking-wider">
                Subir comprobante bancario (máx. 5 MB · JPG, PNG, WEBP o PDF)
              </h2>
            </div>
            <p className="text-xs text-gray-400">
              Subir el comprobante no aprueba automáticamente el pago. Tu pedido pasará a producción
              únicamente tras la verificación manual del propietario.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1.5">
                <span className="checkout-field-label">
                  Referencia de transferencia (opcional)
                </span>
                <input
                  type="text"
                  value={voucherRef}
                  onChange={(e) => setVoucherRef(e.target.value)}
                  placeholder="Ej. 004591823"
                  className="w-full px-3 py-2.5 bg-[#0e0e0e] border border-[#2b2b2b] rounded-lg text-xs text-white focus:outline-none focus:border-distort-red"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="checkout-field-label">
                  Archivo de comprobante *
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  required
                  onChange={(e) => setVoucherFile(e.target.files?.[0] || null)}
                  className="w-full px-3 py-2 bg-[#0e0e0e] border border-[#2b2b2b] rounded-lg text-xs text-gray-300"
                />
              </label>
            </div>

            {voucherError && (
              <p role="alert" className="text-xs text-red-300 bg-red-950/30 border border-red-900/60 rounded-lg p-3">
                {voucherError}
              </p>
            )}
            {voucherMessage && (
              <p role="status" className="text-xs text-emerald-300 bg-emerald-950/30 border border-emerald-900/60 rounded-lg p-3">
                {voucherMessage}
              </p>
            )}

            <button
              type="submit"
              disabled={uploadingVoucher || !voucherFile}
              className="px-6 py-3 bg-distort-red hover:bg-distort-red-hover disabled:opacity-50 text-white text-xs font-black uppercase tracking-widest rounded-lg transition-colors"
            >
              {uploadingVoucher ? 'Subiendo comprobante...' : 'Enviar comprobante para revisión'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#222] pb-6">
        <div>
          <Link
            href="/catalogo"
            className="inline-flex min-h-11 items-center gap-2 text-sm text-gray-400 hover:text-distort-red-text mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Seguir explorando</span>
          </Link>
          <h1 className="text-2xl sm:text-4xl font-black uppercase tracking-tight text-white">
            {signedInEmail ? 'Finalizar compra' : 'Compra como invitado'}
          </h1>
          <p className="text-xs text-gray-400 mt-1">
            {signedInEmail ? (
              <>
                Comprando con tu cuenta <strong className="text-white">{signedInEmail}</strong>. Tu pedido aparecerá en{' '}
                <Link href="/cuenta" className="text-distort-red-text underline">Mi Cuenta</Link>.
              </>
            ) : (
              <>
                {process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ? <>Puedes comprar sin cuenta o{' '}
                <Link href="/cuenta/login" className="text-distort-red-text underline">iniciar sesión</Link>{' '}
                para guardar tu historial.</> : 'Puedes comprar sin crear una cuenta.'}
              </>
            )}
          </p>
        </div>
      </div>

      {!hydrated ? <p role="status">Cargando carrito…</p> : items.length === 0 ? (
        <div className="bg-[#121212] border border-[#262626] rounded-2xl p-12 text-center space-y-4">
          <ShoppingBag className="w-10 h-10 text-gray-600 mx-auto" />
          <p className="text-sm text-gray-400">No tienes prendas en tu carrito.</p>
          <Link
            href="/catalogo"
            className="inline-flex items-center gap-2 px-6 py-3 bg-distort-red hover:bg-distort-red-hover text-white text-xs font-bold uppercase tracking-wider rounded-lg"
          >
            Ver catálogo
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Columna izquierda: Datos de envío + Cotización Sendifico */}
          <form id="guest-order" onSubmit={handleCreateOrder} className="min-w-0 lg:col-span-7 space-y-6">
            {/* Datos de contacto */}
            <div className="bg-[#121212] border border-[#262626] rounded-2xl p-6 space-y-4">
              <h2 className="text-sm font-black uppercase tracking-wider text-white">
                1. Datos de contacto
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1.5">
                  <span className="checkout-field-label">Nombre completo *</span>
                  <input
                    type="text"
                    required
                    autoComplete="name"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Ej. Ana Torres"
                    className="w-full px-3.5 py-2.5 bg-[#0e0e0e] border border-[#2b2b2b] rounded-lg text-sm text-white focus:outline-none focus:border-distort-red"
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="checkout-field-label">Correo electrónico *</span>
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="correo@ejemplo.com"
                    className="w-full px-3.5 py-2.5 bg-[#0e0e0e] border border-[#2b2b2b] rounded-lg text-sm text-white focus:outline-none focus:border-distort-red"
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="checkout-field-label">Teléfono / WhatsApp *</span>
                  <input
                    type="tel"
                    required
                    autoComplete="tel"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="0999999999"
                    className="w-full px-3.5 py-2.5 bg-[#0e0e0e] border border-[#2b2b2b] rounded-lg text-sm text-white focus:outline-none focus:border-distort-red"
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="checkout-field-label">
                    Cédula / RUC (opcional, solo si el courier lo requiere)
                  </span>
                  <input
                    type="text"
                    value={customerIdCard}
                    onChange={(e) => setCustomerIdCard(e.target.value)}
                    placeholder="10 o 13 dígitos"
                    className="w-full px-3.5 py-2.5 bg-[#0e0e0e] border border-[#2b2b2b] rounded-lg text-sm text-white focus:outline-none focus:border-distort-red"
                  />
                </label>
              </div>
            </div>

            {/* Dirección y cálculo de envío */}
            <div className="bg-[#121212] border border-[#262626] rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
                  <Truck className="w-4 h-4 text-distort-red-text" />
                  <span>2. Dirección y cálculo de envío</span>
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1.5">
                  <span className="checkout-field-label">Provincia *</span>
                  <input
                    type="text"
                    required
                    id="shipping-province"
                    value={province}
                    onChange={(e) => {
                      setProvince(e.target.value);
                      invalidateShippingQuote();
                    }}
                    placeholder="Ej. Pichincha"
                    autoComplete="address-level1"
                    className="w-full min-h-12 px-3.5 py-2.5 bg-[#0e0e0e] border border-[#2b2b2b] rounded-lg text-base text-white focus:outline-none focus:border-distort-red"
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="checkout-field-label">Cantón *</span>
                  <input
                    type="text"
                    required
                    id="shipping-city"
                    value={city}
                    onChange={(e) => {
                      setCity(e.target.value);
                      invalidateShippingQuote();
                    }}
                    placeholder="Ej. Quito"
                    autoComplete="address-level2"
                    className="w-full min-h-12 px-3.5 py-2.5 bg-[#0e0e0e] border border-[#2b2b2b] rounded-lg text-base text-white focus:outline-none focus:border-distort-red"
                  />
                </label>
              </div>

              {parishes.length > 0 && (
                <label className="block space-y-1.5">
                  <span className="checkout-field-label">Parroquia *</span>
                  <select id="shipping-parish" required value={parish} onChange={e => {
                    setParish(e.target.value);
                    invalidateShippingQuote();
                  }} className="w-full min-h-12 px-3.5 bg-[#0e0e0e] border border-[#2b2b2b] rounded-lg text-white">
                    <option value="">Selecciona la parroquia de entrega</option>
                    {parishes.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                </label>
              )}

              <label className="block space-y-1.5">
                <span className="checkout-field-label">Dirección exacta *</span>
                <input
                  type="text"
                  required
                  autoComplete="street-address"
                  value={shippingAddress}
                  onChange={(e) => {
                    setShippingAddress(e.target.value);
                    invalidateShippingQuote();
                  }}
                  placeholder="Calle principal, número y calle secundaria"
                  className="w-full px-3.5 py-2.5 bg-[#0e0e0e] border border-[#2b2b2b] rounded-lg text-sm text-white focus:outline-none focus:border-distort-red"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="checkout-field-label">Referencia (opcional)</span>
                <input
                  type="text"
                  value={shippingReference}
                  onChange={(e) => setShippingReference(e.target.value)}
                  placeholder="Ej. Frente al parque, casa color blanco"
                  className="w-full px-3.5 py-2.5 bg-[#0e0e0e] border border-[#2b2b2b] rounded-lg text-sm text-white focus:outline-none focus:border-distort-red"
                />
              </label>

              <button
                type="button"
                id="shipping-quote"
                onClick={handleQuoteShipping}
                disabled={quoting || (parishes.length > 0 && !parish) || !province.trim() || !city.trim()}
                className="min-h-11 px-5 py-2.5 bg-[#1d1d1d] hover:bg-[#282828] disabled:cursor-not-allowed disabled:opacity-55 border border-[#333] text-white text-xs font-bold uppercase tracking-wider rounded-lg transition-colors"
              >
                {quoting ? 'Consultando tarifas...' : 'Consultar cobertura y tarifa de envío'}
              </button>
              <p className="checkout-help">{parishes.length > 0 && !parish
                ? 'Selecciona la parroquia de entrega para consultar la tarifa.'
                : 'La tarifa depende del destino y la cantidad de prendas.'}</p>

              <p role="status" className="sr-only">{quoting ? 'Consultando tarifas' : quoteResult?.status === 'QUOTED' ? 'Tarifas disponibles' : quoteResult?.message}</p>
              {quoteResult && (
                <div className="space-y-3 pt-2">
                  {quoteResult.status === 'QUOTED' && quoteResult.rates.length > 0 ? (
                    <div className="space-y-2">
                      <p className="text-xs font-mono text-gray-400">
                        Selecciona el transportista:
                      </p>
                      {quoteResult.rates.map((rate) => {
                        const active =
                          selectedCarrier?.carrierCode === rate.carrierCode &&
                          selectedCarrier?.serviceName === rate.serviceName;
                        return (
                          <button
                            key={`${rate.carrierCode}-${rate.serviceName}`}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setSelectedCarrier(rate)}
                            className={`w-full flex items-center justify-between p-3.5 rounded-xl border text-left transition-colors ${
                              active
                                ? 'border-distort-red bg-[#1c0c0c] text-white'
                                : 'border-[#262626] bg-[#0e0e0e] text-gray-300 hover:border-gray-500'
                            }`}
                          >
                            <div>
                              <span className="text-xs font-bold block">{rate.carrierName}</span>
                              <span className="text-caption font-mono text-gray-400">
                                {rate.serviceName} · {rate.estimatedDays === 0 ? 'Entrega en el día' : 'Est. ' + rate.estimatedDays + ' día(s) hábiles'}
                              </span>
                            </div>
                            <span className="text-sm font-mono font-black text-distort-red-text">
                              ${rate.rateUsd.toFixed(2)} USD
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="p-4 bg-[#1a120a] border border-amber-900/60 rounded-xl space-y-3">
                      <div className="flex items-start gap-2.5 text-xs text-amber-200">
                        <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5 text-amber-400" />
                        <p>{quoteResult.message}</p>
                      </div>
                      {quoteResult.whatsappFallbackUrl && <a
                        href={quoteResult.whatsappFallbackUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 min-h-11 text-white text-xs font-bold rounded-lg transition-colors"
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span>Coordinar envío por WhatsApp</span>
                      </a>}
                    </div>
                  )}
                </div>
              )}
            </div>

            {orderError && (
              <div
                id="order-error" tabIndex={-1} role="alert"
                className="p-4 bg-red-950/30 border border-red-900/70 rounded-xl text-xs text-red-300 flex items-start gap-2.5"
              >
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <span>{orderError}</span>
              </div>
            )}

          </form>

          {/* Columna derecha: Resumen */}
          <aside className="checkout-summary min-w-0 lg:col-span-5 bg-[#121212] border border-[#262626] rounded-2xl p-4 sm:p-6 space-y-5">
            <h2 className="text-sm font-black uppercase tracking-wider text-white">
              Resumen del pedido ({totalItems} {totalItems === 1 ? 'prenda' : 'prendas'})
            </h2>

            <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
              {items.map((item) => (
                <div
                  key={item.key}
                  className="flex items-center gap-3 pb-3 border-b border-[#202020]"
                >
                  <div className="relative w-14 h-14 bg-background rounded border border-[#262626] flex-shrink-0 overflow-hidden">
                    <Image
                      src={item.image}
                      alt={item.designTitle}
                      fill
                      sizes="56px"
                      className="object-contain p-1"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-white break-words">{item.designTitle}</p>
                    <p className="text-caption font-mono text-gray-400">
                      {item.quantity}x {item.garmentName} · {item.size} · {item.color}
                    </p>
                  </div>
                  <span className="text-xs font-mono font-bold text-white">
                    ${(item.unitPriceDisplay * item.quantity).toFixed(2)}
                  </span>
                </div>
              ))}
            </div>

            <div className="checkout-totals space-y-2 text-sm pt-2" aria-live="polite">
              <div className="flex justify-between">
                <span className="text-gray-400">Subtotal prendas:</span>
                <span className="text-white">${subtotalDisplay.toFixed(2)} USD</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">Envío{selectedCarrier && ` (${selectedCarrier.carrierName})`}:</span>
                <span className="text-white">
                  {shippingCostDisplay !== null
                    ? `$${shippingCostDisplay.toFixed(2)} USD`
                    : 'Por calcular'}
                </span>
              </div>
              <div className="flex justify-between border-t border-[#262626] pt-3 text-base font-black">
                <span className="text-white">Total estimado:</span>
                <span className="text-distort-red-text">
                  {totalDisplay !== null
                    ? `$${totalDisplay.toFixed(2)} USD`
                    : `$${subtotalDisplay.toFixed(2)} + envío`}
                </span>
              </div>
            </div>

            <div className="p-3.5 bg-[#0c0c0c] border border-[#222] rounded-xl space-y-1.5 text-caption text-gray-400">
              <p className="flex items-center gap-1.5 text-gray-300 font-semibold">
                <ShieldCheck className="w-3.5 h-3.5 text-distort-red-text" />
                <span>Pago por transferencia bancaria</span>
              </p>
              <p>
                Pagas prendas y envío juntos mediante transferencia a Banco Pichincha. La producción comienza cuando confirmamos el pago.
              </p>
            </div>
            <button
              type={selectedCarrier?.quoteId ? 'submit' : 'button'}
              form="guest-order"
              onClick={() => {
                if (selectedCarrier?.quoteId) return;
                const target = !province.trim() ? 'shipping-province' : !city.trim() ? 'shipping-city'
                  : parishes.length && !parish ? 'shipping-parish' : 'shipping-quote';
                document.getElementById(target)?.focus();
              }}
              disabled={submitting || quoting}
              className="button button--primary w-full disabled:opacity-60"
            >
              {submitting
                ? 'Validando precios y creando pedido...'
                : !selectedCarrier?.quoteId
                  ? 'Ir a opciones de envío'
                  : 'Confirmar pedido'}
            </button>
          </aside>
        </div>
      )}
    </div>
  );
}
