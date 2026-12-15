'use client';

import { useState, useRef, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { LockKeyhole, Mail } from 'lucide-react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';

export default function CustomerLoginForm() {
  const router = useRouter();
  const [errorMessage, setErrorMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current) return;

    setErrorMessage('');
    const formData = new FormData(event.currentTarget);
    const email = String(formData.get('email') || '').trim().toLowerCase();
    const password = String(formData.get('password') || '');

    if (!email || !password) {
      setErrorMessage('Ingresa tu correo y contraseña.');
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);

    try {
      const { error } = await createSupabaseBrowserClient().auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        setErrorMessage('Correo o contraseña incorrectos, o correo pendiente de confirmación.');
        return;
      }

      router.replace('/cuenta');
      router.refresh();
    } catch {
      setErrorMessage('No se pudo conectar con el servicio de autenticación. Inténtalo de nuevo.');
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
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
