import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { requireOwnerApi } from '@/lib/supabase/admin-api';

const exceptionSchema = z.object({
  orderId: z.string().uuid(),
  reason: z.string().trim().min(5).max(500),
  daysAdded: z.number().int().min(0).max(60),
});

const batchSchema = z.object({
  batchNumber: z.string().trim().min(3).max(60),
  artworkCode: z.string().trim().min(2).max(60),
  silhouetteType: z.string().trim().max(60).optional(),
  estimatedCompletionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  workshopNotes: z.string().trim().max(500).optional(),
});

export async function GET() {
  const auth = await requireOwnerApi();
  if (!auth.ok) return auth.response;

  const [batches, exceptions, damaged] = await Promise.all([
    auth.supabase
      .from('production_batches')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50),
    auth.supabase
      .from('production_exceptions')
      .select('*, orders(order_number, estimated_delivery_date)')
      .order('created_at', { ascending: false })
      .limit(50),
    auth.supabase
      .from('damaged_stock_logs')
      .select('*')
      .order('logged_at', { ascending: false })
      .limit(50),
  ]);

  if (batches.error || exceptions.error || damaged.error) {
    return NextResponse.json(
      { error: 'No se pudo consultar la producción del taller.' },
      { status: 500 }
    );
  }

  return NextResponse.json({
    batches: batches.data || [],
    exceptions: exceptions.data || [],
    damagedStock: damaged.data || [],
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireOwnerApi();
  if (!auth.ok) return auth.response;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 });
  }

  if (body.kind === 'exception') {
    const parsed = exceptionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Datos de excepción inválidos.' }, { status: 400 });
    }

    const { data, error } = await auth.supabase
      .from('production_exceptions')
      .insert({
        order_id: parsed.data.orderId,
        reason: parsed.data.reason,
        days_added: parsed.data.daysAdded,
        recorded_by: auth.user.id,
      })
      .select('*')
      .single();

    if (error || !data) {
      return NextResponse.json(
        { error: 'No se pudo registrar la excepción de producción.' },
        { status: 500 }
      );
    }

    return NextResponse.json({ exception: data }, { status: 201 });
  }

  const parsedBatch = batchSchema.safeParse(body);
  if (!parsedBatch.success) {
    return NextResponse.json({ error: 'Datos de lote inválidos.' }, { status: 400 });
  }

  const { data, error } = await auth.supabase
    .from('production_batches')
    .insert({
      batch_number: parsedBatch.data.batchNumber,
      artwork_code: parsedBatch.data.artworkCode,
      silhouette_type: parsedBatch.data.silhouetteType || null,
      estimated_completion_date: parsedBatch.data.estimatedCompletionDate,
      workshop_notes: parsedBatch.data.workshopNotes || null,
    })
    .select('*')
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: 'No se pudo crear el lote de producción.' },
      { status: 500 }
    );
  }

  return NextResponse.json({ batch: data }, { status: 201 });
}
