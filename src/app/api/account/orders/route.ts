import { NextResponse } from 'next/server';
import { getAuthenticatedCustomer } from '@/lib/supabase/customer-auth';

/**
 * Devuelve exclusivamente el historial de pedidos del cliente autenticado (`auth_user_id = auth.uid()`).
 * Protegido por sesión SSR y políticas RLS de Supabase.
 * Nunca expone datos de otros clientes ni rutas privadas de Storage.
 */
export async function GET() {
  const session = await getAuthenticatedCustomer();
  if (!session.authenticated) {
    return NextResponse.json({ error: 'Sesión requerida.' }, { status: 401 });
  }

  const { data: orders, error } = await session.supabase
    .from('orders')
    .select(
      'id, order_number, status, subtotal_items, shipping_fee_charged, total_amount, estimated_delivery_date, courier_name, tracking_number, created_at, order_items(id, artwork_title_snapshot, silhouette_snapshot, size_or_dimension_snapshot, quantity, total_item_price), order_tracking_events(id, status, description, location, occurred_at)'
    )
    .eq('auth_user_id', session.user.id)
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    return NextResponse.json(
      { error: 'No se pudo consultar tu historial de pedidos.' },
      { status: 500 }
    );
  }

  return NextResponse.json({ orders: orders || [] });
}
