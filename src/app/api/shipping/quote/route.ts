import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import {
  estimatePackageDimensions,
  quoteShippingWithSendifico,
  type CarrierRateOption,
} from '@/lib/shipping/sendifico';
import { createSupabaseServiceClient } from '@/lib/supabase/service';
import { createSupabaseServerClient } from '@/lib/supabase/server';

const QUOTE_TTL_MINUTES = 30;

const quoteSchema = z.object({
  province: z.string().trim().min(2, 'Ingresa la provincia').max(80),
  city: z.string().trim().min(2, 'Ingresa la ciudad o cantón').max(80),
  streetAddress: z.string().trim().min(5, 'Ingresa la dirección').max(250),
  territoryBaseId: z.string().min(1).max(512).optional(),
  postalCode: z.string().trim().max(20).optional(),
  totalGarments: z.number().int().min(1).max(50),
});

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Cuerpo JSON inválido.' },
      { status: 400 }
    );
  }

  const parsed = quoteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: 'Datos de destino incompletos o inválidos.',
        fields: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const { province, city, streetAddress, postalCode, totalGarments } = parsed.data;
  const pkg = estimatePackageDimensions(totalGarments);

  const result = await quoteShippingWithSendifico(
    { province, city, streetAddress, postalCode, territoryBaseId: parsed.data.territoryBaseId },
    pkg
  );

  // Si Sendifico devolvió tarifas reales, persistir cada cotización verificable en public.shipping_quotes
  // con vencimiento explícito (30 min) para impedir manipulación de precio en el checkout.
  let persistedRates: CarrierRateOption[] = [];
  let storageCode = 'INCOMPLETE_RESULT';
  if (result.status === 'QUOTED' && result.rates.length > 0) {
    try {
      const supabase = createSupabaseServiceClient();
      const expiresAt = new Date(Date.now() + QUOTE_TTL_MINUTES * 60 * 1000).toISOString();

      let authUserId: string | null = null;
      let customerId: string | null = null;
      try {
        const ssrSupabase = await createSupabaseServerClient();
        const { data: authData } = await ssrSupabase.auth.getUser();
        if (authData?.user) {
          authUserId = authData.user.id;
          const { data: cust } = await supabase
            .from('customers')
            .select('id')
            .eq('auth_user_id', authUserId)
            .maybeSingle();
          if (cust?.id) customerId = cust.id;
        }
      } catch {
        // Invitado sin sesión
      }

      const rows = result.rates.map((r) => ({
        provider: 'SENDIFICO',
        auth_user_id: authUserId,
        customer_id: customerId,
        destination_province: province,
        destination_city: city,
        destination_address: streetAddress,
        carrier_code: r.carrierCode,
        carrier_name: r.carrierName,
        service_name: r.serviceName,
        estimated_days: r.estimatedDays || null,
        quoted_amount: r.rateUsd,
        currency: 'USD',
        status: 'QUOTED',
        expires_at: expiresAt,
        package_snapshot: pkg,
        request_payload: { province, city, postalCode, totalGarments, destination: result.destination },
        response_payload: r,
      }));

      const { data: savedQuotes, error: saveErr } = await supabase
        .from('shipping_quotes')
        .insert(rows)
        .select('id, carrier_code, service_name, expires_at');

      if (saveErr) {
        storageCode = saveErr.code;
      } else if (savedQuotes && savedQuotes.length > 0) {
        persistedRates = result.rates.map((r) => {
          const match = savedQuotes.find(
            (sq) => sq.carrier_code === r.carrierCode && sq.service_name === r.serviceName
          );
          return {
            ...r,
            quoteId: match?.id,
            expiresAt: match?.expires_at || expiresAt,
          };
        });
      }
    } catch {
      storageCode = 'SERVICE_UNAVAILABLE';
    }
  }

  if (result.status === 'QUOTED' && (!persistedRates.length || persistedRates.some(r => !r.quoteId))) {
    const schemaIssue = ['42703', 'PGRST204', '42501', '42P01'].includes(storageCode);
    console.error('[shipping/quote] shipping_quotes', storageCode,
      schemaIssue ? 'Revisar migraciones de cotizaciones y permisos del backend.' : 'Error de persistencia.');
    return NextResponse.json({
      ...result, status: 'PROVIDER_ERROR', rates: [],
      message: schemaIssue
        ? 'La cotización en línea está temporalmente fuera de servicio. Inténtalo más tarde.'
        : 'No pudimos guardar la cotización. Vuelve a intentarlo.',
    });
  }

  return NextResponse.json(
    {
      ...result,
      rates: persistedRates,
      packageEstimate: pkg,
    },
    { status: 200 }
  );
}
