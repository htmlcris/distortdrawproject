'use client';

import { useState, useRef, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { LockKeyhole, Eye, EyeOff, AlertCircle, CheckCircle2 } from 'lucide-react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import SignOutButton from '../login/SignOutButton';

const HAS_LETTER = /[A-Za-z]/;
const HAS_DIGIT = /[0-9]/;

export default function ResetPasswordForm() {
  const router = useRouter();
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [signOutRequired, setSignOutRequired] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const submittingRef = useRef(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current) return;

    setErrorMessage('');
    setSuccessMessage('');
    setSignOutRequired(false);

    const formData = new FormData(event.currentTarget);
    const password = formData.get('password');
    const confirmation = formData.get('confirmation');

    if (typeof password !== 'string' || password.length < 8) {
      setErrorMessage('La contraseña debe tener al menos 8 caracteres.');
      return;
    }
    if (password.length > 128) {
      setErrorMessage('La contraseña no puede superar los 128 caracteres.');
      return;
    }
    if (!HAS_LETTER.test(password) || !HAS_DIGIT.test(password)) {
      setErrorMessage('La contraseña debe incluir al menos una letra y un número.');
      return;
    }
    if (typeof confirmation !== 'string' || password !== confirmation) {
      setErrorMessage('Las contraseñas no coinciden.');
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);

    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.updateUser({ password });

      if (error) {
        setErrorMessage(
          'No se pudo actualizar la contraseña. El enlace puede haber expirado; solicita uno nuevo e inténtalo otra vez.'
        );
        return;
      }

      // Invalidar marcador HttpOnly de recuperación
      await fetch('/api/auth/clear-recovery', { method: 'POST' }).catch(() => {});

      const { error: signOutError } = await supabase.auth.signOut({ scope: 'local' });
      if (signOutError) {
        setSignOutRequired(true);
        setErrorMessage('La contraseña se actualizó, pero no se pudo cerrar esta sesión automáticamente.');
        return;
      }

      setSuccessMessage('Contraseña actualizada correctamente. Redirigiendo al inicio de sesión…');
      router.replace('/admin/login?password=updated');
      router.refresh();
    } catch {
      setErrorMessage('No fue posible completar el cambio. Solicita un nuevo enlace e inténtalo otra vez.');
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }

  const inputType = showPassword ? 'text' : 'password';

  return (
    <div className="space-y-5">
      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        <label className="block space-y-2">
          <span className="text-caption font-mono font-bold uppercase tracking-widest text-gray-400">
            Nueva contraseña
          </span>
          <span className="relative block">
            <LockKeyhole className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
            <input
              name="password"
              type={inputType}
              autoComplete="new-password"
              required
              minLength={8}
              maxLength={128}
              disabled={isSubmitting}
              className="w-full rounded-lg border border-[#303030] bg-[#101010] py-3 pl-11 pr-11 text-sm text-white outline-none transition-colors placeholder:text-gray-600 focus:border-distort-red disabled:opacity-60"
              placeholder="Mínimo 8 caracteres (letras y números)"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Ocultar contraseñas' : 'Mostrar contraseñas'}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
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
              type={inputType}
              autoComplete="new-password"
              required
              minLength={8}
              maxLength={128}
              disabled={isSubmitting}
              className="w-full rounded-lg border border-[#303030] bg-[#101010] py-3 pl-11 pr-4 text-sm text-white outline-none transition-colors placeholder:text-gray-600 focus:border-distort-red disabled:opacity-60"
              placeholder="Repite la nueva contraseña"
            />
          </span>
        </label>

        <p className="text-caption font-mono text-gray-500">
          Requisitos: mínimo 8 caracteres, al menos una letra y un número.
        </p>

        {successMessage && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-lg border border-emerald-900/60 bg-emerald-950/20 px-4 py-3 text-sm leading-relaxed text-emerald-200"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-emerald-400" />
            <p>{successMessage}</p>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-red-900/70 bg-red-950/30 px-4 py-3 text-sm leading-relaxed text-red-300"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0 text-red-400" />
            <p>{errorMessage}</p>
          </div>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full rounded-lg bg-distort-red px-5 py-3 text-xs font-black uppercase tracking-widest text-white transition-colors hover:bg-distort-red-hover disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? 'Actualizando contraseña…' : 'Guardar nueva contraseña'}
        </button>
      </form>

      {signOutRequired && <SignOutButton redirectTo="/admin/login?password=updated" />}
    </div>
  );
}
