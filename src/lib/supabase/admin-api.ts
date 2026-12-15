import 'server-only';
import { NextResponse } from 'next/server';
import { verifyOwnerAccess } from './owner-auth';
import { createSupabaseServerClient } from './server';
import type { SupabaseClient, User } from '@supabase/supabase-js';

export type AdminApiAuthResult =
  | { ok: true; supabase: SupabaseClient; user: User }
  | { ok: false; response: NextResponse };

export async function requireOwnerApi(): Promise<AdminApiAuthResult> {
  const access = await verifyOwnerAccess();

  if (access.status === 'unauthenticated') {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Autenticación requerida.' },
        { status: 401 }
      ),
    };
  }

  if (access.status !== 'owner') {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Acceso restringido al propietario autorizado.' },
        { status: 403 }
      ),
    };
  }

  const supabase = await createSupabaseServerClient();
  return { ok: true, supabase, user: access.user };
}
