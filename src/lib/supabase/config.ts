export function normalizeSupabaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL no tiene un formato de URL válido.');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL debe usar protocolo HTTPS.');
  }

  if (parsed.pathname && parsed.pathname !== '/') {
    console.warn(
      '[supabase-config] NEXT_PUBLIC_SUPABASE_URL incluye una ruta adicional; se normalizó al origen raíz del proyecto.'
    );
  }

  return parsed.origin;
}

export function getSupabasePublicConfig() {
  const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!rawUrl || !anonKey) {
    throw new Error(
      'Faltan NEXT_PUBLIC_SUPABASE_URL o NEXT_PUBLIC_SUPABASE_ANON_KEY.'
    );
  }

  return { url: normalizeSupabaseUrl(rawUrl), anonKey };
}
