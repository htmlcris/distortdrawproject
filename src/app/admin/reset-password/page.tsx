import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { KeyRound } from 'lucide-react';
import ResetPasswordForm from './ResetPasswordForm';
import { verifyOwnerAccess } from '@/lib/supabase/owner-auth';

export const metadata = {
  title: 'Nueva contraseña | DISTORTDRAW STUDIO',
  robots: { index: false, follow: false },
};

const RECOVERY_COOKIE_NAME = 'dd_recovery_session';

export default async function ResetPasswordPage() {
  const cookieStore = await cookies();
  const hasRecoveryMarker = cookieStore.get(RECOVERY_COOKIE_NAME)?.value === '1';

  if (!hasRecoveryMarker) {
    redirect('/admin/login?recovery=session-required');
  }

  const access = await verifyOwnerAccess();

  if (access.status === 'verification-error') {
    redirect('/admin/login?recovery=verification');
  }

  if (access.status !== 'owner') {
    redirect('/admin/login?recovery=session-required');
  }

  return (
    <section className="flex min-h-[calc(100vh-2rem)] items-center justify-center px-4 py-12 sm:px-6">
      <div className="w-full max-w-md rounded-2xl border border-[#292929] bg-surface p-6 shadow-2xl shadow-black/40 sm:p-9">
        <div className="mb-8">
          <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl border border-red-900/60 bg-red-950/30 text-distort-red-text">
            <KeyRound className="h-6 w-6" />
          </div>
          <p className="mb-2 font-mono text-micro font-bold uppercase tracking-[0.22em] text-distort-red-text">
            OWNER ACCESS
          </p>
          <h1 className="text-2xl font-black uppercase tracking-tight text-white">
            Crear contraseña nueva
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-gray-400">
            Elige una contraseña segura de al menos 8 caracteres (letras y números). Al guardar, volverás al acceso administrativo.
          </p>
        </div>

        <ResetPasswordForm />
      </div>
    </section>
  );
}
