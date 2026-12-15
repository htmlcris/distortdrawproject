'use client';

import { useState, useRef, type FormEvent } from 'react';
import { Mail, LockKeyhole, User, CheckCircle2, AlertCircle } from 'lucide-react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const HAS_LETTER = /[A-Za-z]/;
const HAS_DIGIT = /[0-9]/;

export default function RegisterForm() {
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submittingRef.current) return;

    setSuccessMsg('');
    setErrorMsg('');

    const form = e.currentTarget;
    const fd = new FormData(form);
    const fullName = String(fd.get('fullName') || '').trim();
    const email = String(fd.get('email') || '').trim().toLowerCase();
    const password = String(fd.get('password') || '');
    const confirmation = String(fd.get('confirmation') || '');

    if (fullName.length < 2) {
      setErrorMsg('Ingresa tu nombre completo.');
      return;
    }
    if (!EMAIL_REGEX.test(email)) {
      setErrorMsg('Ingresa un correo electrónico válido.');
      return;
    }
    if (password.length < 8 || password.length > 128 || !HAS_LETTER.test(password) || !HAS_DIGIT.test(password)) {
      setErrorMsg('La contraseña debe tener entre 8 y 128 caracteres, con al menos una letra y un número.');
      return;
    }
    if (password !== confirmation) {
      setErrorMsg('Las contraseñas no coinciden.');
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);

    try {
      const confirmUrl = new URL('/auth/callback?intent=customer-confirm', window.location.origin);
      // Nunca se envían roles ni permisos administrativos desde el cliente
      const { error } = await createSupabaseBrowserClient().auth.signUp({
        email,
        password,
        options: {
          data: { full_name: fullName },
          emailRedirectTo: confirmUrl.toString(),
        },
      });

      if (error) {
        setErrorMsg('No se pudo completar el registro en este momento. Revisa tus datos o inténtalo más tarde.');
        return;
      }

      form.reset();
      setSuccessMsg(
        'Registro recibido. Revisa tu correo electrónico para confirmar tu cuenta antes de iniciar sesión.'
      );
    } catch {
      setErrorMsg('No se pudo conectar con el servicio de registro. Inténtalo de nuevo.');
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <label className="block space-y-1.5">
        <span className="text-caption font-mono font-bold uppercase tracking-widest text-gray-400">
          Nombre completo
        </span>
        <span className="relative block">
          <User className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
          <input
            name="fullName"
            type="text"
            autoComplete="name"
            required
            maxLength={140}
            className="w-full rounded-lg border border-[#303030] bg-[#101010] py-3 pl-11 pr-4 text-sm text-white outline-none focus:border-distort-red"
            placeholder="Tu nombre"
          />
        </span>
      </label>

      <label className="block space-y-1.5">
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

      <label className="block space-y-1.5">
        <span className="text-caption font-mono font-bold uppercase tracking-widest text-gray-400">
          Contraseña
        </span>
        <span className="relative block">
          <LockKeyhole className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
          <input
            name="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            maxLength={128}
            className="w-full rounded-lg border border-[#303030] bg-[#101010] py-3 pl-11 pr-4 text-sm text-white outline-none focus:border-distort-red"
            placeholder="Crea una contraseña"
            aria-describedby="password-hint"
          />
        </span>
        <small id="password-hint" className="block text-[13px] text-gray-400">
          De 8 a 128 caracteres, con letras y números.
        </small>
      </label>

      <label className="block space-y-1.5">
        <span className="text-caption font-mono font-bold uppercase tracking-widest text-gray-400">
          Confirmar contraseña
        </span>
        <span className="relative block">
          <LockKeyhole className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
          <input
            name="confirmation"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            maxLength={128}
            className="w-full rounded-lg border border-[#303030] bg-[#101010] py-3 pl-11 pr-4 text-sm text-white outline-none focus:border-distort-red"
            placeholder="Repite tu contraseña"
          />
        </span>
      </label>

      {successMsg && (
        <div role="status" className="flex items-start gap-2 rounded-lg border border-emerald-900/60 bg-emerald-950/20 px-4 py-3 text-sm text-emerald-200">
          <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-emerald-400" />
          <p>{successMsg}</p>
        </div>
      )}
      {errorMsg && (
        <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-900/70 bg-red-950/30 px-4 py-3 text-sm text-red-300">
          <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0 text-red-400" />
          <p>{errorMsg}</p>
        </div>
      )}

      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full rounded-lg bg-distort-red px-5 py-3 text-xs font-black uppercase tracking-widest text-white transition-colors hover:bg-distort-red-hover disabled:opacity-60"
      >
        {isSubmitting ? 'Creando cuenta…' : 'Crear cuenta'}
      </button>
    </form>
  );
}
