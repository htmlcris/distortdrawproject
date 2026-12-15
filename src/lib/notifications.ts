import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';

export type NotificationChannel = 'WHATSAPP' | 'EMAIL';

export type NotificationTemplate =
  | 'ORDER_CREATED'
  | 'VOUCHER_SUBMITTED'
  | 'PAYMENT_VERIFIED'
  | 'PAYMENT_REJECTED'
  | 'PRODUCTION_UPDATED'
  | 'ORDER_SHIPPED';

export interface EnqueueNotificationInput {
  orderId: string;
  channel: NotificationChannel;
  recipient: string;
  templateName: NotificationTemplate;
  payload: Record<string, unknown>;
}

/**
 * Registra una notificación pendiente en `public.notifications`.
 * IMPORTANTE: No afirma que se envió un correo o WhatsApp porque no hay
 * proveedor SMTP/WhatsApp Business conectado todavía. El estado queda en `PENDING`.
 */
export async function enqueueNotification(
  supabase: SupabaseClient,
  input: EnqueueNotificationInput
): Promise<{ queued: boolean; delivered: false; error?: string }> {
  const { error } = await supabase.from('notifications').insert({
    order_id: input.orderId,
    channel: input.channel,
    recipient: input.recipient,
    template_name: input.templateName,
    payload: input.payload,
    status: 'PENDING',
  });

  if (error) {
    return {
      queued: false,
      delivered: false,
      error: 'No se pudo registrar la notificación en cola.',
    };
  }

  return { queued: true, delivered: false };
}
