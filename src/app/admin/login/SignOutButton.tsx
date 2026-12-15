'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';

interface SignOutButtonProps {
  redirectTo?: string;
}

export default function SignOutButton({ redirectTo = '/admin/login' }: SignOutButtonProps) {
  const router = useRouter();
  const [errorMessage, setErrorMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSignOut() {
    setIsSubmitting(true);
    setErrorMessage('');

    try {
      const { error } = await createSupabaseBrowserClient().auth.signOut({ scope: 'local' });
      if (error) {
        setErrorMessage('No se pudo cerrar la sesión. Inténtalo de nuevo.');
        return;
      }

      router.replace(redirectTo);
      router.refresh();
    } catch {
      setErrorMessage('No fue posible cerrar la sesión. Inténtalo de nuevo.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={handleSignOut}
        disabled={isSubmitting}
        className="rounded-lg border border-[#383838] px-4 py-2 text-xs font-bold uppercase tracking-wider text-gray-200 transition-colors hover:border-distort-red hover:text-white disabled:opacity-60"
      >
        {isSubmitting ? 'Cerrando sesión…' : 'Cerrar sesión'}
      </button>
      {errorMessage && <p role="alert" className="text-sm text-red-300">{errorMessage}</p>}
    </div>
  );
}
