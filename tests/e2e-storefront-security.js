// Pruebas automatizadas de extremo a extremo y seguridad (Etapa 11)
// Verifica rutas storefront, /nosotros, /rastreo, /checkout, APIs de pedidos,
// cotización Sendifico, validación binaria de comprobantes y protección de /api/admin/*.
// NO crea compras, transferencias ni guías comerciales reales.
const { spawn } = require('child_process');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const PORT = 3129;
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let passed = 0;
let failed = 0;

function assert(condition, label, detail = '') {
  if (condition) {
    console.log(`PASS  ${label}`);
    passed++;
  } else {
    console.error(`FAIL  ${label}${detail ? ' -> ' + detail : ''}`);
    failed++;
  }
}

(async () => {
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
    console.error('Server did not start in time');
    server.kill();
    process.exit(1);
  }

  try {
    // 1. Páginas públicas nuevas y existentes
    for (const route of ['/', '/explorar', '/catalogo', '/nosotros', '/rastreo', '/checkout', '/producto/el-cuervo']) {
      const res = await fetch(BASE + route);
      assert(res.status === 200, `GET ${route} retorna 200`, `status=${res.status}`);
    }

    // 2. Verificar que /nosotros contiene lema y botón ¿QUÉ SOMOS? en navbar
    const nosotrosHtml = await (await fetch(BASE + '/nosotros')).text();
    assert(
      nosotrosHtml.toLowerCase().includes('en la distorsión también hay belleza'),
      '/nosotros contiene lema oficial'
    );
    assert(nosotrosHtml.includes('¿QUÉ SOMOS?'), 'Navbar incluye enlace ¿QUÉ SOMOS?');

    // 3. Verificar que no existen afirmaciones no verificadas en ficha de producto
    const prodHtml = await (await fetch(BASE + '/producto/ojo-del-tiempo')).text();
    assert(!prodHtml.includes('Diseño Registrado'), 'Retirada insignia "Diseño Registrado"');
    assert(!prodHtml.includes('100% Hecho a Mano'), 'Retirada afirmación "100% Hecho a Mano"');

    // 3b. Verificar los 4 tipos de prendas, sus colores (Negro, Blanco, Beige), tallas y precios diferenciados
    const garmentExpectations = [
      { id: 'camiseta-clasica', price: '25.00', sizes: 'XS, S, M, L, XL', colors: 'Negro, Blanco, Beige' },
      { id: 'camiseta-oversize', price: '35.00', sizes: 'S, M, L, XL', colors: 'Negro, Blanco, Beige' },
      { id: 'hoodie-clasico', price: '44.99', sizes: 'S, M, L, XL', colors: 'Negro, Blanco, Beige' },
      { id: 'hoodie-oversize', price: '49.99', sizes: 'S, M, L, XL', colors: 'Negro, Blanco, Beige' },
    ];
    for (const g of garmentExpectations) {
      const catHtml = await (await fetch(`${BASE}/catalogo?prenda=${g.id}`)).text();
      assert(catHtml.includes(g.price), `/catalogo?prenda=${g.id} muestra precio $${g.price}`);
      assert(catHtml.includes(g.colors), `/catalogo?prenda=${g.id} muestra colores ${g.colors}`);
      assert(catHtml.includes(g.sizes), `/catalogo?prenda=${g.id} muestra tallas ${g.sizes}`);

      const detHtml = await (await fetch(`${BASE}/producto/el-cuervo?prenda=${g.id}`)).text();
      assert(detHtml.includes(g.price), `/producto/el-cuervo?prenda=${g.id} muestra precio $${g.price}`);
      assert(
        detHtml.includes('Seleccionar color Negro Profundo') &&
          detHtml.includes('Seleccionar color Blanco Puro') &&
          detHtml.includes('Seleccionar color Beige Tierra'),
        `/producto/el-cuervo?prenda=${g.id} ofrece los 3 colores (Negro, Blanco, Beige)`
      );
    }

    // 4. Seguridad de /api/admin/* sin sesión (debe rechazar con 401/403)
    for (const apiPath of [
      '/api/admin/orders',
      '/api/admin/payments/review',
      '/api/admin/catalog',
      '/api/admin/production',
      '/api/admin/shipments',
      '/api/admin/finances',
      '/api/admin/customers',
    ]) {
      const res = await fetch(BASE + apiPath);
      assert(
        res.status === 401 || res.status === 403,
        `GET ${apiPath} sin sesión bloqueado`,
        `status=${res.status}`
      );
    }

    // 5. /api/tracking: GET rechazado (405) y POST con token inválido retorna 404 uniforme
    const trackGet = await fetch(BASE + '/api/tracking?token=abc');
    assert(trackGet.status === 405, 'GET /api/tracking rechazado (405)', `status=${trackGet.status}`);

    const trackBad = await fetch(BASE + '/api/tracking', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderNumber: 'DD-2026-000000', trackingToken: 'invalid' }),
    });
    assert(trackBad.status === 404, 'POST /api/tracking token inválido retorna 404 uniforme', `status=${trackBad.status}`);

    // 6. /api/shipping/quote: valida Zod (400) y con datos válidos retorna NOT_CONFIGURED sin inventar tarifa
    const quoteBad = await fetch(BASE + '/api/shipping/quote', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ province: 'P' }),
    });
    assert(quoteBad.status === 400, 'POST /api/shipping/quote rechaza payload inválido (400)', `status=${quoteBad.status}`);

    const quoteRes = await fetch(BASE + '/api/shipping/quote', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        province: 'Pichincha',
        city: 'Quito',
        streetAddress: 'Av. Amazonas y Naciones Unidas',
        totalGarments: 2,
      }),
    });
    const quoteJson = await quoteRes.json();
    assert(quoteRes.status === 200, 'POST /api/shipping/quote responde 200', `status=${quoteRes.status}`);
    assert(
      quoteJson.status === 'NOT_CONFIGURED' && Array.isArray(quoteJson.rates) && quoteJson.rates.length === 0,
      'Sendifico sin credenciales no inventa tarifas (NOT_CONFIGURED, 0 tarifas)',
      JSON.stringify(quoteJson.status)
    );

    // 7. /api/orders: rechaza payload inválido con 400
    const orderBad = await fetch(BASE + '/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ customerName: 'A', items: [] }),
    });
    assert(orderBad.status === 400, 'POST /api/orders rechaza payload inválido (400)', `status=${orderBad.status}`);

    // 8. /api/payments/voucher: rechaza archivo falso (texto plano renombrado a .png)
    const fd = new FormData();
    fd.append('orderNumber', 'DD-2026-AAAAAA');
    fd.append('trackingToken', 'a'.repeat(48));
    fd.append('amountDeclared', '30');
    fd.append('file', new Blob(['esto no es un png real'], { type: 'image/png' }), 'fake.png');
    const voucherRes = await fetch(BASE + '/api/payments/voucher', { method: 'POST', body: fd });
    assert(
      voucherRes.status === 400,
      'POST /api/payments/voucher rechaza archivo con magic bytes falsos (400)',
      `status=${voucherRes.status}`
    );
  } finally {
    server.kill();
  }

  console.log(`\nRESUMEN E2E/SEGURIDAD: ${passed} aprobadas, ${failed} fallidas.`);
  process.exit(failed > 0 ? 1 : 0);
})();
