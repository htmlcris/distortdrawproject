import type { Metadata } from 'next';
import CheckoutClient from './CheckoutClient';

export const metadata: Metadata = {
  title: 'Checkout | DISTORTDRAW STUDIO',
  description: 'Finaliza tu pedido como invitado con cálculo de envío y transferencia bancaria verificada.',
  robots: { index: false, follow: false },
};

export default function CheckoutPage() {
  return <CheckoutClient />;
}
