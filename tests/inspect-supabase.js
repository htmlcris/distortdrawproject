// Script de auditoría segura de Supabase (Etapa 2)
// NUNCA imprime valores de .env.local, claves API, URLs ni secretos.
const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

function loadEnvLocal() {
  const envPath = path.join(__dirname, '..', '.env.local');
  if (!fs.existsSync(envPath)) {
    throw new Error('No se encontró .env.local');
  }
  const env = {};
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    env[key] = val;
  }
  return env;
}

(async () => {
  const env = loadEnvLocal();
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const secretKey = env.SUPABASE_SECRET_KEY;

  console.log('=== 1. VARIABLES DE ENTORNO ===');
  console.log('NEXT_PUBLIC_SUPABASE_URL:', url ? 'PRESENTE' : 'FALTA');
  console.log('NEXT_PUBLIC_SUPABASE_ANON_KEY:', anonKey ? 'PRESENTE' : 'FALTA');
  console.log('SUPABASE_SECRET_KEY:', secretKey ? 'PRESENTE' : 'FALTA');
  console.log('SENDIFICO_API_KEY:', env.SENDIFICO_API_KEY ? 'PRESENTE' : 'NO CONFIGURADA');

  if (!url || !anonKey || !secretKey) {
    console.error('Faltan variables obligatorias de Supabase.');
    process.exit(1);
  }

  const anonClient = createClient(url, anonKey, { auth: { persistSession: false } });
  const serviceClient = createClient(url, secretKey, { auth: { persistSession: false } });

  const tables = [
    'categories',
    'artworks',
    'products',
    'product_variants',
    'product_images',
    'shipping_zones',
    'customers',
    'customer_addresses',
    'shipping_quotes',
    'orders',
    'order_items',
    'payment_transactions',
    'shipments',
    'order_tracking_events',
    'production_batches',
    'production_items',
    'production_exceptions',
    'damaged_stock_logs',
    'expenses',
    'order_financial_snapshots',
    'order_item_adjustments',
    'order_financial_adjustments',
    'audit_logs',
    'notifications',
    'profiles',
    'platform_settings',
  ];

  console.log('\n=== 2. INSPECCIÓN DE TABLAS Y RLS (ANON vs SERVICE_ROLE) ===');
  for (const t of tables) {
    const anonRes = await anonClient.from(t).select('*', { count: 'exact', head: true });
    const svcRes = await serviceClient.from(t).select('*', { count: 'exact', head: true });
    const anonInfo = anonRes.error ? `ERR(${anonRes.error.code || anonRes.error.status || 'denied'})` : `OK(rows=${anonRes.count})`;
    const svcInfo = svcRes.error ? `ERR(${svcRes.error.code || svcRes.error.status || 'denied'})` : `OK(rows=${svcRes.count})`;
    console.log(`${t.padEnd(30)} | anon: ${anonInfo.padEnd(20)} | service: ${svcInfo}`);
  }

  console.log('\n=== 3. MUESTRA DE CATÁLOGO (SERVICE_ROLE) ===');
  const { data: cats } = await serviceClient.from('categories').select('id, name, slug, is_active').limit(10);
  console.log('Categories:', JSON.stringify(cats || []));
  const { data: zones } = await serviceClient.from('shipping_zones').select('id, province, city, rate, is_active').limit(10);
  console.log('Shipping zones:', JSON.stringify(zones || []));

  console.log('\n=== 4. STORAGE (payment-vouchers) ===');
  const { data: buckets, error: bucketsErr } = await serviceClient.storage.listBuckets();
  if (bucketsErr) {
    console.log('listBuckets error:', bucketsErr.message);
  } else {
    console.log('Buckets:', buckets.map((b) => `${b.name} (public=${b.public})`).join(', '));
  }

  // Verificar que anon NO puede listar ni subir a payment-vouchers
  const anonList = await anonClient.storage.from('payment-vouchers').list('');
  console.log('Anon list payment-vouchers:', anonList.error ? `BLOQUEADO(${anonList.error.message})` : `rows=${anonList.data.length}`);

  // Prueba controlada de subida y borrado en payment-vouchers con serviceClient (PNG 1x1 válido)
  const tinyPng = Buffer.from(
    '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
    'hex'
  );
  const testPath = `_audit_test/probe-${Date.now()}.png`;
  const upRes = await serviceClient.storage.from('payment-vouchers').upload(testPath, tinyPng, {
    contentType: 'image/png',
    upsert: false,
  });
  if (upRes.error) {
    console.log('Service upload probe FAILED:', upRes.error.message);
  } else {
    console.log('Service upload probe: OK');
    // Confirmar que URL pública NO sirve el archivo privado
    const { data: pubData } = anonClient.storage.from('payment-vouchers').getPublicUrl(testPath);
    const pubFetch = await fetch(pubData.publicUrl);
    console.log('Public URL access status (esperado 400/403/404):', pubFetch.status);
    // Confirmar signed URL funciona
    const signedRes = await serviceClient.storage.from('payment-vouchers').createSignedUrl(testPath, 30);
    if (signedRes.data?.signedUrl) {
      const signedFetch = await fetch(signedRes.data.signedUrl);
      console.log('Signed URL access status (esperado 200):', signedFetch.status);
    } else {
      console.log('Signed URL error:', signedRes.error?.message);
    }
    // Limpiar archivo de prueba
    const delRes = await serviceClient.storage.from('payment-vouchers').remove([testPath]);
    console.log('Cleanup probe file:', delRes.error ? `ERR(${delRes.error.message})` : 'OK');
  }
})();
