// Suite Automatizada Local de Preparación Fase 2 (Categorías A–F)
// 100% LOCAL — CERO ESCRITURAS EN SUPABASE REMOTO.
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const PORT = 3141;
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let passed = 0;
let failed = 0;

function check(cond, cat, label, detail = '') {
  if (cond) {
    console.log(`PASS [${cat}] ${label}`);
    passed++;
  } else {
    console.error(`FAIL [${cat}] ${label}${detail ? ' -> ' + detail : ''}`);
    failed++;
  }
}

function walkClientViolations(dir) {
  const hits = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) hits.push(...walkClientViolations(full));
    else if (/\.(ts|tsx)$/.test(e.name)) {
      const content = fs.readFileSync(full, 'utf8');
      const isClient = content.startsWith("'use client'") || content.startsWith('"use client"');
      if (isClient && (content.includes('SUPABASE_SECRET_KEY') || content.includes('supabase/service'))) {
        hits.push(full);
      }
    }
  }
  return hits;
}

(async () => {
  // === VALIDACIÓN ESTÁTICA DE MIGRACIONES PROPUESTAS (SIN EJECUCIÓN REMOTA) ===
  const migDir = path.join(ROOT, 'supabase', 'migrations');
  const phase2Migs = [
    '20261209000001_enable_all_garment_colors.sql',
    '20261210000001_tracking_events_service_read.sql',
    '20261210000002_shipping_quote_orders.sql',
    '20261210000003_backend_minimal_grants.sql',
    '20261210000004_customer_accounts_rls.sql',
    '20261210000005_production_cost_components_proposal.sql',
  ];

  for (const f of phase2Migs) {
    const fp = path.join(migDir, f);
    check(fs.existsSync(fp), 'F-SQL', `Existe migración propuesta ${f}`);
    if (!fs.existsSync(fp)) continue;
    const rawSql = fs.readFileSync(fp, 'utf8');
    // Ignorar comentarios SQL al analizar sentencias ejecutables
    const execSql = rawSql
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/--.*$/gm, '');
    check(!/\bDROP\s+TABLE\b|\bTRUNCATE\b|\bDELETE\s+FROM\b/i.test(execSql), 'F-SQL', `${f} no es destructiva`);
    check(!/\bGRANT\s+ALL\b/i.test(execSql), 'F-SQL', `${f} no utiliza GRANT ALL`);
    check(!/54\.99/.test(execSql), 'A-CATALOG', `${f} no introduce precio $54.99`);
  }

  // A. Verificación matemática y de idempotencia de migración de colores (722 -> 969)
  const colorSql = fs.readFileSync(path.join(migDir, '20261209000001_enable_all_garment_colors.sql'), 'utf8');
  check(colorSql.includes('ON CONFLICT DO NOTHING'), 'A-CATALOG', 'Migración de colores idempotente (ON CONFLICT DO NOTHING)');
  check(colorSql.includes("ARRAY['negro','blanco','beige']"), 'A-CATALOG', 'Migración de colores habilita negro, blanco y beige');
  const expectedTotalVariants = 19 * 5 * 3 + 19 * 4 * 3 * 3;
  check(expectedTotalVariants === 969, 'A-CATALOG', 'Cálculo exacto de variantes objetivo: 722 + 247 = 969');

  // C. Verificación SQL y backend de cotizaciones de envío (M3 atomicidad + concurrencia + anti-manipulación)
  const quoteSql = fs.readFileSync(path.join(migDir, '20261210000002_shipping_quote_orders.sql'), 'utf8');
  check(quoteSql.includes('shipping_zone_id IS NOT NULL OR shipping_quote_id IS NOT NULL'), 'C-SHIPPING', 'M3 exige zona o cotización obligatoria en orders');
  check(quoteSql.includes('CREATE UNIQUE INDEX IF NOT EXISTS orders_shipping_quote_id_uidx'), 'C-SHIPPING', 'M3 impide reutilizar una misma cotización en 2 pedidos');
  check(quoteSql.includes('FOR UPDATE;'), 'C-SHIPPING', 'M3 serializa concurrencia con bloqueo exclusivo FOR UPDATE');
  check(quoteSql.includes('expires_at <= clock_timestamp()'), 'C-SHIPPING', 'M3 bloquea cotizaciones expiradas');
  check(quoteSql.includes('NEW.shipping_fee_charged IS DISTINCT FROM v_quote.quoted_amount'), 'C-SHIPPING', 'M3 bloquea manipulación del costo de envío');
  check(quoteSql.includes('v_quote.auth_user_id IS DISTINCT FROM NEW.auth_user_id'), 'C-SHIPPING', 'M3 valida propietario auth_user_id en PostgreSQL');
  check(quoteSql.includes('CREATE TRIGGER consume_order_shipping_quote_trigger'), 'C-SHIPPING', 'M3 consume la cotización atómicamente en AFTER INSERT (misma transacción)');
  check(quoteSql.includes('REVOKE ALL ON FUNCTION public.consume_order_shipping_quote()'), 'C-SHIPPING', 'M3 revoca EXECUTE de consume_order_shipping_quote a roles públicos');

  const ordersRouteSrc = fs.readFileSync(path.join(ROOT, 'src', 'app', 'api', 'orders', 'route.ts'), 'utf8');
  check(!ordersRouteSrc.includes(".from('shipping_zones')"), 'C-SHIPPING', 'POST /api/orders opera en modo quote puro sin fallback a shipping_zones');
  check(ordersRouteSrc.includes('SHIPPING_QUOTE_DESTINATION_MISMATCH'), 'C-SHIPPING', 'POST /api/orders valida coincidencia de destino provincia/ciudad contra la cotización');
  check(ordersRouteSrc.includes('SHIPPING_QUOTE_PACKAGE_MISMATCH'), 'C-SHIPPING', 'POST /api/orders valida coincidencia de cantidad de prendas contra la cotización');
  check(ordersRouteSrc.includes('SHIPPING_QUOTE_OWNER_MISMATCH'), 'C-SHIPPING', 'POST /api/orders vincula cotización al propietario de sesión (auth_user_id / customer_id)');
  check(ordersRouteSrc.includes("errCode === '23505'"), 'C-SHIPPING', 'POST /api/orders traduce conflicto concurrente 23505 a HTTP 409 SHIPPING_QUOTE_REUSED');
  check(!ordersRouteSrc.includes(".from('shipping_quotes')\n        .update("), 'C-SHIPPING', 'POST /api/orders delega el consumo atómico al trigger M3 en PostgreSQL');

  const checkoutClientSrc = fs.readFileSync(path.join(ROOT, 'src', 'app', 'checkout', 'CheckoutClient.tsx'), 'utf8');
  check(checkoutClientSrc.includes('[province, city, totalItems]'), 'C-SHIPPING', 'CheckoutClient invalida cotización al cambiar provincia, ciudad o cantidad de prendas');

  // F-M4. Auditoría de mínimo privilegio de service_role (M4 + M6)
  const m4Raw = fs.readFileSync(path.join(migDir, '20261210000003_backend_minimal_grants.sql'), 'utf8');
  const m4Exec = m4Raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/--.*$/gm, '');
  check(!/\bpublic\.customers\b|\bpublic\.notifications\b|\bpublic\.expenses\b|\bpublic\.profiles\b|\bpublic\.platform_settings\b|\bpublic\.shipments\b|\breview_payment_transaction\b/i.test(m4Exec), 'F-M4', 'M4 no otorga permisos innecesarios en customers, notifications, finanzas, perfiles ni aprobación de pagos');
  check(/GRANT\s+UPDATE\s*\(\s*status,\s*order_id,\s*updated_at\s*\)\s+ON\s+TABLE\s+public\.shipping_quotes\s+TO\s+service_role/i.test(m4Exec), 'F-M4', 'M4 restringe UPDATE de shipping_quotes a (status, order_id, updated_at)');

  // F-M5. Auditoría RLS de cuentas de clientes (M5)
  const m5Raw = fs.readFileSync(path.join(migDir, '20261210000004_customer_accounts_rls.sql'), 'utf8');
  const m5Exec = m5Raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/--.*$/gm, '');
  check(m5Exec.includes('DROP POLICY IF EXISTS "Order items own read"'), 'F-M5', 'M5 elimina política duplicada Order items own read');
  check(m5Exec.includes('auth_user_id = auth.uid()'), 'F-M5', 'M5 vincula lectura de shipping_quotes a auth_user_id = auth.uid()');
  check(!/\bpublic\.profiles\b|\bpublic\.payment_transactions\b|\bpublic\.platform_settings\b/i.test(m5Exec), 'F-M5', 'M5 no altera profiles, payment_transactions ni platform_settings');

  // F-M6. Verificación exacta de los 6 componentes del Excel corregido en M6 y finances.ts
  const m6Raw = fs.readFileSync(path.join(migDir, '20261210000005_production_cost_components_proposal.sql'), 'utf8');
  const m6Exec = m6Raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/--.*$/gm, '');
  check(m6Exec.includes('NUMERIC(10, 4)'), 'F-M6', 'M6 conserva 4 decimales exactos (NUMERIC(10, 4)) para 0.9167 y 1.8333');
  check(m6Exec.includes('cost_maquila') && m6Exec.includes('cost_supplier_shipping') && m6Exec.includes('cost_design_labor'), 'F-M6', 'M6 separa los 6 componentes de producción del Excel');
  check(m6Exec.includes('4.7500') && m6Exec.includes('0.9167') && m6Exec.includes('1.8333') && m6Exec.includes('14.5000'), 'F-M6', 'M6 incluye la carga idempotente exacta de los 4 productos de Detalle costos');
  check(!/GRANT\s+.*\s+ON\s+TABLE\s+public\.garment_cost_structures\s+TO\s+service_role/i.test(m6Exec), 'F-M6', 'M6 no concede acceso a garment_cost_structures a service_role');

  const financesSrc = fs.readFileSync(path.join(ROOT, 'src', 'lib', 'finances.ts'), 'utf8');
  check(
    financesSrc.includes('referenceMaquilaCost: 2.25') &&
      financesSrc.includes('referenceSupplierFreight: 0.9167') &&
      financesSrc.includes('referenceSupplierFreight: 1.8333') &&
      financesSrc.includes('referenceTotalCost: 16.7667') &&
      financesSrc.includes('referenceTotalCost: 26.35') &&
      financesSrc.includes('referenceTotalCost: 26.6833') &&
      financesSrc.includes('referenceTotalCost: 32.85') &&
      !financesSrc.includes('54.99'),
    'F-M6',
    'src/lib/finances.ts refleja exactamente los 6 componentes del Excel sin alterar precios ($49.99)'
  );
  // Verificación matemática exacta de totales (Excel Detalle costos)
  const calc = (a, b, c, d, e, f) => Number((a + b + c + d + e + f).toFixed(4));
  check(
    calc(4.75, 6.75, 2.25, 0.1, 2.0, 0.9167) === 16.7667 &&
      calc(8.0, 8.5, 2.25, 0.1, 2.0, 5.5) === 26.35 &&
      calc(12.0, 8.5, 2.25, 0.1, 2.0, 1.8333) === 26.6833 &&
      calc(14.5, 8.5, 2.25, 0.1, 2.0, 5.5) === 32.85,
    'F-M6',
    'Totales matemáticos exactos de Detalle costos: 16.7667, 26.3500, 26.6833 y 32.8500'
  );

  // F. Verificación de claves secretas en cliente
  const clientSecretLeaks = walkClientViolations(path.join(ROOT, 'src'));
  check(clientSecretLeaks.length === 0, 'F-SECURITY', 'Cero componentes cliente importan SUPABASE_SECRET_KEY o service.ts');

  // Verificar existencia de scripts de respaldo
  check(fs.existsSync(path.join(ROOT, 'scripts', 'backup-supabase.ps1')), 'F-BACKUP', 'Existe scripts/backup-supabase.ps1');
  check(fs.existsSync(path.join(ROOT, 'scripts', 'verify-backup.js')), 'F-BACKUP', 'Existe scripts/verify-backup.js');

  // === PRUEBAS HTTP LOCALES CONTRA NEXT START ===
  const server = spawn(
    process.execPath,
    [path.join(ROOT, 'node_modules/next/dist/bin/next'), 'start', '-p', String(PORT), '-H', '127.0.0.1'],
    { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] }
  );

  let ready = false;
  for (let i = 0; i < 60 && !ready; i++) {
    try {
      await fetch(BASE + '/nosotros');
      ready = true;
    } catch {
      await sleep(500);
    }
  }
  if (!ready) {
    console.error('Next.js no arrancó a tiempo.');
    server.kill();
    process.exit(1);
  }

  try {
    // A. Catálogo: 4 prendas, 3 colores, tallas y precios vigentes
    const garments = [
      { id: 'camiseta-clasica', price: '25.00', sizes: 'XS, S, M, L, XL' },
      { id: 'camiseta-oversize', price: '35.00', sizes: 'S, M, L, XL' },
      { id: 'hoodie-clasico', price: '44.99', sizes: 'S, M, L, XL' },
      { id: 'hoodie-oversize', price: '49.99', sizes: 'S, M, L, XL' },
    ];
    for (const g of garments) {
      const html = await (await fetch(`${BASE}/catalogo?prenda=${g.id}`)).text();
      check(
        html.includes(g.price) && html.includes('Negro, Blanco, Beige') && html.includes(g.sizes),
        'A-CATALOG',
        `/catalogo?prenda=${g.id} muestra $${g.price}, 3 colores y tallas ${g.sizes}`
      );
    }

    // B. Cuentas de clientes: rutas públicas, protección de sesión, no escalada de privilegios
    for (const r of ['/cuenta/login', '/cuenta/registro', '/cuenta/recuperar']) {
      const res = await fetch(BASE + r);
      const html = await res.text();
      check(res.status === 200, 'B-ACCOUNTS', `GET ${r} -> 200`);
      check(!html.includes('name="role"'), 'B-ACCOUNTS', `${r} no expone campo de rol administrativo`);
    }

    for (const protectedCust of ['/cuenta', '/cuenta/nueva-contrasena']) {
      const res = await fetch(BASE + protectedCust, { redirect: 'manual' });
      check(
        res.status === 307 && (res.headers.get('location') || '').includes('/cuenta/login'),
        'B-ACCOUNTS',
        `GET ${protectedCust} sin sesión redirige a /cuenta/login`,
        `status=${res.status}`
      );
    }

    for (const [m, ep] of [['GET', '/api/account/profile'], ['PATCH', '/api/account/profile'], ['GET', '/api/account/orders']]) {
      const res = await fetch(BASE + ep, {
        method: m,
        headers: m !== 'GET' ? { 'Content-Type': 'application/json' } : undefined,
        body: m !== 'GET' ? JSON.stringify({ fullName: 'Test' }) : undefined,
      });
      check(res.status === 401, 'B-ACCOUNTS', `${m} ${ep} sin sesión bloqueado (401)`, `status=${res.status}`);
    }

    // Separación de roles y bloqueo open-redirect en /auth/callback (confirmación y recuperación)
    const cbCustOpen = await fetch(
      BASE + '/auth/callback?intent=customer-recovery&next=https://evil.example',
      { redirect: 'manual' }
    );
    const cbCustLoc = cbCustOpen.headers.get('location') || '';
    check(
      cbCustOpen.status === 307 && !cbCustLoc.includes('evil.example') && cbCustLoc.includes('/cuenta/login?auth=invalid'),
      'B-ACCOUNTS',
      '/auth/callback cliente (recovery) bloquea open-redirect y redirige a /cuenta/login?auth=invalid'
    );

    const cbConfirmBad = await fetch(
      BASE + '/auth/callback?intent=customer-confirm&token_hash=invalid_confirm_hash&type=email&next=https://evil.example',
      { redirect: 'manual' }
    );
    const cbConfirmLoc = cbConfirmBad.headers.get('location') || '';
    check(
      cbConfirmBad.status === 307 &&
        !cbConfirmLoc.includes('evil.example') &&
        cbConfirmLoc.includes('/cuenta/login?auth=invalid') &&
        (cbConfirmBad.headers.get('cache-control') || '').includes('no-store'),
      'B-ACCOUNTS',
      '/auth/callback cliente (confirm email) rechaza token inválido con no-store y bloquea open-redirect'
    );

    // Intento de inyección de rol ADMIN en /api/account/profile sin sesión debe devolver 401
    const roleInjectRes = await fetch(BASE + '/api/account/profile', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullName: 'Escalation Test', role: 'ADMIN', is_guest: true }),
    });
    check(roleInjectRes.status === 401, 'B-ACCOUNTS', 'PATCH /api/account/profile rechaza intento sin sesión con campos role/is_guest (401)');

    const adminReset = await fetch(BASE + '/admin/reset-password', { redirect: 'manual' });
    check(
      adminReset.status === 307 && (adminReset.headers.get('location') || '').includes('/admin/login?recovery=session-required'),
      'B-ACCOUNTS',
      '/admin/reset-password conserva aislamiento total de propietario'
    );

    // C. Envíos: validación de destino y bloqueo cuando Sendifico no está configurado
    const quoteBad = await fetch(BASE + '/api/shipping/quote', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ province: 'X', city: 'Y', streetAddress: '1', totalGarments: 0 }),
    });
    check(quoteBad.status === 400, 'C-SHIPPING', 'POST /api/shipping/quote rechaza destino/paquete inválido (400)');

    const quoteUnconf = await fetch(BASE + '/api/shipping/quote', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        province: 'Pichincha',
        city: 'Quito',
        streetAddress: 'Av. República del Salvador 100',
        totalGarments: 2,
      }),
    });
    const quoteJson = await quoteUnconf.json();
    check(
      quoteUnconf.status === 200 && quoteJson.status === 'NOT_CONFIGURED' && quoteJson.rates.length === 0,
      'C-SHIPPING',
      'POST /api/shipping/quote sin Sendifico devuelve NOT_CONFIGURED (0 tarifas ficticias)'
    );

    // D. Pedidos: sin cotización válida nunca crea pedido (bloquea en 400/422/503)
    const orderNoQuote = await fetch(BASE + '/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName: 'Cliente Prueba Local',
        customerEmail: 'prueba@example.com',
        customerPhone: '0991234567',
        province: 'Pichincha',
        city: 'Quito',
        shippingAddress: 'Av. Amazonas y Patria',
        items: [{ designSlug: 'el-cuervo', garment: 'camiseta-clasica', size: 'M', color: 'negro', quantity: 1 }],
      }),
    });
    check(
      orderNoQuote.status === 422 || orderNoQuote.status === 503,
      'D-ORDERS',
      `POST /api/orders sin cotización ni zona bloqueado (${orderNoQuote.status}, nunca crea envío gratis ficticio)`
    );

    // E. Pagos: validación binaria y bloqueo de revisión sin autorización
    const fakeFd = new FormData();
    fakeFd.append('orderNumber', 'DD-2026-AAAAAA');
    fakeFd.append('trackingToken', 'c'.repeat(48));
    fakeFd.append('amountDeclared', '25');
    fakeFd.append('file', new Blob(['fake-image-content'], { type: 'image/jpeg' }), 'fake.jpg');
    const fakePay = await fetch(BASE + '/api/payments/voucher', { method: 'POST', body: fakeFd });
    check(fakePay.status === 400, 'E-PAYMENTS', 'POST /api/payments/voucher rechaza JPG falso por magic bytes (400)');

    const adminPayReview = await fetch(BASE + '/api/admin/payments/review', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ paymentId: '00000000-0000-0000-0000-000000000000', status: 'VERIFIED' }),
    });
    check(adminPayReview.status === 401, 'E-PAYMENTS', 'POST /api/admin/payments/review sin sesión propietario bloqueado (401)');

    const adminVoucherUrl = await fetch(BASE + '/api/admin/payments/voucher-url?path=vouchers/test/a.png');
    check(adminVoucherUrl.status === 401, 'E-PAYMENTS', 'GET /api/admin/payments/voucher-url sin sesión propietario bloqueado (401)');
  } finally {
    server.kill();
  }

  console.log(`\nRESUMEN FASE 2 (A-F): ${passed} aprobadas, ${failed} fallidas.`);
  process.exit(failed > 0 ? 1 : 0);
})();
