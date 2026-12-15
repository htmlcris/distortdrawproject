'use client';

import React, { useState, type FormEvent } from 'react';
import {
  Search,
  ShieldCheck,
  Truck,
  Clock,
  AlertCircle,
  Package,
  Upload,
  CheckCircle2,
} from 'lucide-react';
import { ORDER_STATUS_LABELS, type OrderStatus } from '@/lib/order-status';

interface TrackingResponse {
  order: {
    orderNumber: string;
    status: string;
    subtotalItems: number;
    shippingFeeCharged: number;
    totalAmount: number;
    estimatedDeliveryDate: string | null;
    courierName: string | null;
    trackingNumber: string | null;
    createdAt: string;
    updatedAt: string;
  };
  items: Array<{
    id: string;
    artwork_title_snapshot: string;
    silhouette_snapshot: string | null;
    size_or_dimension_snapshot: string;
    quantity: number;
    unit_price_snapshot: number;
    total_item_price: number;
  }>;
  payments: Array<{
    id: string;
    status: string;
    voucher_upload_state: string;
    amount_declared: number;
    rejection_reason: string | null;
    created_at: string;
  }>;
  events: Array<{
    id: string;
    status: string;
    description: string | null;
    location: string | null;
    occurred_at: string;
  }>;
}

const PROGRESS_STAGES = [
  { key: 'RECEIVED', label: 'Pedido recibido' },
  { key: 'PENDING_PAYMENT', label: 'Pago pendiente' },
  { key: 'PAYMENT_VERIFIED', label: 'Pago confirmado' },
  { key: 'IN_PREPARATION', label: 'En preparación' },
  { key: 'SHIPPED', label: 'Enviado' },
  { key: 'DELIVERED', label: 'Entregado' },
] as const;

function getStageIndex(status: string): number {
  switch (status) {
    case 'PENDING_PAYMENT':
      return 1;
    case 'PAYMENT_VERIFIED':
      return 2;
    case 'IN_PRODUCTION':
    case 'QUALITY_CHECK':
    case 'PACKAGED':
      return 3;
    case 'SHIPPED':
      return 4;
    case 'DELIVERED':
      return 5;
    default:
      return -1; // CANCELLED / RETURNED
  }
}

