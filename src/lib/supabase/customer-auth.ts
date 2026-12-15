import 'server-only';
import { cookies } from 'next/headers';
import type { User } from '@supabase/supabase-js';
import { createSupabaseServerClient } from './server';

export type CustomerSessionResult =
  | { authenticated: true; user: User; supabase: Awaited<ReturnType<typeof createSupabaseServerClient>> }
  | { authenticated: false };

/**
 * Obtiene la sesión autenticada del cliente.
 * Separado completamente del flujo propietario (`verifyOwnerAccess`).
 * Un cliente autenticado nunca adquiere privilegios administrativos.
 */
export async function getAuthenticatedCustomer(): Promise<CustomerSessionResult> {
  if (!(await cookies()).getAll().some(({ name }) => name.startsWith('sb-'))) {
    return { authenticated: false };
  }
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return { authenticated: false };
  }

  return { authenticated: true, user, supabase };
}
