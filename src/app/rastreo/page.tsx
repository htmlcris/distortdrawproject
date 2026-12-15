import type { Metadata } from 'next';
import TrackingClient from './TrackingClient';

export const metadata: Metadata = {
  title: 'Rastreo de Pedido | DISTORTDRAW STUDIO',
  description: 'Consulta el estado de tu pedido en DISTORTDRAW STUDIO mediante tu código de pedido y token privado.',
};

export default function RastreoPage() {
  return <TrackingClient />;
}
