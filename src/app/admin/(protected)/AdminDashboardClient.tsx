'use client';

import React, { useState, useEffect, useCallback, type FormEvent } from 'react';
import {
  ShoppingCart,
  CreditCard,
  Layers,
  Factory,
  Truck,
  Users,
  DollarSign,
  RefreshCw,
  AlertCircle,
  ExternalLink,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import type { CostTemplateItem, FinancialSummary } from '@/lib/finances';
import {
  ORDER_STATUSES,
  getAllowedNextStatuses,
  type OrderStatus,
} from '@/lib/order-status';

type AdminTab =
  | 'orders'
  | 'payments'
  | 'catalog'
  | 'production'
  | 'shipments'
  | 'finances'
  | 'customers';

interface OrderRecord {
  id: string;
  order_number: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  shipping_address: string;
  subtotal_items: number;
  shipping_fee_charged: number;
  total_amount: number;
  status: string;
  estimated_delivery_date: string | null;
  courier_name: string | null;
  tracking_number: string | null;
  created_at: string;
  order_items?: Array<{
    id: string;
    artwork_title_snapshot: string;
    silhouette_snapshot: string | null;
    size_or_dimension_snapshot: string;
    quantity: number;
    unit_price_snapshot: number;
    total_item_price: number;
  }>;
}

interface PaymentRecord {
  id: string;
  order_id: string;
  bank_destination: string;
  transaction_reference: string | null;
  amount_declared: number;
  status: string;
  voucher_upload_state: string;
  voucher_storage_object_path: string | null;
  rejection_reason: string | null;
  created_at: string;
  orders?: { order_number: string; customer_name: string; total_amount: number; status: string } | null;
}

interface VariantRecord {
  id: string;
  sku: string;
  garment_silhouette: string;
  size_or_dimension: string;
  color: string;
  current_price: number;
  current_cost_garment: number;
  current_cost_print: number;
  is_available: boolean;
}

interface BatchRecord {
  id: string;
  batch_number: string;
  artwork_code: string;
  silhouette_type: string | null;
  status: string;
  estimated_completion_date: string;
  workshop_notes: string | null;
}

interface ShipmentRecord {
  provider_shipment_id: string | null;
  id: string;
  order_id: string;
  courier_name: string | null;
  tracking_number: string | null;
  shipping_cost_actual: number | null;
  status: string;
  created_at: string;
  orders?: { order_number: string; customer_name: string; status: string } | null;
}

interface ExpenseRecord {
  id: string;
  category: string;
  amount: number;
  description: string;
  expense_date: string;
}

interface CustomerRecord {
  id: string;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  is_guest: boolean;
  created_at: string;
}

interface AuditRecord {
  id: string;
  action: string;
  table_affected: string;
  record_id: string;
  created_at: string;
}

interface NotificationRecord {
  id: string;
  channel: string;
  recipient: string;
  template_name: string;
  status: string;
  created_at: string;
}

const TABS: Array<{ id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'orders', label: 'Pedidos', icon: ShoppingCart },
  { id: 'payments', label: 'Comprobantes', icon: CreditCard },
  { id: 'catalog', label: 'Catálogo', icon: Layers },
  { id: 'production', label: 'Producción', icon: Factory },
  { id: 'shipments', label: 'Envíos', icon: Truck },
  { id: 'finances', label: 'Finanzas', icon: DollarSign },
  { id: 'customers', label: 'Clientes y Auditoría', icon: Users },
];

