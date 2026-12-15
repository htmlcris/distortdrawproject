// Verificación en vivo de Supabase (DNS, HTTP, RLS anon, 4 tablas del catálogo y desglose de prendas)
// NUNCA imprime URLs, Project Ref ni claves API.
const fs = require('fs');
const path = require('path');
const dns = require('dns').promises;
const { createClient } = require('@supabase/supabase-js');

function loadEnv() {
  const lines = fs.readFileSync(path.join(__dirname, '..', '.env.local'), 'utf8').split(/\r?\n/);
  const env = {};
  for (const l of lines) {
    const t = l.trim();
    if (!t || t.startsWith('#')) continue;
    const eq = t.indexOf('=');
    if (eq === -1) continue;
    env[t.slice(0, eq).trim()] = t.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
  }
  return env;
}

(async () => {
  const env = loadEnv();
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    console.log('CONFIG_ERR: Faltan variables públicas de Supabase.');
    process.exit(1);
  }

  const host = new URL(url).hostname;
  console.log('=== 1. RESOLUCIÓN DNS ===');
  try {
    const addrs = await dns.lookup(host, { all: true });
    console.log(`DNS_OK: ${addrs.length} dirección(es) IP resueltas (${[...new Set(addrs.map(a => 'IPv' + a.family))].join(', ')})`);
  } catch (e) {
    console.log(`DNS_FAIL: ${e.code || 'ERROR'} (el host configurado en NEXT_PUBLIC_SUPABASE_URL no resuelve)`);
    process.exit(2);
  }

  console.log('\n=== 2. RESPUESTA HTTP DEL PROYECTO ===');
  try {
    const res = await fetch(`${url}/rest/v1/`, {
      headers: { apikey: anonKey },
      signal: AbortSignal.timeout(10000),
    });
    console.log(`HTTP_STATUS: ${res.status}`);
  } catch (e) {
    console.log(`HTTP_FAIL: ${e.message}`);
    process.exit(3);
  }

  console.log('\n=== 3. CONSULTAS REALES CON CLAVE PÚBLICA (RLS ACTIVO) ===');
  const supabase = createClient(url, anonKey, { auth: { persistSession: false } });

  const fetchAllVariants = async () => {
    const pageSize = 1000;
    const all = [];
    let from = 0;
    while (true) {
      const res = await supabase
        .from('product_variants')
        .select('id, product_id, garment_silhouette, size_or_dimension, color, current_price, is_available')
        .eq('is_available', true)
        .range(from, from + pageSize - 1);
      if (res.error) return { data: null, error: res.error };
      all.push(...(res.data || []));
      if ((res.data || []).length < pageSize) break;
      from += pageSize;
    }
    return { data: all, error: null };
  };

  const [artRes, prodRes, varRes, imgRes] = await Promise.all([
    supabase
      .from('artworks')
      .select('id, code, slug, title, is_featured, sort_order, is_active')
      .eq('is_active', true)
      .order('sort_order', { ascending: true }),
    supabase
      .from('products')
      .select('id, artwork_id, garment_silhouette, is_active')
      .eq('is_active', true),
    fetchAllVariants(),
    supabase
      .from('product_images')
      .select('product_id, image_url, is_primary, sort_order')
      .order('sort_order', { ascending: true }),
  ]);

  for (const [name, r] of [
    ['artworks', artRes],
    ['products', prodRes],
    ['product_variants', varRes],
    ['product_images', imgRes],
  ]) {
    if (r.error) {
      console.log(`${name.padEnd(18)} | ERROR: code=${r.error.code || ''} msg=${r.error.message}`);
    } else {
      console.log(`${name.padEnd(18)} | OK: ${r.data.length} registros`);
    }
  }

  if (artRes.error || prodRes.error || varRes.error || imgRes.error) {
    process.exit(4);
  }

  console.log('\n=== 4. DESGLOSE REAL DE PRENDAS, COLORES, TALLAS Y PRECIOS ===');
  const byGarment = {};
  for (const v of varRes.data) {
    const g = v.garment_silhouette || 'NULL';
    if (!byGarment[g]) byGarment[g] = { count: 0, colors: new Set(), sizes: new Set(), prices: new Set() };
    byGarment[g].count++;
    byGarment[g].colors.add(v.color);
    byGarment[g].sizes.add(v.size_or_dimension);
    byGarment[g].prices.add(Number(v.current_price).toFixed(2));
  }

  const sizeOrder = ['XS', 'S', 'M', 'L', 'XL'];
  for (const g of ['camiseta-clasica', 'camiseta-oversize', 'hoodie-clasico', 'hoodie-oversize']) {
    const info = byGarment[g];
    if (!info) {
      console.log(`${g.padEnd(18)} | SIN VARIANTES EN SUPABASE`);
      continue;
    }
    const sizes = [...info.sizes].sort((a, b) => sizeOrder.indexOf(a) - sizeOrder.indexOf(b));
    const colors = [...info.colors].sort();
    const prices = [...info.prices].sort((a, b) => Number(a) - Number(b));
    console.log(
      `${g.padEnd(18)} | variantes=${info.count} | colores=[${colors.join(', ')}] | tallas=[${sizes.join(', ')}] | precios USD=[${prices.join(', ')}]`
    );
  }
})();
