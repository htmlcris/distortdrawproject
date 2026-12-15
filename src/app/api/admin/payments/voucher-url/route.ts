import { NextResponse, type NextRequest } from 'next/server';
import { requireOwnerApi } from '@/lib/supabase/admin-api';

/**
 * Genera una URL firmada temporal (60 segundos) para que el propietario visualice
 * un comprobante almacenado en el bucket privado `payment-vouchers`.
 */
export async function GET(request: NextRequest) {
  const auth = await requireOwnerApi();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const objectPath = searchParams.get('path')?.trim();

  if (!objectPath || !objectPath.startsWith('vouchers/') || objectPath.includes('..')) {
    return NextResponse.json(
      { error: 'Ruta de comprobante inválida.' },
      { status: 400 }
    );
  }

  const { data, error } = await auth.supabase.storage
    .from('payment-vouchers')
    .createSignedUrl(objectPath, 60);

  if (error || !data?.signedUrl) {
    return NextResponse.json(
      { error: 'No se pudo generar la URL temporal del comprobante.' },
      { status: 404 }
    );
  }

  return NextResponse.json({ signedUrl: data.signedUrl, expiresInSeconds: 60 });
}
