import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import AccountFrame from '../AccountFrame';
import { getAuthenticatedCustomer } from '@/lib/supabase/customer-auth';
import CustomerResetForm from './CustomerResetForm';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Nueva Contraseña | DISTORTDRAW STUDIO',
  robots: { index: false, follow: false },
};

export default async function CustomerResetPasswordPage() {
  const cookieStore = await cookies();
  const hasMarker = cookieStore.get('dd_customer_recovery')?.value === '1';
  if (!hasMarker) {
    redirect('/cuenta/login?auth=session-required');
  }

  const session = await getAuthenticatedCustomer();
  if (!session.authenticated) {
    redirect('/cuenta/login?auth=session-required');
  }

  return (
    <AccountFrame
      title="Nueva contraseña"
      intro="Usa de 8 a 128 caracteres e incluye al menos una letra y un número."
    >
      <CustomerResetForm />
    </AccountFrame>
  );
}
