// node --env-file=.env scripts/sendifico-senders.mjs
const key = process.env.SENDIFICO_API_KEY?.trim();
if (!key) {
  console.error('Falta SENDIFICO_API_KEY en el entorno del servidor.');
  process.exit(1);
}

try {
  let found = false;
  for (let page = 1; ; page++) {
    const response = await fetch('https://api.sendifico.com/api/public/address?page=' + page, {
      headers: {
        'x-api-key': key,
        'x-sendifico-country': 'EC',
        'x-sendifico-api-version': '2026-01-01',
      },
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const { payload } = await response.json();
    for (const item of payload.data) {
      if (item.addressType === 'sender' && item.country === 'EC') {
        found = true;
        console.log('ID', item.addressId, '· Territorio', item.territoryBaseId);
      }
    }
    if (!Number.isInteger(payload.pageCount) || page >= payload.pageCount) break;
  }
  if (!found) console.log('Registra un remitente en Ecuador en tu cuenta de Sendifico.');
} catch (error) {
  console.error('No se pudieron consultar los remitentes.', /^HTTP \d+$/.test(error.message) ? error.message : '');
  process.exitCode = 1;
}
