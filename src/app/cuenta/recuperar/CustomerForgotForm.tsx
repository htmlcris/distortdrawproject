'use client';

import { useState, useRef, type FormEvent } from 'react';
import { Mail, CheckCircle2, AlertCircle } from 'lucide-react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default function CustomerForgotForm() {
  const [message, setMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [cooldown, setCooldown] = useState(false);
  const submittingRef = useRef(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submittingRef.current || cooldown) return;

    setMessage('');
    setErrorMessage('');

    const form = e.currentTarget;
    const email = String(new FormData(form).get('email') || '').trim().toLowerCase();

    if (!EMAIL_REGEX.test(email)) {
      setErrorMessage('Ingresa un correo electrónico con formato válido.');
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);

    try {
      const callbackUrl = new URL('/auth/callback?intent=customer-recovery', window.location.origin);
      const { error } = await createSupabaseBrowserClient().auth.resetPasswordForEmail(email, {
        redirectTo: callbackUrl.toString(),
      });

      if (error) {
        setErrorMessage('No se pudo procesar la solicitud en este momento. Inténtalo más tarde.');
        return;
      }

      form.reset();
      setMessage(
        'Si existe una cuenta asociada a ese correo, recibirás un enlace para restablecer tu contraseña.'
      );
      setCooldown(true);
      setTimeout(() => setCooldown(false), 15000);
    } catch {
      setErrorMessage('Error de conexión con el servicio de autenticación.');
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
            className="w-full rounded-lg border border-[#303030] bg-[#101010] py-3 pl-11 pr-4 text-sm text-white outline-none focus:border-distort-red"
            placeholder="nombre@dominio.com"
          />
        </span>
      </label>

      <button
        type="submit"
        disabled={isSubmitting || cooldown}
        className="w-full rounded-lg bg-distort-red px-5 py-3 text-xs font-black uppercase tracking-widest text-white transition-colors hover:bg-distort-red-hover disabled:opacity-60"
      >
        {isSubmitting ? 'Enviando…' : cooldown ? 'Solicitud enviada' : 'Enviar enlace'}
      </button>

      {message && (
        <div role="status" className="flex items-start gap-2 rounded-lg border border-emerald-900/60 bg-emerald-950/20 px-4 py-3 text-sm text-emerald-200">
          <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-emerald-400" />
          <p>{message}</p>
        </div>
      )}
      {errorMessage && (
        <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-900/70 bg-red-950/30 px-4 py-3 text-sm text-red-300">
          <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0 text-red-400" />
          <p>{errorMessage}</p>
        </div>
      )}
    </form>
  );
}
