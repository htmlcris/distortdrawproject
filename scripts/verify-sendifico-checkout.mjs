// Prueba local. Si Supabase está listo, guarda tarifas con vigencia de 30 minutos.
const input = {
  province: 'Pichincha',
  city: 'Quito',
  streetAddress: 'Dirección de prueba',
  totalGarments: 1,
};

async function quote(territoryBaseId) {
  const response = await fetch('http://localhost:3000/api/shipping/quote', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...input, territoryBaseId }),
    redirect: 'error',
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error('HTTP ' + response.status);
  return response.json();
}

try {
  const first = await quote();
  const parish = first.territories?.find(t => t.name.toUpperCase() === 'IÑAQUITO');
  if (!parish) throw new Error(first.message || 'Iñaquito no disponible');
  const result = await quote(parish.id);
  if (result.status !== 'QUOTED' || !result.rates.length ||
    !result.rates.every(rate => rate.quoteId && Date.parse(rate.expiresAt) > Date.now())) {
    throw new Error(result.message || 'Cotización sin verificar');
  }
  console.log('Iñaquito · tarifas guardadas con ID y vencimiento:', result.rates.length);
} catch (error) {
  console.error('Prueba fallida:', error.message);
  process.exitCode = 1;
}
