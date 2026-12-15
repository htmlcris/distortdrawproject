import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedCustomer } from '@/lib/supabase/customer-auth';

const profileUpdateSchema = z.object({
  fullName: z.string().trim().min(2, 'Ingresa tu nombre completo').max(140),
  phone: z.string().trim().min(7, 'Teléfono inválido').max(30).optional().or(z.literal('')),
  idCard: z
    .string()
    .trim()
    .regex(/^[0-9]{10,13}$/, 'Identificación debe tener entre 10 y 13 dígitos')
    .optional()
    .or(z.literal('')),
});

/**
 * Lee el perfil del cliente autenticado (estrictamente limitado a `auth.uid()` vía RLS).
 * Nunca lee ni modifica `public.profiles` ni roles administrativos.
 */
export async function GET() {
  const session = await getAuthenticatedCustomer();
  if (!session.authenticated) {
    return NextResponse.json({ error: 'Sesión requerida.' }, { status: 401 });
  }

  const { data: customer } = await session.supabase
    .from('customers')
    .select('id, full_name, email, phone, id_card, is_guest, created_at')
    .eq('auth_user_id', session.user.id)
    .maybeSingle();

  return NextResponse.json({
    customer: customer || {
      id: null,
      full_name: (session.user.user_metadata?.full_name as string) || '',
      email: session.user.email || '',
      phone: '',
      id_card: '',
      is_guest: false,
    },
  });
}

export async function PATCH(request: NextRequest) {
  const session = await getAuthenticatedCustomer();
  if (!session.authenticated) {
    return NextResponse.json({ error: 'Sesión requerida.' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 });
  }

  const parsed = profileUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Datos de perfil inválidos.', fields: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  const { fullName, phone, idCard } = parsed.data;

  // Verificar si ya existe fila en public.customers para auth.uid()
  const { data: existing } = await session.supabase
    .from('customers')
    .select('id')
    .eq('auth_user_id', session.user.id)
    .maybeSingle();

  if (existing) {
    const { data, error } = await session.supabase
      .from('customers')
      .update({
        full_name: fullName,
        email: session.user.email || null,
        phone: phone || null,
        id_card: idCard || null,
        is_guest: false,
        updated_at: new Date().toISOString(),
      })
      .eq('auth_user_id', session.user.id)
      .select('id, full_name, email, phone, id_card, is_guest')
      .single();

    if (error || !data) {
      return NextResponse.json({ error: 'No se pudo actualizar tu perfil.' }, { status: 500 });
    }
    return NextResponse.json({ customer: data });
  }

  const { data, error } = await session.supabase
    .from('customers')
    .insert({
      auth_user_id: session.user.id,
      full_name: fullName,
      email: session.user.email || null,
      phone: phone || null,
      id_card: idCard || null,
      is_guest: false,
    })
    .select('id, full_name, email, phone, id_card, is_guest')
    .single();

  if (error || !data) {
    return NextResponse.json({ error: 'No se pudo guardar tu perfil de cliente.' }, { status: 500 });
  }

  return NextResponse.json({ customer: data }, { status: 201 });
}
