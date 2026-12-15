import { createServerClient, type SetAllCookies } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { getSupabasePublicConfig } from './lib/supabase/config';

export async function middleware(request: NextRequest) {
  if (request.nextUrl.pathname === '/catalogo') {
    return NextResponse.redirect(new URL('/catalogo', request.url));
  }
  let response = NextResponse.next({ request });
  let config;
  try {
    config = getSupabasePublicConfig();
  } catch {
    // No protected route may render without an authentication provider.
    if (request.nextUrl.pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'Servicio de cuentas no disponible.' }, { status: 503 });
    }
    return NextResponse.rewrite(new URL('/acceso-no-disponible', request.url), {
      headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' },
    });
  }
  const { url, anonKey } = config;
  // Without a Supabase cookie there is no session to refresh. Protected
  // handlers still validate the user and permissions on every request.
  if (!request.cookies.getAll().some(({ name }) => name.startsWith('sb-'))) {
    if (request.nextUrl.pathname === '/cuenta') {
      return NextResponse.redirect(new URL('/cuenta/login', request.url));
    }
    return response;
  }

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: Parameters<SetAllCookies>[0]) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });

        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  await supabase.auth.getUser();
  return response;
}

export const config = {
  matcher: [
    { source: '/catalogo', has: [{ type: 'query', key: 'prenda' }] },
    '/admin/:path*', '/api/admin/:path*', '/cuenta/:path*', '/api/account/:path*',
  ],
};
