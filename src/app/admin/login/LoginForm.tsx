'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { LockKeyhole, Mail } from 'lucide-react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';

export default function LoginForm() {
  const router = useRouter();
  const [errorMessage, setErrorMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage('');
    setIsSubmitting(true);

    const formData = new FormData(event.currentTarget);
    const email = formData.get('email');
    const password = formData.get('password');

    if (typeof email !== 'string' || !email.trim() || typeof password !== 'string' || !password) {
      setErrorMessage('Ingresa tu correo y contraseña.');
      setIsSubmitting(false);
      return;
    }

    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        setErrorMessage('No se pudo iniciar sesión. Revisa tus credenciales.');
        return;
      }

      router.replace('/admin');
      router.refresh();
    } catch {
      setErrorMessage(
        'No fue posible conectar con Supabase. Verifica la configuración e inténtalo de nuevo.'
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <label className="block space-y-2">
        <span className="text-caption font-mono font-bold uppercase tracking-widest text-gray-400">
          Correo electrónico
        </span>
        <span className="relative block">
          <Mail className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
          <input
            name="email"
            type="email"
            autoComplete="email"
            required
            maxLength={254}
            className="w-full rounded-lg border border-[#303030] bg-[#101010] py-3 pl-11 pr-4 text-sm text-white outline-none transition-colors placeholder:text-gray-600 focus:border-distort-red"
            placeholder="nombre@dominio.com"
          />
        </span>
      </label>

      <label className="block space-y-2">
        <span className="text-caption font-mono font-bold uppercase tracking-widest text-gray-400">
          Contraseña
        </span>
        <span className="relative block">
          <LockKeyhole className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            required
            className="w-full rounded-lg border border-[#303030] bg-[#101010] py-3 pl-11 pr-4 text-sm text-white outline-none transition-colors placeholder:text-gray-600 focus:border-distort-red"
            placeholder="Tu contraseña"
          />
        </span>
      </label>

      {errorMessage && (
        <p role="alert" className="rounded-lg border border-red-900/70 bg-red-950/30 px-4 py-3 text-sm text-red-300">
          {errorMessage}
        </p>
      )}

      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full rounded-lg bg-distort-red px-5 py-3 text-xs font-black uppercase tracking-widest text-white transition-colors hover:bg-distort-red-hover disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isSubmitting ? 'Verificando…' : 'Iniciar sesión'}
      </button>
    </form>
  );
}
