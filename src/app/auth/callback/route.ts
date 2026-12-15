import { NextResponse, type NextRequest } from 'next/server';
import type { CookieMethodsServer } from '@supabase/ssr';
import { createSupabaseServerClient } from '@/lib/supabase/server';

const ADMIN_RESET_PATH = '/admin/reset-password';
const ADMIN_LOGIN_INVALID_PATH = '/admin/login?recovery=invalid';
const CUSTOMER_ACCOUNT_PATH = '/cuenta';
const CUSTOMER_RESET_PATH = '/cuenta/nueva-contrasena';
const CUSTOMER_LOGIN_INVALID_PATH = '/cuenta/login?auth=invalid';

const ADMIN_RECOVERY_COOKIE = 'dd_recovery_session';
const CUSTOMER_RECOVERY_COOKIE = 'dd_customer_recovery';

function noStoreRedirect(url: URL) {
  const res = NextResponse.redirect(url);
  res.headers.set('Cache-Control', 'no-store, max-age=0');
  res.headers.set('Pragma', 'no-cache');
  return res;
}

/**
 * Callback seguro de Supabase Auth.
 * - Mantiene intacto el flujo verificado del propietario (`/admin/reset-password` por defecto).
 * - Soporta explícitamente los intents permitidos de clientes (`customer-confirm`, `customer-recovery`).
 * - Ignora cualquier parámetro arbitrario de redirección externa (inmune a open-redirect).
 * - Adjunta las cookies de sesión directamente a la respuesta HTTP de redirección.
 */
export async function GET(request: NextRequest) {
  const callbackUrl = new URL(request.url);
  const code = callbackUrl.searchParams.get('code');
  const tokenHash = callbackUrl.searchParams.get('token_hash');
  const otpType = callbackUrl.searchParams.get('type');
  const intent = callbackUrl.searchParams.get('intent');

  const isCustomerConfirm = intent === 'customer-confirm';
  const isCustomerRecovery = intent === 'customer-recovery';
  const invalidRedirect =
    isCustomerConfirm || isCustomerRecovery
      ? CUSTOMER_LOGIN_INVALID_PATH
      : ADMIN_LOGIN_INVALID_PATH;

  if (callbackUrl.searchParams.has('error')) {
    return noStoreRedirect(new URL(invalidRedirect, request.url));
  }

  const validOtpType =
    otpType === 'recovery' ||
    (isCustomerConfirm && (otpType === 'signup' || otpType === 'email'));

  if (!code && !(tokenHash && validOtpType)) {
    return noStoreRedirect(new URL(invalidRedirect, request.url));
  }

  const pendingCookies: Array<{
    name: string;
    value: string;
    options?: Record<string, unknown>;
  }> = [];

  const cookieMethods: CookieMethodsServer = {
    getAll() {
      return request.cookies.getAll();
    },
    setAll(cookiesToSet) {
      cookiesToSet.forEach(({ name, value, options }) => {
        pendingCookies.push({ name, value, options });
      });
    },
  };

  let supabase;
  try {
    supabase = await createSupabaseServerClient(cookieMethods);
  } catch {
    return noStoreRedirect(new URL(invalidRedirect, request.url));
  }

  let authError: Error | null = null;
  try {
    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      authError = error;
    } else if (tokenHash && otpType === 'recovery') {
      const { error } = await supabase.auth.verifyOtp({
        token_hash: tokenHash,
        type: 'recovery',
      });
      authError = error;
    } else if (tokenHash && isCustomerConfirm && (otpType === 'signup' || otpType === 'email')) {
      const { error } = await supabase.auth.verifyOtp({
        token_hash: tokenHash,
        type: otpType,
      });
      authError = error;
    }
  } catch {
    return noStoreRedirect(new URL(invalidRedirect, request.url));
  }

  if (authError) {
    return noStoreRedirect(new URL(invalidRedirect, request.url));
  }

  const destinationPath = isCustomerConfirm
    ? CUSTOMER_ACCOUNT_PATH
    : isCustomerRecovery
      ? CUSTOMER_RESET_PATH
      : ADMIN_RESET_PATH;

  const response = noStoreRedirect(new URL(destinationPath, request.url));

  for (const c of pendingCookies) {
    response.cookies.set(c.name, c.value, {
      ...(c.options || {}),
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
    });
  }

  if (destinationPath === ADMIN_RESET_PATH) {
    response.cookies.set(ADMIN_RECOVERY_COOKIE, '1', {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/admin/reset-password',
      maxAge: 15 * 60,
    });
  } else if (destinationPath === CUSTOMER_RESET_PATH) {
    response.cookies.set(CUSTOMER_RECOVERY_COOKIE, '1', {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/cuenta/nueva-contrasena',
      maxAge: 15 * 60,
    });
  }

  return response;
}
