import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import LoginForm from './LoginForm';
import SignOutButton from './SignOutButton';
import { verifyOwnerAccess } from '@/lib/supabase/owner-auth';

interface AdminLoginPageProps {
  searchParams: Promise<{
    recovery?: string;
    password?: string;
  }>;
}

export const metadata = {
  title: 'Acceso propietario | DISTORTDRAW STUDIO',
  robots: { index: false, follow: false },
};

export default async function AdminLoginPage({ searchParams }: AdminLoginPageProps) {
  const query = await searchParams;
  const access = await verifyOwnerAccess();

  if (access.status === 'owner') {
    redirect('/admin');
  }

  const hasSession = access.status === 'not-owner' || access.status === 'verification-error';

  return (
    <section className="flex min-h-[calc(100vh-2rem)] items-center justify-center px-4 py-12 sm:px-6">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gray-400 transition-colors hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Volver a la tienda
          </Link>
          <span className="font-mono text-micro tracking-widest text-gray-600">OWNER ACCESS</span>
        </div>

        <div className="rounded-2xl border border-[#292929] bg-surface p-6 shadow-2xl shadow-black/40 sm:p-9">
          <div className="mb-8">
            <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl border border-red-900/60 bg-red-950/30 text-distort-red-text">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <p className="mb-2 font-mono text-micro font-bold uppercase tracking-[0.22em] text-distort-red-text">
              DISTORTDRAW STUDIO
            </p>
            <h1 className="text-2xl font-black uppercase tracking-tight text-white">
              Acceso administrativo
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-gray-400">
              Inicia sesión con la cuenta propietaria autorizada.
            </p>
          </div>

          {query.password === 'updated' && (
            <p role="status" className="mb-5 rounded-lg border border-emerald-900/60 bg-emerald-950/20 px-4 py-3 text-sm text-emerald-200">
              Contraseña actualizada. Inicia sesión con tu nueva contraseña.
            </p>
          )}
          {query.recovery === 'invalid' && (
            <p role="alert" className="mb-5 rounded-lg border border-red-900/70 bg-red-950/30 px-4 py-3 text-sm text-red-300">
              El enlace de recuperación no es válido o expiró. Solicita uno nuevo.
            </p>
          )}
          {query.recovery === 'session-required' && (
            <p role="alert" className="mb-5 rounded-lg border border-amber-900/60 bg-amber-950/20 px-4 py-3 text-sm text-amber-200">
              Abre un enlace de recuperación válido antes de cambiar la contraseña.
            </p>
          )}
          {query.recovery === 'verification' && (
            <p role="alert" className="mb-5 rounded-lg border border-amber-900/60 bg-amber-950/20 px-4 py-3 text-sm text-amber-200">
              No se pudo verificar la sesión con Supabase. Inténtalo otra vez o solicita un nuevo enlace.
            </p>
          )}

          {access.status === 'unauthenticated' ? (
            <>
              <LoginForm />
              <div className="mt-5 text-right">
                <Link
                  href="/admin/forgot-password"
                  className="text-xs font-semibold text-gray-400 transition-colors hover:text-distort-red-text"
                >
                  ¿Olvidaste tu contraseña?
                </Link>
              </div>
            </>
          ) : (
            <div className="space-y-5">
              <p
                role="alert"
                className="rounded-lg border border-amber-900/60 bg-amber-950/20 px-4 py-3 text-sm leading-relaxed text-amber-200"
              >
                {access.status === 'not-owner'
                  ? 'Esta cuenta no tiene autorización de propietario.'
                  : 'No se pudo verificar el permiso de propietario. El acceso administrativo permanece bloqueado.'}
              </p>
              {hasSession && <SignOutButton />}
            </div>
          )}
        </div>

        <p className="mt-5 text-center font-mono text-micro uppercase tracking-wider text-gray-600">
          Sesión protegida · Verificación en servidor
        </p>
      </div>
    </section>
  );
}
