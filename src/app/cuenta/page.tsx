import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getAuthenticatedCustomer } from '@/lib/supabase/customer-auth';
import CustomerAccountClient from './CustomerAccountClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Mi Cuenta | DISTORTDRAW STUDIO',
  robots: { index: false, follow: false },
};

export default async function CustomerAccountPage() {
  const session = await getAuthenticatedCustomer();
  if (!session.authenticated) {
    redirect('/cuenta/login');
  }

  return <CustomerAccountClient userEmail={session.user.email || ''} />;
}
