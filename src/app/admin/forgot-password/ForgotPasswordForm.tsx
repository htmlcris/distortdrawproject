'use client';

import { useState, useRef, type FormEvent } from 'react';
import { Mail, CheckCircle2, AlertCircle } from 'lucide-react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const COOLDOWN_MS = 15000;

function getSafeErrorMessage(message: string) {
  const normalized = message.toLowerCase();

  if (
    normalized.includes('rate limit') ||
    normalized.includes('too many') ||
    normalized.includes('429')
  ) {
    return 'Se alcanzó el límite temporal de solicitudes. Espera un momento antes de volver a intentarlo.';
  }
  if (
    normalized.includes('network') ||
    normalized.includes('fetch') ||
    normalized.includes('connection')
  ) {
    return 'No se pudo conectar con el servicio de autenticación. Comprueba tu conexión e inténtalo de nuevo.';
  }
  if (normalized.includes('email') && normalized.includes('invalid')) {
    return 'Ingresa un correo electrónico con formato válido e inténtalo de nuevo.';
  }

  return 'No se pudo procesar la solicitud en este momento. Inténtalo nuevamente más tarde.';
}

export default function ForgotPasswordForm() {
  const [message, setMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [cooldownActive, setCooldownActive] = useState(false);
  const submittingRef = useRef(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current || cooldownActive) return;

    setMessage('');
    setErrorMessage('');

    const form = event.currentTarget;
    const formData = new FormData(form);
    const rawEmail = formData.get('email');
    const email = typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : '';

    if (!email || email.length > 254 || !EMAIL_REGEX.test(email)) {
      setErrorMessage('Ingresa un correo electrónico con formato válido.');
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);

    try {
      const callbackUrl = new URL('/auth/callback', window.location.origin);

      const { error } = await createSupabaseBrowserClient().auth.resetPasswordForEmail(
        email,
        { redirectTo: callbackUrl.toString() }
      );

      if (error) {
        setErrorMessage(getSafeErrorMessage(error.message));
        return;
      }

      // Mensaje genérico sin enumerar si la cuenta existe o no
      setMessage(
        'Si existe una cuenta asociada a ese correo, recibirás un enlace para restablecer tu contraseña. Revisa también tu carpeta de spam.'
      );
      form.reset();
      setCooldownActive(true);
      setTimeout(() => setCooldownActive(false), COOLDOWN_MS);
    } catch (error) {
      const msg = error instanceof Error ? error.message : '';
      setErrorMessage(getSafeErrorMessage(msg));
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <>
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
              disabled={isSubmitting}
              className="w-full rounded-lg border border-[#303030] bg-[#101010] py-3 pl-11 pr-4 text-sm text-white outline-none transition-colors placeholder:text-gray-600 focus:border-distort-red disabled:opacity-60"
              placeholder="nombre@dominio.com"
            />
          </span>
        </label>

        <button
          type="submit"
          disabled={isSubmitting || cooldownActive}
          className="w-full rounded-lg bg-distort-red px-5 py-3 text-xs font-black uppercase tracking-widest text-white transition-colors hover:bg-distort-red-hover disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting
            ? 'Enviando solicitud…'
            : cooldownActive
              ? 'Solicitud enviada'
              : 'Enviar enlace de recuperación'}
        </button>
      </form>

      {message && (
        <div
          role="status"
          className="mt-5 flex items-start gap-2.5 rounded-lg border border-emerald-900/60 bg-emerald-950/20 px-4 py-3 text-sm leading-relaxed text-emerald-200"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-emerald-400" />
          <p>{message}</p>
        </div>
      )}
      {errorMessage && (
        <div
          role="alert"
          className="mt-5 flex items-start gap-2.5 rounded-lg border border-red-900/70 bg-red-950/30 px-4 py-3 text-sm text-red-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0 text-red-400" />
          <p>{errorMessage}</p>
        </div>
      )}
    </>
  );
}
