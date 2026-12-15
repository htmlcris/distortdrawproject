import type { Metadata } from 'next';
import styles from '../AccountFrame.module.css';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import AccountFrame from '../AccountFrame';
import { getAuthenticatedCustomer } from '@/lib/supabase/customer-auth';
import CustomerLoginForm from './CustomerLoginForm';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Iniciar Sesión | DISTORTDRAW STUDIO',
  robots: { index: false, follow: false },
};

interface Props {
  searchParams: Promise<{ password?: string; auth?: string; registered?: string }>;
}

export default async function CustomerLoginPage({ searchParams }: Props) {
  const session = await getAuthenticatedCustomer();
  if (session.authenticated) {
    redirect('/cuenta');
  }

  const query = await searchParams;

  return (
    <AccountFrame back="store" title="Iniciar sesión" intro="Consulta tus pedidos y sigue tus envíos.">
      {query.password === 'updated' && (
        <p role="status" className="mb-5 rounded-lg border border-emerald-900/60 bg-emerald-950/20 px-4 py-3 text-sm text-emerald-200">
          Contraseña actualizada. Inicia sesión con tu nueva contraseña.
        </p>
      )}
      {query.auth === 'invalid' && (
        <p role="alert" className="mb-5 rounded-lg border border-red-900/70 bg-red-950/30 px-4 py-3 text-sm text-red-300">
          El enlace no es válido o expiró. Solicita uno nuevo.
        </p>
      )}
      {query.auth === 'session-required' && (
        <p role="alert" className="mb-5 rounded-lg border border-amber-900/60 bg-amber-950/20 px-4 py-3 text-sm text-amber-200">
          Abre un enlace de recuperación válido antes de cambiar tu contraseña.
        </p>
      )}

      <CustomerLoginForm />

      <div className={styles.links}>
        <Link href="/cuenta/registro" className="font-bold text-white hover:text-distort-red-text transition-colors">
          Crear cuenta nueva
        </Link>
        <Link href="/cuenta/recuperar" className="text-gray-400 hover:text-distort-red-text transition-colors">
          ¿Olvidaste tu contraseña?
        </Link>
      </div>
    </AccountFrame>
  );
}
