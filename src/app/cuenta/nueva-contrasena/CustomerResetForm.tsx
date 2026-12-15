'use client';

import { useState, useRef, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { LockKeyhole, AlertCircle } from 'lucide-react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';

const HAS_LETTER = /[A-Za-z]/;
const HAS_DIGIT = /[0-9]/;

export default function CustomerResetForm() {
  const router = useRouter();
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submittingRef.current) return;

    setErrorMsg('');
    const fd = new FormData(e.currentTarget);
    const password = String(fd.get('password') || '');
    const confirmation = String(fd.get('confirmation') || '');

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
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        setErrorMsg('No se pudo actualizar la contraseña. Solicita un nuevo enlace.');
        return;
      }

      await fetch('/api/auth/clear-recovery', { method: 'POST' }).catch(() => {});
      await supabase.auth.signOut({ scope: 'local' });

      router.replace('/cuenta/login?password=updated');
      router.refresh();
    } catch {
      setErrorMsg('Error al completar el cambio de contraseña.');
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      <label className="block space-y-2">
        <span className="text-caption font-mono font-bold uppercase tracking-widest text-gray-400">
          Nueva contraseña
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
            placeholder="Nueva contraseña"
          />
        </span>
      </label>

      <label className="block space-y-2">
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
            placeholder="Repite la contraseña"
          />
        </span>
      </label>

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
        {isSubmitting ? 'Actualizando…' : 'Guardar contraseña'}
      </button>
    </form>
  );
}
