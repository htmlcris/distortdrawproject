import crypto from 'crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServiceClient } from '@/lib/supabase/service';
import { validateVoucherFile } from '@/lib/security/file-validation';

const TOKEN_HEX_REGEX = /^[a-f0-9]{48}$/i;

function timingSafeHexEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

/**
 * Sube un comprobante de transferencia bancaria al bucket privado `payment-vouchers`.
 * Flujo recuperable V7:
 * 1. Verifica identidad del pedido mediante orderNumber + trackingToken (hash SHA-256).
 * 2. Valida tamaño (<= 5 MB) y firma binaria real (JPG/PNG/WEBP/PDF).
 * 3. Crea payment_transactions en estado SUBMITTED + PENDING_UPLOAD con ruta reservada.
 * 4. Sube el archivo al bucket privado usando SUPABASE_SECRET_KEY (server-only).
 * 5. Marca UPLOADED + voucher_storage_object_path (o FAILED con error saneado).
 *
 * REGLA CRÍTICA: Subir un comprobante NUNCA aprueba el pago. Solo el propietario puede aprobarlo vía RPC.
 */
export async function POST(request: NextRequest) {
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: 'La solicitud debe enviarse como multipart/form-data.' },
      { status: 400 }
    );
  }

  const orderNumber = String(formData.get('orderNumber') || '').trim();
  const trackingToken = String(formData.get('trackingToken') || '').trim().toLowerCase();
  const transactionReference = String(formData.get('transactionReference') || '').trim();
  const amountDeclaredRaw = Number(formData.get('amountDeclared'));
  const file = formData.get('file');

  if (!orderNumber || !TOKEN_HEX_REGEX.test(trackingToken)) {
    return NextResponse.json(
      { error: 'Número de pedido o token de verificación inválido.' },
      { status: 400 }
    );
  }

  if (!Number.isFinite(amountDeclaredRaw) || amountDeclaredRaw <= 0) {
    return NextResponse.json(
      { error: 'Ingresa el monto transferido válido.' },
      { status: 400 }
    );
  }

  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: 'Debes adjuntar el archivo del comprobante bancario.' },
      { status: 400 }
    );
  }

  const arrayBuffer = await file.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);

  const validation = validateVoucherFile(bytes, file.name, file.type);
  if (!validation.valid || !validation.detectedMime || !validation.canonicalExtension) {
    return NextResponse.json(
      { error: validation.error || 'Archivo de comprobante no válido.' },
      { status: 400 }
    );
  }

  let supabase;
  try {
    supabase = createSupabaseServiceClient();
  } catch {
    return NextResponse.json(
      { error: 'El servicio de comprobantes no está disponible.' },
      { status: 503 }
    );
  }

  try {
    const tokenHash = crypto
      .createHash('sha256')
      .update(trackingToken)
      .digest('hex');

    const { data: order, error: orderErr } = await supabase
      .from('orders')
      .select('id, order_number, tracking_token_hash, status, total_amount')
      .eq('order_number', orderNumber)
      .maybeSingle();

    if (
      orderErr ||
      !order ||
      !timingSafeHexEquals(order.tracking_token_hash, tokenHash)
    ) {
      return NextResponse.json(
        { error: 'No se encontró ningún pedido con los datos proporcionados.' },
        { status: 404 }
      );
    }

    if (order.status !== 'PENDING_PAYMENT') {
      return NextResponse.json(
        { error: 'Este pedido ya no admite nuevos comprobantes en su estado actual.' },
        { status: 409 }
      );
    }

    const reservedPath = `vouchers/${order.id}/${crypto.randomUUID()}.${validation.canonicalExtension}`;

    // Paso 1 V7: Crear transacción en estado SUBMITTED + PENDING_UPLOAD
    const { data: paymentRow, error: insertErr } = await supabase
      .from('payment_transactions')
      .insert({
        order_id: order.id,
        bank_destination: 'Banco Pichincha',
        transaction_reference: transactionReference || null,
        voucher_file_path: reservedPath,
        amount_declared: Math.round(amountDeclaredRaw * 100) / 100,
        status: 'SUBMITTED',
        voucher_upload_state: 'PENDING_UPLOAD',
        voucher_upload_attempts: 1,
      })
      .select('id')
      .single();

    if (insertErr || !paymentRow) {
      return NextResponse.json(
        { error: 'No se pudo registrar la transacción de pago.' },
        { status: 500 }
      );
    }

    // Paso 2 V7: Subir comprobante al bucket privado `payment-vouchers`
    const { error: uploadErr } = await supabase.storage
      .from('payment-vouchers')
      .upload(reservedPath, bytes, {
        contentType: validation.detectedMime,
        upsert: false,
      });

    if (uploadErr) {
      await supabase
        .from('payment_transactions')
        .update({
          voucher_upload_state: 'FAILED',
          voucher_upload_error: 'Error al almacenar el comprobante en Storage privado.',
        })
        .eq('id', paymentRow.id);

      return NextResponse.json(
        { error: 'No se pudo almacenar el comprobante. Inténtalo nuevamente.' },
        { status: 502 }
      );
    }

    // Paso 3 V7: Confirmar ruta almacenada y marcar UPLOADED
    const { error: updateErr } = await supabase
      .from('payment_transactions')
      .update({
        voucher_storage_object_path: reservedPath,
        voucher_upload_state: 'UPLOADED',
        voucher_upload_error: null,
      })
      .eq('id', paymentRow.id);

    if (updateErr) {
      return NextResponse.json(
        { error: 'El comprobante se subió pero no pudo confirmarse en base de datos.' },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        paymentId: paymentRow.id,
        orderNumber: order.order_number,
        paymentStatus: 'SUBMITTED',
        uploadState: 'UPLOADED',
        message:
          'Comprobante recibido. Tu pago queda pendiente de verificación manual por el propietario antes de pasar a producción.',
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: 'Error de conexión al procesar el comprobante.' },
      { status: 503 }
    );
  }
}
