import Link from 'next/link';
import { ArrowLeft, KeyRound } from 'lucide-react';
import ForgotPasswordForm from './ForgotPasswordForm';

export const metadata = {
  title: 'Recuperar contraseña | DISTORTDRAW STUDIO',
  robots: { index: false, follow: false },
};

export default function ForgotPasswordPage() {
  return (
    <section className="flex min-h-[calc(100vh-2rem)] items-center justify-center px-4 py-12 sm:px-6">
      <div className="w-full max-w-md">
        <Link
          href="/admin/login"
          className="mb-6 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gray-400 transition-colors hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver al acceso
        </Link>

        <div className="rounded-2xl border border-[#292929] bg-surface p-6 shadow-2xl shadow-black/40 sm:p-9">
          <div className="mb-8">
            <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl border border-red-900/60 bg-red-950/30 text-distort-red-text">
              <KeyRound className="h-6 w-6" />
            </div>
            <p className="mb-2 font-mono text-micro font-bold uppercase tracking-[0.22em] text-distort-red-text">
              OWNER ACCESS
            </p>
            <h1 className="text-2xl font-black uppercase tracking-tight text-white">
              Recuperar contraseña
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-gray-400">
              Ingresa el correo de tu cuenta. Si está registrado, recibirás instrucciones para crear una nueva contraseña.
            </p>
          </div>

          <ForgotPasswordForm />
        </div>
      </div>
    </section>
  );
}
