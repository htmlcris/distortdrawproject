import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import AccountFrame from '../AccountFrame';
import { getAuthenticatedCustomer } from '@/lib/supabase/customer-auth';
import RegisterForm from './RegisterForm';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Crear Cuenta | DISTORTDRAW STUDIO',
  robots: { index: false, follow: false },
};

export default async function CustomerRegisterPage() {
  const session = await getAuthenticatedCustomer();
  if (session.authenticated) {
    redirect('/cuenta');
  }

  return (
    <AccountFrame back="login" title="Crear cuenta" intro="Guarda tus pedidos y agiliza tus próximas compras.">
      <RegisterForm />
    </AccountFrame>
  );
}
