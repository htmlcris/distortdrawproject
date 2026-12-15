'use client';

import React, { useState, useEffect, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { User, Package, LogOut, Truck, CheckCircle2, AlertCircle, ShoppingBag } from 'lucide-react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { ORDER_STATUS_LABELS, type OrderStatus } from '@/lib/order-status';

interface CustomerOrder {
  id: string;
  order_number: string;
  status: string;
  subtotal_items: number;
  shipping_fee_charged: number;
  total_amount: number;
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
    total_item_price: number;
  }>;
}

export default function CustomerAccountClient({ userEmail }: { userEmail: string }) {
  const router = useRouter();
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [idCard, setIdCard] = useState('');
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    Promise.all([
      fetch('/api/account/profile').then((r) => (r.ok ? r.json() : null)),
      fetch('/api/account/orders').then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([prof, ords]) => {
        if (prof?.customer) {
          setFullName(prof.customer.full_name || '');
          setPhone(prof.customer.phone || '');
          setIdCard(prof.customer.id_card || '');
        }
        if (ords?.orders) {
          setOrders(ords.orders);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  async function handleSaveProfile(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatusMsg('');
    setErrorMsg('');
    setSaving(true);
    try {
      const res = await fetch('/api/account/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName, phone, idCard }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'No se pudo actualizar tu perfil.');
        return;
      }
      setStatusMsg('Datos personales guardados correctamente.');
    } catch {
      setErrorMsg('Error de conexión al guardar tu perfil.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await createSupabaseBrowserClient().auth.signOut({ scope: 'local' });
      router.replace('/cuenta/login');
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#222] pb-6">
        <div>
          <p className="text-caption font-mono uppercase tracking-[0.2em] text-distort-red-text font-bold">
            CUENTA DE CLIENTE
          </p>
          <h1 className="text-2xl sm:text-4xl font-black uppercase tracking-tight text-white">
            Mi Cuenta
          </h1>
          <p className="text-xs font-mono text-gray-400 mt-1">{userEmail}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/catalogo"
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-distort-red hover:bg-distort-red-hover text-white text-xs font-bold uppercase tracking-wider rounded-lg transition-colors"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>Ir a la tienda</span>
          </Link>
          <button
            type="button"
            onClick={handleSignOut}
            disabled={signingOut}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#161616] hover:bg-[#222] border border-[#303030] text-gray-200 text-xs font-bold uppercase tracking-wider rounded-lg transition-colors disabled:opacity-60"
          >
            <LogOut className="w-3.5 h-3.5 text-distort-red-text" />
            <span>{signingOut ? 'Saliendo…' : 'Cerrar sesión'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Perfil del cliente */}
        <form
          onSubmit={handleSaveProfile}
          className="lg:col-span-5 bg-[#121212] border border-[#262626] rounded-2xl p-6 space-y-4"
        >
          <h2 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
            <User className="w-4 h-4 text-distort-red-text" />
            <span>Perfil personal</span>
          </h2>

          <label className="block space-y-1.5">
            <span className="text-caption font-mono uppercase text-gray-400">Nombre completo *</span>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Tu nombre completo"
              className="w-full px-3.5 py-2.5 bg-[#0c0c0c] border border-[#2b2b2b] rounded-lg text-sm text-white focus:outline-none focus:border-distort-red"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-caption font-mono uppercase text-gray-400">Teléfono / WhatsApp</span>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="0999999999"
              className="w-full px-3.5 py-2.5 bg-[#0c0c0c] border border-[#2b2b2b] rounded-lg text-sm text-white focus:outline-none focus:border-distort-red"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-caption font-mono uppercase text-gray-400">
              Cédula / RUC (opcional, solo si el courier lo exige)
            </span>
            <input
              type="text"
              value={idCard}
              onChange={(e) => setIdCard(e.target.value)}
              placeholder="10 o 13 dígitos"
              className="w-full px-3.5 py-2.5 bg-[#0c0c0c] border border-[#2b2b2b] rounded-lg text-sm text-white focus:outline-none focus:border-distort-red"
            />
          </label>

          {statusMsg && (
            <p role="status" className="text-xs text-emerald-300 bg-emerald-950/30 border border-emerald-900/60 rounded-lg p-3 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
              <span>{statusMsg}</span>
            </p>
          )}
          {errorMsg && (
            <p role="alert" className="text-xs text-red-300 bg-red-950/30 border border-red-900/60 rounded-lg p-3 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{errorMsg}</span>
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full py-3 bg-distort-red hover:bg-distort-red-hover disabled:opacity-50 text-white text-xs font-black uppercase tracking-widest rounded-lg transition-colors"
          >
            {saving ? 'Guardando…' : 'Guardar perfil'}
          </button>
        </form>

        {/* Historial de pedidos propios */}
        <section className="lg:col-span-7 bg-[#121212] border border-[#262626] rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
              <Package className="w-4 h-4 text-distort-red-text" />
              <span>Mis pedidos ({orders.length})</span>
            </h2>
            <Link href="/rastreo" className="text-xs font-mono text-distort-red-text hover:underline">
              Consultar con token →
            </Link>
          </div>

          {loading ? (
            <p className="text-xs font-mono text-gray-500 py-8 text-center">Cargando tus pedidos…</p>
          ) : orders.length === 0 ? (
            <div className="py-12 text-center space-y-3 bg-[#0c0c0c] rounded-xl border border-[#202020]">
              <p className="text-sm text-gray-400">Aún no tienes pedidos asociados a tu cuenta.</p>
              <Link
                href="/catalogo"
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#1c1c1c] hover:bg-distort-red text-white text-xs font-bold uppercase tracking-wider rounded-lg transition-colors"
              >
                Ver catálogo
              </Link>
            </div>
          ) : (
            <div className="space-y-4">
              {orders.map((ord) => (
                <article
                  key={ord.id}
                  className="bg-[#0c0c0c] border border-[#222] rounded-xl p-4 space-y-3 text-xs font-mono"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-black text-white">#{ord.order_number}</span>
                    <span className="px-2.5 py-1 rounded bg-[#e50914]/15 border border-[#e50914]/40 text-distort-red-text font-bold">
                      {ORDER_STATUS_LABELS[ord.status as OrderStatus] || ord.status}
                    </span>
                  </div>
                  <div className="flex flex-wrap justify-between gap-2 text-gray-400">
                    <span>
                      Prendas ${Number(ord.subtotal_items).toFixed(2)} + Envío $
                      {Number(ord.shipping_fee_charged).toFixed(2)}
                    </span>
                    <span className="text-white font-bold">
                      Total: ${Number(ord.total_amount).toFixed(2)} USD
                    </span>
                  </div>
                  {ord.tracking_number && (
                    <p className="text-gray-300 flex items-center gap-1.5">
                      <Truck className="w-3.5 h-3.5 text-distort-red-text" />
                      <span>
                        {ord.courier_name || 'Transportista'}: {ord.tracking_number}
                      </span>
                    </p>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
