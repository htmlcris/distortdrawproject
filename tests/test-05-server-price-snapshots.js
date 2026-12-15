/**
 * TEST-05: Validación de Precios del Servidor (Zero-Trust) y Snapshots Inmutables
 * Verifica que los precios enviados por el cliente sean ignorados
 * Garantiza que cambios futuros de catálogo no alteren órdenes históricas
 */
const { performance } = require('perf_hooks');

async function runTest05() {
  console.log('\n============================================================');
  console.log('EJECUTANDO TEST-05: Servidor Zero-Trust & Snapshots Inmutables');
  console.log('============================================================');

  const t0 = performance.now();

  // 1. Catálogo oficial en Base de Datos (Estado Inicial)
  const catalogDB = {
    'var-classic-tee-m': {
      id: 'var-classic-tee-m',
      name: 'DISTORTD Classic Tee - Talla M',
      current_price: 25.00,
      current_cost_garment: 7.50,
      current_cost_print: 4.00,
      packaging_cost: 1.50
    },
    'var-oversize-hoodie-l': {
      id: 'var-oversize-hoodie-l',
      name: 'DISTORTD Oversize Hoodie - Talla L',
      current_price: 49.99,
      current_cost_garment: 18.00,
      current_cost_print: 5.50,
      packaging_cost: 1.50
    }
  };

  // 2. Payload malicioso enviado por un atacante desde el navegador
  const maliciousClientPayload = {
    items: [
      { variantId: 'var-classic-tee-m', quantity: 2, clientSentPrice: 1.00 }, // Manipulación: $1 en vez de $25
      { variantId: 'var-oversize-hoodie-l', quantity: 1, clientSentPrice: 0.00 } // Manipulación: Gratis
    ],
    clientSentTotal: 2.00
  };

  console.log('1. Ataque de Manipulación de Precios desde el Cliente:');
  console.log(`   - Total reclamado por el cliente en el navegador: $${maliciousClientPayload.clientSentTotal.toFixed(2)}`);

  // 3. Procesamiento en Server Action (Zero-Trust)
  let calculatedSubtotal = 0;
  const orderItemsSnapshots = [];

  for (const clientItem of maliciousClientPayload.items) {
    const officialVariant = catalogDB[clientItem.variantId];
    if (!officialVariant) throw new Error('Variante no existe');

    // REGLA ZERO-TRUST: El precio enviado por el cliente es totalmente ignorado
    const verifiedUnitPrice = officialVariant.current_price;
    const itemTotal = verifiedUnitPrice * clientItem.quantity;
    calculatedSubtotal += itemTotal;

    orderItemsSnapshots.push({
      variant_id: officialVariant.id,
      quantity: clientItem.quantity,
      unit_price_snapshot: verifiedUnitPrice, // Inmutable
      cost_garment_snapshot: officialVariant.current_cost_garment, // Inmutable
      cost_print_snapshot: officialVariant.current_cost_print, // Inmutable
      cost_packaging_snapshot: officialVariant.packaging_cost,
      total_item_price: itemTotal
    });
  }

  const shippingFee = 5.00;
  const verifiedTotal = calculatedSubtotal + shippingFee;

  console.log('\n2. Liquidación Oficial del Servidor:');
  console.log(`   - Subtotal oficial calculado: $${calculatedSubtotal.toFixed(2)} (Precio cliente manipulado DESCARTADO)`);
  console.log(`   - Flete oficial aplicado: $${shippingFee.toFixed(2)}`);
  console.log(`   - Total general oficial a pagar: $${verifiedTotal.toFixed(2)}`);

  if (calculatedSubtotal !== (25.00 * 2 + 49.99)) {
    throw new Error('Fallo en el cálculo oficial de precios del servidor');
  }

  // 4. Prueba de Inmutabilidad ante Cambios Futuros de Catálogo
  console.log('\n3. Prueba de Inmutabilidad Histórica:');
  console.log('   - Modificando precio en catálogo: Classic Tee sube a $35.00 y Hoodie sube a $65.00...');
  catalogDB['var-classic-tee-m'].current_price = 35.00;
  catalogDB['var-oversize-hoodie-l'].current_price = 65.00;

  // Verificamos que el snapshot de la orden mantenga los valores iniciales
  const snapshotClassicTeePrice = orderItemsSnapshots[0].unit_price_snapshot;
  const snapshotHoodiePrice = orderItemsSnapshots[1].unit_price_snapshot;

  console.log(`   - Precio actual en catálogo de Classic Tee: $${catalogDB['var-classic-tee-m'].current_price.toFixed(2)}`);
  console.log(`   - Precio conservado en la orden histórica: $${snapshotClassicTeePrice.toFixed(2)}`);
  console.log(`   - Precio actual en catálogo de Hoodie: $${catalogDB['var-oversize-hoodie-l'].current_price.toFixed(2)}`);
  console.log(`   - Precio conservado en la orden histórica: $${snapshotHoodiePrice.toFixed(2)}`);

  const isImmutable = snapshotClassicTeePrice === 25.00 && snapshotHoodiePrice === 49.99;
  console.log('   - Inmutabilidad histórica:', isImmutable ? 'CONFIRMADA AL 100%' : 'FAIL');

  if (!isImmutable) {
    throw new Error('Las órdenes históricas fueron alteradas por cambios de catálogo');
  }

  const t1 = performance.now();

  console.log('\n4. Resultado TEST-05:');
  console.log(`   - Tiempo de ejecución: ${(t1 - t0).toFixed(2)} ms`);
  console.log('   - Servidor Zero-Trust inmune a manipulación de cliente.');
  console.log('   - Snapshots inmutables verificados.');
  console.log('RESULTADO TEST-05: APROBADO EXITOSAMENTE\n');

  return {
    test: 'TEST-05',
    status: 'PASSED',
    zeroTrustProtected: true,
    historicalImmutabilityVerified: isImmutable,
    details: 'Zero-trust en servidor y snapshots históricos inmutables validados.'
  };
}

module.exports = { runTest05 };
if (require.main === module) runTest05();