export default function AdminDashboardClient() {
  const [activeTab, setActiveTab] = useState<AdminTab>('orders');
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Datos por sección
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [orderFilter, setOrderFilter] = useState('ALL');
  const [orderSearch, setOrderSearch] = useState('');

  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});

  const [variants, setVariants] = useState<VariantRecord[]>([]);
  const [batches, setBatches] = useState<BatchRecord[]>([]);
  const [shipments, setShipments] = useState<ShipmentRecord[]>([]);
  const [sendificoConfigured, setSendificoConfigured] = useState(false);

  const [financeSummary, setFinanceSummary] = useState<FinancialSummary | null>(null);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [costTemplate, setCostTemplate] = useState<CostTemplateItem[]>([]);

  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);

  // Formularios rápidos
  const [expCategory, setExpCategory] = useState('ADVERTISING');
  const [expAmount, setExpAmount] = useState('');
  const [expDesc, setExpDesc] = useState('');

  const [incidentOrderId, setIncidentOrderId] = useState('');
  const [incidentDesc, setIncidentDesc] = useState('');

  const [draftOrderId, setDraftOrderId] = useState('');
  const [shippingNotice, setShippingNotice] = useState('');
  const [sending, setSending] = useState(false);

  async function handleSendifico(action: 'create_sendifico_guide' | 'sync_tracking', orderId: string) {
    setSending(true);
    setShippingNotice('');
    try {
      const res = await fetch('/api/admin/shipments', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, orderId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setShippingNotice(data.error || data.message || 'No se pudo completar la solicitud.');
      } else if (action === 'sync_tracking') {
        setShippingNotice('Sendifico · ' + data.carrierStatus + ' · Guía ' + (data.trackingNumber || 'pendiente'));
      } else {
        setShippingNotice(data.message);
        loadTabData('shipments');
      }
    } catch {
      setShippingNotice('Revisa el estado en Sendifico antes de reintentar.');
    } finally {
      setSending(false);
    }
  }

  // Registro manual de despacho
  const [shipOrderId, setShipOrderId] = useState('');
  const [shipCourier, setShipCourier] = useState('');
  const [shipTracking, setShipTracking] = useState('');
  const [shipActualCost, setShipActualCost] = useState('');

  // Detalle expandido de pedido
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);

  const loadTabData = useCallback(async (tab: AdminTab) => {
    setLoading(true);
    setFeedback(null);
    try {
      if (tab === 'orders') {
        const params = new URLSearchParams();
        if (orderFilter !== 'ALL') params.set('status', orderFilter);
        if (orderSearch.trim()) params.set('q', orderSearch.trim());
        const res = await fetch(`/api/admin/orders?${params.toString()}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Error al cargar pedidos');
        setOrders(data.orders || []);
      } else if (tab === 'payments') {
        const res = await fetch('/api/admin/payments/review');
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Error al cargar pagos');
        setPayments(data.payments || []);
      } else if (tab === 'catalog') {
        const res = await fetch('/api/admin/catalog');
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Error al cargar catálogo');
        setVariants(data.variants || []);
      } else if (tab === 'production') {
        const res = await fetch('/api/admin/production');
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Error al cargar producción');
        setBatches(data.batches || []);
      } else if (tab === 'shipments') {
        const res = await fetch('/api/admin/shipments');
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Error al cargar envíos');
        setShipments(data.shipments || []);
        setSendificoConfigured(Boolean(data.sendificoConfigured));
      } else if (tab === 'finances') {
        const res = await fetch('/api/admin/finances');
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Error al cargar finanzas');
        setFinanceSummary(data.summary || null);
        setExpenses(data.expenses || []);
        setCostTemplate(data.costTemplate || []);
      } else if (tab === 'customers') {
        const res = await fetch('/api/admin/customers');
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Error al cargar clientes');
        setCustomers(data.customers || []);
        setAuditLogs(data.auditLogs || []);
        setNotifications(data.notifications || []);
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Error de conexión con el servidor.',
      });
    } finally {
      setLoading(false);
    }
  }, [orderFilter, orderSearch]);

  useEffect(() => {
    loadTabData(activeTab);
  }, [activeTab, loadTabData]);

  async function handleOrderStatusChange(orderId: string, newStatus: string) {
    setFeedback(null);
    const res = await fetch('/api/admin/orders', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId, status: newStatus }),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({ type: 'err', text: data.error || 'No se pudo cambiar el estado.' });
      return;
    }
    setFeedback({ type: 'ok', text: `Pedido actualizado a ${newStatus}.` });
    loadTabData('orders');
  }

  async function handleReviewPayment(paymentId: string, status: 'VERIFIED' | 'REJECTED') {
    setFeedback(null);
    const reason = rejectReasons[paymentId] || '';
    const res = await fetch('/api/admin/payments/review', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        paymentId,
        status,
        rejectionReason: status === 'REJECTED' ? reason : undefined,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({ type: 'err', text: data.error || 'Error al revisar el pago.' });
      return;
    }
    setFeedback({
      type: 'ok',
      text: status === 'VERIFIED' ? 'Pago verificado correctamente.' : 'Pago rechazado.',
    });
    loadTabData('payments');
  }

  async function handleOpenVoucher(objectPath: string) {
    const res = await fetch(`/api/admin/payments/voucher-url?path=${encodeURIComponent(objectPath)}`);
    const data = await res.json();
    if (!res.ok || !data.signedUrl) {
      setFeedback({ type: 'err', text: data.error || 'No se pudo abrir el comprobante.' });
      return;
    }
    window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
  }

  async function handleAddExpense(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFeedback(null);
    const res = await fetch('/api/admin/finances', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        category: expCategory,
        amount: Number(expAmount),
        description: expDesc,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({ type: 'err', text: data.error || 'No se pudo registrar el gasto.' });
      return;
    }
    setExpAmount('');
    setExpDesc('');
    setFeedback({ type: 'ok', text: 'Gasto operativo registrado.' });
    loadTabData('finances');
  }

  async function handleRegisterIncident(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFeedback(null);
    const res = await fetch('/api/admin/shipments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'register_incident',
        orderId: incidentOrderId,
        description: incidentDesc,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({ type: 'err', text: data.error || 'No se pudo registrar la incidencia.' });
      return;
    }
    setIncidentOrderId('');
    setIncidentDesc('');
    setFeedback({ type: 'ok', text: 'Incidencia logística registrada.' });
    loadTabData('shipments');
  }

  async function handleRegisterManualShipment(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFeedback(null);
    const res = await fetch('/api/admin/shipments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'register_manual',
        orderId: shipOrderId.trim(),
        courierName: shipCourier.trim(),
        trackingNumber: shipTracking.trim(),
        shippingCostActual: shipActualCost ? Number(shipActualCost) : undefined,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({ type: 'err', text: data.error || 'No se pudo registrar el envío.' });
      return;
    }
    setShipOrderId('');
    setShipCourier('');
    setShipTracking('');
    setShipActualCost('');
    setFeedback({ type: 'ok', text: 'Despacho y guía registrados correctamente.' });
    loadTabData('shipments');
  }

  async function handleToggleVariantAvailability(variant: VariantRecord) {
    setFeedback(null);
    const res = await fetch('/api/admin/catalog', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        variantId: variant.id,
        isAvailable: !variant.is_available,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({ type: 'err', text: data.error || 'No se pudo actualizar la disponibilidad.' });
      return;
    }
    setFeedback({
      type: 'ok',
      text: `Variante ${variant.sku} marcada como ${!variant.is_available ? 'disponible' : 'no disponible'}.`,
    });
    loadTabData('catalog');
  }

  return (
    <div className="space-y-6">
      {/* Navegación por pestañas */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#242424] pb-4">
        <div className="flex flex-wrap gap-2">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors ${
                  active
                    ? 'bg-distort-red text-white'
                    : 'bg-[#141414] text-gray-400 border border-[#262626] hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => loadTabData(activeTab)}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#161616] border border-[#2a2a2a] rounded-lg text-xs font-mono text-gray-300 hover:text-white"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Actualizar</span>
        </button>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          className={`p-3.5 rounded-xl border text-xs flex items-center gap-2 ${
            feedback.type === 'err'
              ? 'bg-red-950/30 border-red-900/60 text-red-300'
              : 'bg-emerald-950/30 border-emerald-900/60 text-emerald-300'
          }`}
        >
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* TAB: PEDIDOS */}
      {activeTab === 'orders' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-3">
            <select
              value={orderFilter}
              onChange={(e) => setOrderFilter(e.target.value)}
              className="px-3 py-2 bg-[#141414] border border-[#2b2b2b] rounded-lg text-xs text-white font-mono"
            >
              <option value="ALL">Todos los estados</option>
              {ORDER_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={orderSearch}
              onChange={(e) => setOrderSearch(e.target.value)}
              placeholder="Buscar por # pedido, cliente o correo..."
              className="flex-1 min-w-[220px] px-3 py-2 bg-[#141414] border border-[#2b2b2b] rounded-lg text-xs text-white"
            />
            <button
              type="button"
              onClick={() => loadTabData('orders')}
              className="px-4 py-2 bg-[#222] hover:bg-[#333] text-xs font-bold uppercase text-white rounded-lg"
            >
              Filtrar
            </button>
          </div>

          <div className="bg-surface border border-[#242424] rounded-2xl overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="border-b border-[#222] text-gray-400 uppercase text-micro">
                <tr>
                  <th className="p-4">Pedido</th>
                  <th className="p-4">Cliente</th>
                  <th className="p-4">Prendas / Envío / Total</th>
                  <th className="p-4">Estado</th>
                  <th className="p-4">Cambiar Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1e1e1e]">
                {orders.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-gray-500">
                      No hay pedidos registrados para el filtro actual.
                    </td>
                  </tr>
                ) : (
                  orders.map((ord) => {
                    const allowedNext = getAllowedNextStatuses(ord.status);
                    const isExpanded = expandedOrderId === ord.id;
                    return (
                      <React.Fragment key={ord.id}>
                        <tr className="hover:bg-[#161616]">
                          <td className="p-4">
                            <button
                              type="button"
                              onClick={() => setExpandedOrderId(isExpanded ? null : ord.id)}
                              className="font-bold text-white hover:text-distort-red-text underline-offset-2 hover:underline text-left"
                            >
                              {ord.order_number}
                            </button>
                          </td>
                          <td className="p-4 text-gray-300">
                            <div>{ord.customer_name}</div>
                            <div className="text-micro text-gray-500">
                              {ord.customer_email} · {ord.customer_phone}
                            </div>
                          </td>
                          <td className="p-4 text-gray-300">
                            ${Number(ord.subtotal_items).toFixed(2)} + $
                            {Number(ord.shipping_fee_charged).toFixed(2)} ={' '}
                            <span className="text-distort-red-text font-bold">
                              ${Number(ord.total_amount).toFixed(2)}
                            </span>
                          </td>
                          <td className="p-4 text-distort-red-text font-bold">{ord.status}</td>
                          <td className="p-4">
                            <select
                              value={ord.status}
                              disabled={allowedNext.length === 0}
                              onChange={(e) => handleOrderStatusChange(ord.id, e.target.value)}
                              className="px-2 py-1.5 bg-[#0c0c0c] border border-[#333] rounded text-xs text-white disabled:opacity-50"
                            >
                              <option value={ord.status}>{ord.status}</option>
                              {allowedNext.map((st: OrderStatus) => (
                                <option key={st} value={st}>
                                  → {st}
                                </option>
                              ))}
                            </select>
                          </td>
                        </tr>
                        {isExpanded && (
                          <tr className="bg-[#0c0c0c]">
                            <td colSpan={5} className="p-4 space-y-2 text-caption text-gray-300">
                              <p>
                                <strong className="text-gray-400">UUID:</strong> {ord.id} ·{' '}
                                <strong className="text-gray-400">Dirección:</strong> {ord.shipping_address}
                              </p>
                              {ord.order_items && ord.order_items.length > 0 && (
                                <ul className="space-y-1 pl-3 list-disc text-gray-400">
                                  {ord.order_items.map((it) => (
                                    <li key={it.id}>
                                      {it.quantity}x {it.artwork_title_snapshot} ({it.silhouette_snapshot} ·{' '}
                                      {it.size_or_dimension_snapshot}) — ${Number(it.total_item_price).toFixed(2)}
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: COMPROBANTES Y PAGOS */}
      {activeTab === 'payments' && (
        <div className="space-y-4">
          <p className="text-xs text-gray-400 font-mono">
            Solo el propietario puede aprobar o rechazar pagos mediante el RPC protegido{' '}
            <code>review_payment_transaction</code>. Los comprobantes se abren con URL firmada de 60s.
          </p>
          <div className="space-y-3">
            {payments.length === 0 ? (
              <div className="p-8 text-center bg-surface border border-[#242424] rounded-2xl text-xs font-mono text-gray-500">
                No hay transacciones registradas.
              </div>
            ) : (
              payments.map((p) => (
                <div
                  key={p.id}
                  className="bg-surface border border-[#242424] rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1 text-xs font-mono">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-white">
                        {p.orders?.order_number || p.order_id}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#222] text-distort-red-text text-micro">
                        {p.status} · {p.voucher_upload_state}
                      </span>
                    </div>
                    <p className="text-gray-400">
                      Monto declarado: <strong className="text-white">${Number(p.amount_declared).toFixed(2)} USD</strong> · Ref:{' '}
                      {p.transaction_reference || 'N/A'}
                    </p>
                    {p.voucher_storage_object_path && (
                      <button
                        type="button"
                        onClick={() => handleOpenVoucher(p.voucher_storage_object_path!)}
                        className="inline-flex items-center gap-1 text-distort-red-text hover:underline pt-1"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Ver comprobante privado (60s)</span>
                      </button>
                    )}
                  </div>

                  {p.status === 'SUBMITTED' && p.voucher_upload_state === 'UPLOADED' && (
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        placeholder="Motivo si rechazas..."
                        value={rejectReasons[p.id] || ''}
                        onChange={(e) =>
                          setRejectReasons((prev) => ({ ...prev, [p.id]: e.target.value }))
                        }
                        className="px-3 py-1.5 bg-[#0c0c0c] border border-[#333] rounded text-xs text-white"
                      />
                      <button
                        type="button"
                        onClick={() => handleReviewPayment(p.id, 'VERIFIED')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold rounded"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Aprobar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReviewPayment(p.id, 'REJECTED')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 bg-red-800 hover:bg-red-700 text-white text-xs font-bold rounded"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Rechazar</span>
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB: CATÁLOGO */}
      {activeTab === 'catalog' && (
        <div className="space-y-4">
          <p className="text-xs text-gray-400 font-mono">
            Los cambios de precio o costo en variantes se aplican solo a pedidos futuros; los snapshots de
            pedidos históricos permanecen inmutables.
          </p>
          <div className="bg-surface border border-[#242424] rounded-2xl overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="border-b border-[#222] text-gray-400 uppercase text-micro">
                <tr>
                  <th className="p-4">SKU</th>
                  <th className="p-4">Silueta</th>
                  <th className="p-4">Talla / Color</th>
                  <th className="p-4">Precio Venta</th>
                  <th className="p-4">Costo Prenda / Estampado</th>
                  <th className="p-4">Disponible</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1e1e1e]">
                {variants.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-gray-500">
                      No hay variantes registradas en Supabase todavía.
                    </td>
                  </tr>
                ) : (
                  variants.slice(0, 60).map((v) => (
                    <tr key={v.id} className="hover:bg-[#161616]">
                      <td className="p-4 text-white font-bold">{v.sku}</td>
                      <td className="p-4 text-gray-300">{v.garment_silhouette}</td>
                      <td className="p-4 text-gray-300">
                        {v.size_or_dimension} / {v.color}
                      </td>
                      <td className="p-4 text-distort-red-text font-bold">
                        ${Number(v.current_price).toFixed(2)}
                      </td>
                      <td className="p-4 text-gray-400">
                        ${Number(v.current_cost_garment).toFixed(2)} / $
                        {Number(v.current_cost_print).toFixed(2)}
                      </td>
                      <td className="p-4">
                        <button
                          type="button"
                          onClick={() => handleToggleVariantAvailability(v)}
                          className={`px-2.5 py-1 rounded text-caption font-bold transition-colors ${
                            v.is_available
                              ? 'bg-emerald-950/50 border border-emerald-800 text-emerald-300 hover:bg-emerald-900/50'
                              : 'bg-red-950/40 border border-red-900 text-red-300 hover:bg-red-900/40'
                          }`}
                        >
                          {v.is_available ? 'Disponible' : 'Desactivada'}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: PRODUCCIÓN */}
      {activeTab === 'production' && (
        <div className="bg-surface border border-[#242424] rounded-2xl p-6 space-y-4">
          <h2 className="text-sm font-black uppercase text-white">Lotes de Taller</h2>
          {batches.length === 0 ? (
            <p className="text-xs font-mono text-gray-500">No hay lotes de producción creados.</p>
          ) : (
            <div className="divide-y divide-[#1e1e1e] text-xs font-mono">
              {batches.map((b) => (
                <div key={b.id} className="py-3 flex flex-wrap justify-between gap-2">
                  <span className="text-white font-bold">
                    {b.batch_number} · {b.artwork_code}
                  </span>
                  <span className="text-distort-red-text">{b.status}</span>
                  <span className="text-gray-400">Est: {b.estimated_completion_date}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: ENVÍOS */}
      {activeTab === 'shipments' && (
        <div className="space-y-6">
          <div className="p-4 bg-[#141414] border border-[#282828] rounded-xl text-xs font-mono flex flex-wrap items-center justify-between gap-2">
            <span className="text-gray-300">
              Estado de integración Sendifico:{' '}
              <strong className={sendificoConfigured ? 'text-emerald-400' : 'text-amber-400'}>
                {sendificoConfigured ? 'VARIABLES CONFIGURADAS' : 'FALTAN CLAVE O ID DEL REMITENTE'}
              </strong>
            </span>
          </div>

          <div className="bg-surface border border-[#242424] rounded-2xl p-6 space-y-4">
            {sendificoConfigured && (
              <div className="space-y-2 text-sm">
                <label className="block">Pedido para Sendifico
                  <input value={draftOrderId} onChange={e => setDraftOrderId(e.target.value)}
                    placeholder="UUID del pedido" className="block w-full mt-2 p-3 bg-transparent border border-[#444]" />
                </label>
                <button disabled={sending || !draftOrderId.trim()} type="button" className="button button--primary"
                  onClick={() => handleSendifico('create_sendifico_guide', draftOrderId.trim())}>
                  Crear borrador sin cargo
                </button>
                <p>Compra la guía en Sendifico y registra el despacho abajo cuando entregues el paquete.</p>
                <p role="status">{sending ? 'Consultando Sendifico…' : shippingNotice}</p>
              </div>
            )}
            <h2 className="text-sm font-black uppercase text-white">Envíos y Guías</h2>
            {shipments.length === 0 ? (
              <p className="text-xs font-mono text-gray-500">No hay envíos registrados.</p>
            ) : (
              <div className="divide-y divide-[#1e1e1e] text-xs font-mono">
                {shipments.map((s) => (
                  <div key={s.id} className="py-3 flex flex-wrap justify-between gap-3">
                    <span className="text-white font-bold">
                      {s.orders?.order_number || s.order_id}
                    </span>
                    <span className="text-gray-300">
                      {s.courier_name || 'Sin courier'} · Guía: {s.tracking_number || 'Pendiente'}
                    </span>
                    {sendificoConfigured && s.provider_shipment_id && (
                      <button type="button" className="underline min-h-11" disabled={sending}
                        onClick={() => handleSendifico('sync_tracking', s.order_id)}>
                        Consultar Sendifico #{s.provider_shipment_id}
                      </button>
                    )}
                    <span className="text-distort-red-text">{s.status}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <form
            onSubmit={handleRegisterManualShipment}
            className="bg-surface border border-[#242424] rounded-2xl p-6 space-y-3"
          >
            <h3 className="text-xs font-black uppercase text-white">
              Registrar despacho y guía (requiere pedido en PACKAGED con pago verificado)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <input
                type="text"
                required
                value={shipOrderId}
                onChange={(e) => setShipOrderId(e.target.value)}
                placeholder="UUID del pedido"
                className="px-3 py-2 bg-[#0c0c0c] border border-[#2b2b2b] rounded text-xs text-white font-mono"
              />
              <input
                type="text"
                required
                value={shipCourier}
                onChange={(e) => setShipCourier(e.target.value)}
                placeholder="Transportista (ej. Servientrega)"
                className="px-3 py-2 bg-[#0c0c0c] border border-[#2b2b2b] rounded text-xs text-white"
              />
              <input
                type="text"
                required
                value={shipTracking}
                onChange={(e) => setShipTracking(e.target.value)}
                placeholder="Número de guía"
                className="px-3 py-2 bg-[#0c0c0c] border border-[#2b2b2b] rounded text-xs text-white font-mono"
              />
              <input
                type="number"
                step="0.01"
                min="0"
                value={shipActualCost}
                onChange={(e) => setShipActualCost(e.target.value)}
                placeholder="Flete real USD (opcional)"
                className="px-3 py-2 bg-[#0c0c0c] border border-[#2b2b2b] rounded text-xs text-white font-mono"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 bg-distort-red hover:bg-distort-red-hover text-white text-xs font-bold uppercase rounded"
            >
              Registrar envío
            </button>
          </form>

          <form
            onSubmit={handleRegisterIncident}
            className="bg-surface border border-[#242424] rounded-2xl p-6 space-y-3"
          >
            <h3 className="text-xs font-black uppercase text-white">Registrar incidencia logística</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={incidentOrderId}
                onChange={(e) => setIncidentOrderId(e.target.value)}
                placeholder="UUID del pedido"
                className="px-3 py-2 bg-[#0c0c0c] border border-[#2b2b2b] rounded text-xs text-white font-mono"
              />
              <input
                type="text"
                required
                value={incidentDesc}
                onChange={(e) => setIncidentDesc(e.target.value)}
                placeholder="Descripción de la incidencia"
                className="px-3 py-2 bg-[#0c0c0c] border border-[#2b2b2b] rounded text-xs text-white"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 bg-distort-red hover:bg-distort-red-hover text-white text-xs font-bold uppercase rounded"
            >
              Guardar incidencia
            </button>
          </form>
        </div>
      )}

      {/* TAB: FINANZAS */}
      {activeTab === 'finances' && (
        <div className="space-y-6">
          {financeSummary && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 font-mono">
              <div className="bg-surface border border-[#242424] rounded-xl p-4">
                <span className="text-micro text-gray-500 uppercase">Ingresos por prendas</span>
                <p className="text-xl font-black text-white mt-1">
                  ${financeSummary.garmentRevenue.toFixed(2)}
                </p>
              </div>
              <div className="bg-surface border border-[#242424] rounded-xl p-4">
                <span className="text-micro text-gray-500 uppercase">Costos de producción</span>
                <p className="text-xl font-black text-amber-400 mt-1">
                  ${financeSummary.productionCosts.toFixed(2)}
                </p>
              </div>
              <div className="bg-surface border border-[#242424] rounded-xl p-4">
                <span className="text-micro text-gray-500 uppercase">
                  Envíos cobrados / Flete real
                </span>
                <p className="text-lg font-black text-white mt-1">
                  ${financeSummary.shippingCollected.toFixed(2)} / $
                  {financeSummary.shippingActualCost.toFixed(2)}
                </p>
              </div>
              <div className="bg-surface border border-[#242424] rounded-xl p-4">
                <span className="text-micro text-gray-500 uppercase">
                  Ganancia estimada / Real neta
                </span>
                <p className="text-lg font-black text-emerald-400 mt-1">
                  ${financeSummary.estimatedGrossProfit.toFixed(2)} / $
                  {financeSummary.realNetProfit.toFixed(2)}
                </p>
              </div>
            </div>
          )}

          {/* Plantilla de costos de referencia */}
          {costTemplate.length > 0 && (
            <div className="bg-surface border border-[#242424] rounded-2xl p-6 space-y-3 overflow-x-auto">
              <h3 className="text-xs font-black uppercase text-white">
                Plantilla de referencia de costos de producción (separada del flete courier)
              </h3>
              <table className="w-full text-left text-xs font-mono">
                <thead className="border-b border-[#222] text-gray-400 text-micro uppercase">
                  <tr>
                    <th className="py-2 pr-4">Prenda</th>
                    <th className="py-2 pr-4">Precio Venta</th>
                    <th className="py-2 pr-4">Prenda</th>
                    <th className="py-2 pr-4">Estampado</th>
                    <th className="py-2 pr-4">Maquila</th>
                    <th className="py-2 pr-4">Etiqueta</th>
                    <th className="py-2 pr-4">Diseño</th>
                    <th className="py-2 pr-4">Envío Prov.</th>
                    <th className="py-2">Costo Unit.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1e1e1e]">
                  {costTemplate.map((row) => (
                    <tr key={row.garmentId}>
                      <td className="py-2 pr-4 text-white font-bold">{row.garmentName}</td>
                      <td className="py-2 pr-4 text-distort-red-text">${row.officialSalePrice.toFixed(2)}</td>
                      <td className="py-2 pr-4">${row.referenceGarmentCost.toFixed(2)}</td>
                      <td className="py-2 pr-4">${row.referencePrintCost.toFixed(2)}</td>
                      <td className="py-2 pr-4">${row.referenceMaquilaCost.toFixed(2)}</td>
                      <td className="py-2 pr-4">${row.referencePackagingCost.toFixed(2)}</td>
                      <td className="py-2 pr-4">${row.referenceDesignLabor.toFixed(2)}</td>
                      <td className="py-2 pr-4">${row.referenceSupplierFreight.toFixed(4)}</td>
                      <td className="py-2 text-emerald-300 font-bold">${row.referenceTotalCost.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Registrar gasto operativo */}
          <form
            onSubmit={handleAddExpense}
            className="bg-surface border border-[#242424] rounded-2xl p-6 space-y-3"
          >
            <h3 className="text-xs font-black uppercase text-white">Registrar gasto operativo</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <select
                value={expCategory}
                onChange={(e) => setExpCategory(e.target.value)}
                className="px-3 py-2 bg-[#0c0c0c] border border-[#2b2b2b] rounded text-xs text-white font-mono"
              >
                <option value="ADVERTISING">Publicidad</option>
                <option value="SUPPLIER_TRANSPORT">Transporte proveedor</option>
                <option value="PACKAGING_LABELS">Empaque y etiquetas</option>
                <option value="TOOLS_SOFTWARE">Herramientas / software</option>
                <option value="DESIGN_LABOR">Mano de obra diseño</option>
                <option value="WORKSHOP_MAINTENANCE">Mantenimiento taller</option>
                <option value="GENERAL_OVERHEAD">Gastos generales</option>
                <option value="OTHER">Otros</option>
              </select>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                placeholder="Monto USD"
                className="px-3 py-2 bg-[#0c0c0c] border border-[#2b2b2b] rounded text-xs text-white font-mono"
              />
              <input
                type="text"
                required
                value={expDesc}
                onChange={(e) => setExpDesc(e.target.value)}
                placeholder="Descripción del gasto"
                className="px-3 py-2 bg-[#0c0c0c] border border-[#2b2b2b] rounded text-xs text-white"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 bg-distort-red hover:bg-distort-red-hover text-white text-xs font-bold uppercase rounded"
            >
              Registrar gasto
            </button>
          </form>

          {expenses.length > 0 && (
            <div className="bg-surface border border-[#242424] rounded-2xl p-6 space-y-2 text-xs font-mono">
              <h3 className="font-black uppercase text-white mb-2">Gastos recientes</h3>
              {expenses.slice(0, 20).map((ex) => (
                <div key={ex.id} className="flex justify-between py-1.5 border-b border-[#1c1c1c]">
                  <span className="text-gray-300">
                    [{ex.category}] {ex.description} ({ex.expense_date})
                  </span>
                  <span className="text-amber-400 font-bold">${Number(ex.amount).toFixed(2)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: CLIENTES Y AUDITORÍA */}
      {activeTab === 'customers' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-surface border border-[#242424] rounded-2xl p-6 space-y-3">
            <h3 className="text-xs font-black uppercase text-white">Clientes ({customers.length})</h3>
            {customers.length === 0 ? (
              <p className="text-xs font-mono text-gray-500">Sin clientes registrados.</p>
            ) : (
              <div className="divide-y divide-[#1e1e1e] text-xs font-mono">
                {customers.slice(0, 30).map((c) => (
                  <div key={c.id} className="py-2 flex justify-between gap-2">
                    <span className="text-white">{c.full_name || 'Invitado'}</span>
                    <span className="text-gray-400">{c.email || c.phone || '-'}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-surface border border-[#242424] rounded-2xl p-6 space-y-3">
            <h3 className="text-xs font-black uppercase text-white">
              Auditoría ({auditLogs.length}) · Notificaciones en cola ({notifications.length})
            </h3>
            {auditLogs.length === 0 ? (
              <p className="text-xs font-mono text-gray-500">Sin eventos de auditoría.</p>
            ) : (
              <div className="divide-y divide-[#1e1e1e] text-xs font-mono">
                {auditLogs.slice(0, 30).map((a) => (
                  <div key={a.id} className="py-2 flex justify-between gap-2">
                    <span className="text-distort-red-text">{a.action}</span>
                    <span className="text-gray-400">{a.table_affected}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