export default function TrackingClient() {
  const [orderNumber, setOrderNumber] = useState('');
  const [trackingToken, setTrackingToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<TrackingResponse | null>(null);

  // Carga de comprobante directamente desde /rastreo si el pedido está en PENDING_PAYMENT
  const [voucherFile, setVoucherFile] = useState<File | null>(null);
  const [voucherRef, setVoucherRef] = useState('');
  const [uploadingVoucher, setUploadingVoucher] = useState(false);
  const [voucherError, setVoucherError] = useState('');
  const [voucherOk, setVoucherOk] = useState('');

  async function fetchOrderStatus() {
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/tracking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderNumber: orderNumber.trim(),
          trackingToken: trackingToken.trim(),
        }),
      });
      const data = (await res.json()) as TrackingResponse & { error?: string };
      if (!res.ok) {
        setResult(null);
        setError(data.error || 'No se encontró ningún pedido con los datos proporcionados.');
        return;
      }
      setResult(data);
    } catch {
      setError('No se pudo consultar el seguimiento en este momento.');
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setVoucherError('');
    setVoucherOk('');
    await fetchOrderStatus();
  }

  async function handleUploadVoucher(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!result || !voucherFile) return;

    setUploadingVoucher(true);
    setVoucherError('');
    setVoucherOk('');

    try {
      const fd = new FormData();
      fd.append('orderNumber', result.order.orderNumber);
      fd.append('trackingToken', trackingToken.trim());
      fd.append('transactionReference', voucherRef);
      fd.append('amountDeclared', String(result.order.totalAmount));
      fd.append('file', voucherFile);

      const res = await fetch('/api/payments/voucher', {
        method: 'POST',
        body: fd,
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setVoucherError(data.error || 'No se pudo subir el comprobante.');
        return;
      }

      setVoucherOk(
        data.message ||
          'Comprobante recibido. Queda pendiente de revisión manual por el propietario.'
      );
      setVoucherFile(null);
      setVoucherRef('');
      await fetchOrderStatus();
    } catch {
      setVoucherError('Error de red al subir el comprobante.');
    } finally {
      setUploadingVoucher(false);
    }
  }

  const stageIndex = result ? getStageIndex(result.order.status) : -1;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      <div className="border-b border-[#222222] pb-6 space-y-3">
        <div className="flex items-center gap-2 text-xs font-mono text-distort-red-text uppercase tracking-widest">
          <ShieldCheck className="w-4 h-4" />
          <span>Consulta Privada sin Cédula</span>
        </div>
        <h1 className="text-3xl sm:text-4xl font-black uppercase tracking-tight text-white">
          Rastreo de Pedido
        </h1>
        <p className="text-sm text-gray-400 max-w-2xl">
          Usa el número de pedido y el código privado que recibiste al confirmar tu compra.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-[#121212] border border-[#262626] rounded-2xl p-6 sm:p-8 space-y-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block space-y-1.5">
            <span className="text-caption font-mono uppercase text-gray-400">
              Número de pedido *
            </span>
            <input
              type="text"
              required
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value)}
              placeholder="Ej. DD-2026-A1B2C3"
              autoCapitalize="characters"
              spellCheck={false}
              className="w-full px-4 py-3 bg-[#0c0c0c] border border-[#2b2b2b] rounded-lg text-sm text-white font-mono focus:outline-none focus:border-distort-red"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-caption font-mono uppercase text-gray-400">
              Código privado (48 caracteres) *
            </span>
            <input
              type="password"
              required
              value={trackingToken}
              onChange={(e) => setTrackingToken(e.target.value)}
              placeholder="Pega tu código privado"
              autoComplete="off"
              spellCheck={false}
              className="w-full px-4 py-3 bg-[#0c0c0c] border border-[#2b2b2b] rounded-lg text-sm text-white font-mono focus:outline-none focus:border-distort-red"
            />
          </label>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-center gap-2.5 p-3.5 rounded-lg bg-red-950/30 border border-red-900/60 text-xs text-red-300"
          >
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-distort-red hover:bg-distort-red-hover disabled:opacity-50 text-white text-xs font-black uppercase tracking-widest rounded-lg transition-colors"
        >
          <Search className="w-4 h-4" />
          <span>{loading ? 'Consultando...' : 'Consultar estado'}</span>
        </button>
      </form>

      {result && (
        <div className="space-y-6">
          <div className="bg-[#121212] border border-[#262626] rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#222] pb-4">
              <div>
                <p className="text-caption font-mono text-gray-400 uppercase">Pedido</p>
                <h2 className="text-xl font-black text-white font-mono">
                  #{result.order.orderNumber}
                </h2>
              </div>
              <span className="px-3 py-1.5 rounded-lg bg-[#e50914]/15 border border-[#e50914]/40 text-xs font-mono font-bold text-distort-red-text uppercase">
                {ORDER_STATUS_LABELS[result.order.status as OrderStatus] || result.order.status}
              </span>
            </div>

            {/* Línea de progreso real de 6 estados */}
            {stageIndex >= 0 && (
              <ol className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-caption font-mono">
                {PROGRESS_STAGES.map((stage, idx) => {
                  const completed = idx <= stageIndex;
                  const current = idx === stageIndex;
                  return (
                    <li
                      key={stage.key}
                      className={`p-2.5 rounded-lg border flex items-center gap-1.5 ${
                        current
                          ? 'border-distort-red bg-[#1e0c0c] text-white font-bold'
                          : completed
                            ? 'border-emerald-900/60 bg-emerald-950/20 text-emerald-300'
                            : 'border-[#222] bg-[#0c0c0c] text-gray-500'
                      }`}
                    >
                      <CheckCircle2
                        className={`w-3.5 h-3.5 flex-shrink-0 ${
                          current
                            ? 'text-distort-red-text'
                            : completed
                              ? 'text-emerald-400'
                              : 'text-gray-600'
                        }`}
                      />
                      <span className="leading-tight">{stage.label}</span>
                    </li>
                  );
                })}
              </ol>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs font-mono">
              <div className="bg-[#0c0c0c] p-3.5 rounded-xl border border-[#202020]">
                <span className="text-gray-500 block mb-1">Total del pedido</span>
                <span className="text-white font-bold text-sm">
                  ${Number(result.order.totalAmount).toFixed(2)} USD
                </span>
                <span className="text-micro text-gray-500 block mt-0.5">
                  Prendas ${Number(result.order.subtotalItems).toFixed(2)} + Envío $
                  {Number(result.order.shippingFeeCharged).toFixed(2)}
                </span>
              </div>

              <div className="bg-[#0c0c0c] p-3.5 rounded-xl border border-[#202020]">
                <span className="text-gray-500 flex items-center gap-1 mb-1">
                  <Clock className="w-3.5 h-3.5 text-distort-red-text" /> Entrega estimada
                </span>
                <span className="text-white font-bold text-sm">
                  {result.order.estimatedDeliveryDate || 'Por confirmar tras aprobación'}
                </span>
              </div>

              <div className="bg-[#0c0c0c] p-3.5 rounded-xl border border-[#202020]">
                <span className="text-gray-500 flex items-center gap-1 mb-1">
                  <Truck className="w-3.5 h-3.5 text-distort-red-text" /> Guía de envío
                </span>
                <span className="text-white font-bold text-sm break-all">
                  {result.order.trackingNumber
                    ? `${result.order.courierName || 'Transportista'}: ${result.order.trackingNumber}`
                    : 'Sin guía asignada todavía'}
                </span>
              </div>
            </div>
          </div>

          {/* Estado de comprobantes y carga si sigue pendiente de pago */}
          {result.order.status === 'PENDING_PAYMENT' && (
            <form
              onSubmit={handleUploadVoucher}
              className="bg-[#121212] border border-[#262626] rounded-2xl p-6 space-y-4"
            >
              <div className="flex items-center gap-2 text-white">
                <Upload className="w-4 h-4 text-distort-red-text" />
                <h3 className="text-xs font-black uppercase tracking-wider">
                  Subir comprobante de transferencia bancaria
                </h3>
              </div>

              {result.payments.length > 0 && (
                <div className="space-y-2 text-xs font-mono">
                  {result.payments.map((p) => (
                    <div
                      key={p.id}
                      className="p-3 rounded-lg bg-[#0c0c0c] border border-[#222] flex flex-wrap justify-between gap-2"
                    >
                      <span className="text-gray-300">
                        Comprobante ${Number(p.amount_declared).toFixed(2)} USD ·{' '}
                        <strong className="text-white">{p.status}</strong> ({p.voucher_upload_state})
                      </span>
                      {p.rejection_reason && (
                        <span className="text-red-300">Motivo rechazo: {p.rejection_reason}</span>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1.5">
                  <span className="text-caption font-mono uppercase text-gray-400">
                    Referencia bancaria (opcional)
                  </span>
                  <input
                    type="text"
                    value={voucherRef}
                    onChange={(e) => setVoucherRef(e.target.value)}
                    placeholder="Ej. 004591823"
                    className="w-full px-3 py-2.5 bg-[#0c0c0c] border border-[#2b2b2b] rounded-lg text-xs text-white focus:outline-none focus:border-distort-red"
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-caption font-mono uppercase text-gray-400">
                    Comprobante (JPG, PNG, WEBP o PDF · máx 5 MB) *
                  </span>
                  <input
                    type="file"
                    required
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    onChange={(e) => setVoucherFile(e.target.files?.[0] || null)}
                    className="w-full px-3 py-2 bg-[#0c0c0c] border border-[#2b2b2b] rounded-lg text-xs text-gray-300"
                  />
                </label>
              </div>

              {voucherError && (
                <p role="alert" className="text-xs text-red-300 bg-red-950/30 border border-red-900/60 rounded-lg p-3">
                  {voucherError}
                </p>
              )}
              {voucherOk && (
                <p role="status" className="text-xs text-emerald-300 bg-emerald-950/30 border border-emerald-900/60 rounded-lg p-3">
                  {voucherOk}
                </p>
              )}

              <button
                type="submit"
                disabled={uploadingVoucher || !voucherFile}
                className="px-5 py-2.5 bg-distort-red hover:bg-distort-red-hover disabled:opacity-50 text-white text-xs font-black uppercase tracking-wider rounded-lg transition-colors"
              >
                {uploadingVoucher ? 'Subiendo...' : 'Enviar comprobante para revisión'}
              </button>
            </form>
          )}

          {/* Artículos */}
          {result.items.length > 0 && (
            <div className="bg-[#121212] border border-[#262626] rounded-2xl p-6 space-y-3">
              <h3 className="text-xs font-black uppercase tracking-wider text-white flex items-center gap-2">
                <Package className="w-4 h-4 text-distort-red-text" />
                <span>Prendas del pedido</span>
              </h3>
              <div className="divide-y divide-[#202020] text-xs font-mono">
                {result.items.map((item) => (
                  <div key={item.id} className="py-2.5 flex justify-between gap-4">
                    <span className="text-gray-300">
                      {item.quantity}x {item.artwork_title_snapshot} (
                      {item.silhouette_snapshot || 'Prenda'} · Talla{' '}
                      {item.size_or_dimension_snapshot})
                    </span>
                    <span className="text-white font-bold">
                      ${Number(item.total_item_price).toFixed(2)} USD
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Historial de eventos */}
          <div className="bg-[#121212] border border-[#262626] rounded-2xl p-6 space-y-4">
            <h3 className="text-xs font-black uppercase tracking-wider text-white">
              Historial de seguimiento
            </h3>
            {result.events.length === 0 ? (
              <p className="text-xs text-gray-500 font-mono">
                Sin movimientos adicionales registrados todavía.
              </p>
            ) : (
              <ol className="space-y-3 border-l border-[#2b2b2b] pl-4">
                {result.events.map((ev) => (
                  <li key={ev.id} className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                      <span className="text-distort-red-text font-bold uppercase">{ev.status}</span>
                      <span className="text-gray-500">
                        {new Date(ev.occurred_at).toLocaleString('es-EC')}
                      </span>
                    </div>
                    {ev.description && <p className="text-xs text-gray-300">{ev.description}</p>}
                    {ev.location && (
                      <p className="text-caption font-mono text-gray-500">Ubicación: {ev.location}</p>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
