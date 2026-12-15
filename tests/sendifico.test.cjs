const assert = require('node:assert/strict');
const test = require('node:test');
const ts = require('typescript');
const fs = require('node:fs');

// Aislar las llamadas del proveedor y el entorno de Next sin cargar .env.
const source = fs.readFileSync('src/lib/shipping/sendifico.ts', 'utf8');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
});
const shipping = {};
const env = {};
const calls = [];
const responses = [];
async function mockFetch(url, options) {
  calls.push({ url, headers: options.headers, body: options.body && JSON.parse(options.body) });
  const payload = responses.shift();
  if (!payload) throw Error('Petición inesperada');
  return Response.json({ payload });
}
new Function('exports', 'require', 'process', 'fetch', outputText)(
  shipping, name => name === 'server-only' ? {} : require(name), { env }, mockFetch
);
const pkg = shipping.estimatePackageDimensions(2);
const dest = { province: 'Manabi', city: 'Manta', streetAddress: 'Calle de prueba' };
const quote = () => shipping.quoteShippingWithSendifico(dest, pkg);

test('Cotización por parroquia y tarifa final en USD', async () => {
  assert.equal((await quote()).status, 'NOT_CONFIGURED');
  assert.equal(calls.length, 0);
  env.SENDIFICO_API_KEY = 'test';
  env.SENDIFICO_SENDER_ADDRESS_ID = '45';
  responses.push({ data: ['MANTA','TARQUI'].map(name => ({
    territory1Name: 'MANABÍ', territory2Name: 'MANTA', territory3Name: name, territoryBaseId: 'id-' + name,
  })) });
  assert.equal((await quote()).territories.length, 2);
  dest.territoryBaseId = 'otro';
  assert.equal((await quote()).status, 'SELECT_TERRITORY');
  dest.territoryBaseId = 'id-TARQUI';
  const rate = { available: true, quotationId: 12, currency: 'USD', priceTotal: 4.75,
    priceSubtotal: 4, estimateDays: 2, carrierToken: 'ec_laar' };
  responses.push({ pageCount: 1, data: [{ addressId: 45, country: 'EC', addressType: 'sender', territoryBaseId: 'origin' }] },
    { data: [rate, { ...rate, available: false }, { ...rate, currency: 'EUR' }] });
  const result = await quote();
  assert.deepEqual(result.rates.map(r => r.rateUsd), [4.75]);
  assert.equal(calls.length, 3);
  const last = calls.at(-1);
  assert.equal(last.url, 'https://api.sendifico.com/api/public/quotation');
  assert.equal(last.headers['x-api-key'], 'test');
  assert.equal(last.headers['x-sendifico-country'], 'EC');
  assert.equal(last.headers['x-sendifico-api-version'], '2026-01-01');
  assert.deepEqual(last.body, { senderAddress: { country: 'EC', territoryBaseId: 'origin' },
    recipientAddress: { country: 'EC', territoryBaseId: 'id-TARQUI' },
    parcel: { weight: 1, length: 32, width: 26, height: 14 }, goodsCurrency: 'USD' });
  assert.equal(shipping.estimatePackageDimensions(1).weightKg, 1);
  assert.equal(shipping.estimatePackageDimensions(3).weightKg, 1.35);
  responses.push({ data: [{ available: false }] });
  assert.equal((await quote()).status, 'NO_COVERAGE');
  assert.equal((await quote()).status, 'PROVIDER_ERROR');
});

test('Borrador, bloqueo de duplicados y consulta por shipmentId', async () => {
  env.SENDIFICO_API_KEY = 'test';
  env.SENDIFICO_SENDER_ADDRESS_ID = '45';
  const rows = {
    orders: { status: 'PACKAGED', customer_phone: '0999999999', customer_name: 'Prueba',
      shipping_address: 'Calle 1', order_items: [{ quantity: 2 }] },
    shipping_quotes: { request_payload: { destination: { id: 'id-TARQUI' }, totalGarments: 2 } },
  };
  const db = { from: table => ({
    select() { return this; }, eq() { return this; }, limit() { return this; },
    single: () => ({ data: rows[table] }), maybeSingle: () => ({ data: rows[table] }),
    insert: row => { rows[table] = row; return {}; },
  }) };
  const draft = () => shipping.createShipmentDraft(db, 'order1');
  assert.equal((await draft()).status, 'PAYMENT_REQUIRED');
  rows.payment_transactions = { id: 1 };
  responses.push({ shipmentId: 89, isPaid: false });
  assert.equal((await draft()).status, 'DRAFT');
  assert.equal(calls.at(-1).body.extId, 'order1');
  assert.equal(calls.at(-1).body.recipientAddress.phone, '+593999999999');
  assert.equal(rows.shipments.status, 'PENDING');
  assert.equal((await draft()).status, 'ALREADY_EXISTS');
  responses.push({ shipmentId: 89, trackingNumber: 'ABC', status: 'inTransit' });
  assert.equal((await shipping.querySendificoTracking('89')).trackingNumber, 'ABC');
  assert.ok(calls.at(-1).url.endsWith('/shipment/89'));
  assert.ok(!calls.some(call => call.url.includes('purchase')));
});
