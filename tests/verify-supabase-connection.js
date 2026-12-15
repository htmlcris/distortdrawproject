// Verificación integral de conexión real con Supabase (solo lectura, 0 mutaciones, 0 secretos impresos)
const fs = require('fs');
const path = require('path');
const dns = require('dns').promises;
const { createClient } = require('@supabase/supabase-js');

const EXPECTED_URL = 'https://xtmluelsttgoprdyrrwy.supabase.co';
const envPath = path.join(__dirname, '..', '.env.local');

function parseEnv() {
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  const env = {};
  const counts = {};
  for (const l of lines) {
    const t = l.trim();
    if (!t || t.startsWith('#')) continue;
    const eq = t.indexOf('=');
    if (eq === -1) continue;
    const k = t.slice(0, eq).trim();
    const v = t.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    counts[k] = (counts[k] || 0) + 1;
    env[k] = v;
  }
  return { env, counts };
}

(async () => {
  const { env, counts } = parseEnv();
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const secretKey = env.SUPABASE_SECRET_KEY;

  console.log('=== 1. VERIFICACIÓN .env.local (SIN SECRETOS) ===');
  console.log('Variables presentes:', Object.keys(counts).join(', '));
  console.log('Duplicadas:', Object.entries(counts).filter(([, c]) => c > 1).map(([k]) => k).join(', ') || 'ninguna');
  console.log('URL exacta coincide con proyecto confirmado (sin rutas extra):', url === EXPECTED_URL);
  console.log('Anon key presente (sb_publishable_*):', Boolean(anonKey && anonKey.startsWith('sb_publishable_')));
  console.log('Secret key presente (sb_secret_*):', Boolean(secretKey && secretKey.startsWith('sb_secret_')));

  if (url !== EXPECTED_URL || !anonKey || !secretKey) {
    console.error('Configuración .env.local incompleta o URL distinta.');
    process.exit(1);
  }

  console.log('\n=== 2. DNS Y HTTP ===');
  const host = new URL(url).hostname;
  const addrs = await dns.lookup(host, { all: true });
  console.log('DNS OK -> registros IP:', addrs.length);

  const authHealth = await fetch(`${url}/auth/v1/health`, {
    headers: { apikey: anonKey },
    signal: AbortSignal.timeout(10000),
  });
  console.log('GoTrue /auth/v1/health HTTP:', authHealth.status);

  console.log('\n=== 3. VALIDACIÓN REAL DE CLAVES (ANON vs SERVICE_ROLE) Y RLS ===');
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
    'orders',
    'order_items',
    'payment_transactions',
    'order_financial_snapshots',
    'order_tracking_events',
    'expenses',
    'audit_logs',
    'profiles',
    'platform_settings',
  ];

  for (const t of tables) {
    const aRes = await anonClient.from(t).select('*', { count: 'exact', head: true });
    const sRes = await serviceClient.from(t).select('*', { count: 'exact', head: true });
    const aStr = aRes.error ? `BLOQUEADO(${aRes.error.code || aRes.status})` : `OK(rows=${aRes.count})`;
    const sStr = sRes.error ? `BLOQUEADO(${sRes.error.code || sRes.status})` : `OK(rows=${sRes.count})`;
    console.log(`${t.padEnd(28)} | anon: ${aStr.padEnd(20)} | service: ${sStr}`);
  }

  console.log('\n=== 4. CATÁLOGO REAL EN SUPABASE (ANON CON RLS ACTIVO) ===');
  const fetchAllVariants = async () => {
    const pageSize = 1000;
    const all = [];
    let from = 0;
    while (true) {
      const r = await anonClient
        .from('product_variants')
        .select('garment_silhouette, size_or_dimension, color, current_price, is_available')
        .eq('is_available', true)
        .range(from, from + pageSize - 1);
      if (r.error) return { data: null, error: r.error };
      all.push(...(r.data || []));
      if ((r.data || []).length < pageSize) break;
      from += pageSize;
    }
    return { data: all, error: null };
  };

  const [cats, arts, prods, vars, imgs, zones] = await Promise.all([
    anonClient.from('categories').select('slug, name, is_active').order('display_order'),
    anonClient.from('artworks').select('code, slug, title, is_featured').eq('is_active', true).order('sort_order'),
    anonClient.from('products').select('id, garment_silhouette').eq('is_active', true),
    fetchAllVariants(),
    anonClient.from('product_images').select('id', { count: 'exact', head: true }),
    anonClient.from('shipping_zones').select('province, city, rate, is_active'),
  ]);

  console.log('Categorías:', (cats.data || []).map((c) => `${c.name}(${c.slug})`).join(', '));
  console.log('Obras activas (artworks):', arts.data?.length ?? 0);
  console.log('Productos activos (products):', prods.data?.length ?? 0);
  console.log('Variantes disponibles (product_variants):', vars.data?.length ?? 0);
  console.log('Imágenes (product_images):', imgs.count ?? 0);
  console.log('Zonas de envío (shipping_zones):', zones.data?.length ?? 0);

  if (vars.data) {
    const sizeOrder = ['XS', 'S', 'M', 'L', 'XL'];
    const byGarment = {};
    for (const v of vars.data) {
      const g = v.garment_silhouette;
      if (!byGarment[g]) byGarment[g] = { count: 0, colors: new Set(), sizes: new Set(), prices: new Set() };
      byGarment[g].count++;
      byGarment[g].colors.add(v.color);
      byGarment[g].sizes.add(v.size_or_dimension);
      byGarment[g].prices.add(Number(v.current_price).toFixed(2));
    }
    console.log('\nDesglose real por silueta en Supabase:');
    for (const g of ['camiseta-clasica', 'camiseta-oversize', 'hoodie-clasico', 'hoodie-oversize']) {
      const info = byGarment[g];
      if (!info) {
        console.log(`  ${g}: SIN VARIANTES`);
        continue;
      }
      const sizes = [...info.sizes].sort((a, b) => sizeOrder.indexOf(a) - sizeOrder.indexOf(b));
      console.log(
        `  ${g.padEnd(18)} | variantes=${String(info.count).padEnd(4)} | colores=[${[...info.colors].sort().join(', ')}] | tallas=[${sizes.join(', ')}] | precios USD=[${[...info.prices].join(', ')}]`
      );
    }
  }

  console.log('\n=== 5. STORAGE PRIVADO (payment-vouchers) ===');
  const { data: buckets, error: bErr } = await serviceClient.storage.listBuckets();
  if (bErr) {
    console.log('listBuckets ERROR:', bErr.message);
  } else {
    for (const b of buckets || []) {
      console.log(`Bucket: ${b.name} | public=${b.public} | maxBytes=${b.file_size_limit} | mimes=${JSON.stringify(b.allowed_mime_types)}`);
    }
  }

  const anonList = await anonClient.storage.from('payment-vouchers').list('');
  console.log('Anon list payment-vouchers:', anonList.error ? `BLOQUEADO(${anonList.error.message})` : `OK(items=${anonList.data.length})`);
})();
