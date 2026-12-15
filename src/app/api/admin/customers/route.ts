import { NextResponse } from 'next/server';
import { requireOwnerApi } from '@/lib/supabase/admin-api';

export async function GET() {
  const auth = await requireOwnerApi();
  if (!auth.ok) return auth.response;

  const [customersRes, auditRes, notifRes] = await Promise.all([
    auth.supabase
      .from('customers')
      .select('id, full_name, email, phone, is_guest, created_at')
      .order('created_at', { ascending: false })
      .limit(100),
    auth.supabase
      .from('audit_logs')
      .select('id, action, table_affected, record_id, created_at')
      .order('created_at', { ascending: false })
      .limit(100),
    auth.supabase
      .from('notifications')
      .select('id, order_id, channel, recipient, template_name, status, created_at')
      .order('created_at', { ascending: false })
      .limit(100),
  ]);

  if (customersRes.error || auditRes.error || notifRes.error) {
    return NextResponse.json(
      { error: 'No se pudieron consultar clientes, auditoría y notificaciones.' },
      { status: 500 }
    );
  }

  return NextResponse.json({
    customers: customersRes.data || [],
    auditLogs: auditRes.data || [],
    notifications: notifRes.data || [],
  });
}
