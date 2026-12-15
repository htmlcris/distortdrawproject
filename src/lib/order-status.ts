/**
 * Máquina de estados oficial de pedidos (sincronizada con el trigger V7 protect_order_writes).
 */
export const ORDER_STATUSES = [
  'PENDING_PAYMENT',
  'PAYMENT_VERIFIED',
  'IN_PRODUCTION',
  'QUALITY_CHECK',
  'PACKAGED',
  'SHIPPED',
  'DELIVERED',
  'CANCELLED',
  'RETURNED',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ALLOWED_ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING_PAYMENT: ['PAYMENT_VERIFIED', 'CANCELLED'],
  PAYMENT_VERIFIED: ['IN_PRODUCTION', 'CANCELLED'],
  IN_PRODUCTION: ['QUALITY_CHECK'],
  QUALITY_CHECK: ['PACKAGED', 'IN_PRODUCTION'],
  PACKAGED: ['SHIPPED'],
  SHIPPED: ['DELIVERED', 'RETURNED'],
  DELIVERED: [],
  CANCELLED: [],
  RETURNED: [],
};

export function isValidOrderTransition(from: string, to: string): boolean {
  if (from === to) return true;
  const allowed = ALLOWED_ORDER_TRANSITIONS[from as OrderStatus];
  if (!allowed) return false;
  return allowed.includes(to as OrderStatus);
}

export function getAllowedNextStatuses(current: string): OrderStatus[] {
  return ALLOWED_ORDER_TRANSITIONS[current as OrderStatus] || [];
}

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  PENDING_PAYMENT: 'Pago pendiente',
  PAYMENT_VERIFIED: 'Pago confirmado',
  IN_PRODUCTION: 'En preparación',
  QUALITY_CHECK: 'En preparación (control de calidad)',
  PACKAGED: 'En preparación (empacado)',
  SHIPPED: 'Enviado',
  DELIVERED: 'Entregado',
  CANCELLED: 'Cancelado',
  RETURNED: 'Devuelto',
};
