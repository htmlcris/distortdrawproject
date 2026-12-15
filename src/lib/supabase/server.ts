import { createServerClient, type CookieMethodsServer } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { getSupabasePublicConfig } from './config';

export async function createSupabaseServerClient(cookieMethods?: CookieMethodsServer) {
  let resolvedCookieMethods = cookieMethods;
  if (!resolvedCookieMethods) {
    const cookieStore = await cookies();
    resolvedCookieMethods = {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // En Server Components las cookies son de solo lectura; middleware.ts persiste la rotación.
        }
      },
    };
  }

  const { url, anonKey } = getSupabasePublicConfig();

  return createServerClient(url, anonKey, {
    cookies: resolvedCookieMethods,
  });
}
