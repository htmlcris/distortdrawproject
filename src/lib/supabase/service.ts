import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { normalizeSupabaseUrl } from './config';

/**
 * Cliente Supabase de backend confiable (server-only).
 * Utiliza SUPABASE_SECRET_KEY exclusivamente en Route Handlers y Server Actions.
 * Nunca debe importarse desde componentes cliente.
 */
export function createSupabaseServiceClient(): SupabaseClient {
  if (typeof window !== 'undefined') {
    throw new Error('createSupabaseServiceClient solo puede ejecutarse en el servidor.');
  }

  const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const secretKey = process.env.SUPABASE_SECRET_KEY?.trim();

  if (!rawUrl || !secretKey) {
    throw new Error('Configuración de servidor de Supabase incompleta.');
  }

  return createClient(normalizeSupabaseUrl(rawUrl), secretKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}

export function isSupabaseServiceConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SECRET_KEY
  );
}
