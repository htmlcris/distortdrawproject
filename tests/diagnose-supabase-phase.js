// Diagnóstico integral de conexión Supabase (Sección 1)
// NUNCA imprime valores de variables, URLs, project refs ni claves API.
const fs = require('fs');
const path = require('path');
const dns = require('dns').promises;

const ROOT = path.join(__dirname, '..');

function analyzeEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return null;
  const raw = fs.readFileSync(filePath);
  const hasBom = raw.length >= 3 && raw[0] === 0xef && raw[1] === 0xbb && raw[2] === 0xbf;
  const text = raw.toString('utf8').replace(/^\uFEFF/, '');
  const lines = text.split(/\r?\n/);

  const seen = new Map();
  const duplicates = [];
  const entries = {};

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const rawVal = trimmed.slice(eq + 1);
    const val = rawVal.trim().replace(/^["']|["']$/g, '');
    if (seen.has(key)) duplicates.push(key);
    seen.set(key, (seen.get(key) || 0) + 1);
    entries[key] = {
      length: val.length,
      hasLeadingOrTrailingSpaceInRaw: rawVal !== rawVal.trim(),
      hasTrailingSlash: val.endsWith('/'),
      value: val,
    };
  }

  return {
    mtime: fs.statSync(filePath).mtime.toISOString(),
    hasBom,
    keys: [...seen.keys()],
    duplicates,
    entries,
  };
}

(async () => {
  console.log('=== 1. ARCHIVOS .env* EN EL PROYECTO ===');
  const rootFiles = fs.readdirSync(ROOT).filter((f) => f.startsWith('.env'));
  console.log('Archivos .env* detectados:', rootFiles.join(', ') || 'ninguno');

  const envPath = path.join(ROOT, '.env.local');
  const info = analyzeEnvFile(envPath);
  if (!info) {
    console.log('ERROR: No existe .env.local');
    process.exit(1);
  }

  console.log('Última modificación .env.local:', info.mtime);
  console.log('UTF-8 BOM presente:', info.hasBom);
  console.log('Variables definidas (solo nombres):', info.keys.join(', '));
  console.log('Variables duplicadas:', info.duplicates.length > 0 ? info.duplicates.join(', ') : 'ninguna');

  const contradictory = info.keys.filter((k) =>
    ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'].includes(k)
  );
  console.log('Variables potencialmente contradictorias/duplicadas:', contradictory.length > 0 ? contradictory.join(', ') : 'ninguna');

  const urlEntry = info.entries.NEXT_PUBLIC_SUPABASE_URL;
  const anonEntry = info.entries.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const secretEntry = info.entries.SUPABASE_SECRET_KEY;

  console.log('\n=== 2. VALIDACIÓN DE FORMATO (SIN EXPONER VALORES) ===');
  if (!urlEntry || !urlEntry.value) {
    console.log('URL_FORMAT: FALTA NEXT_PUBLIC_SUPABASE_URL');
    process.exit(1);
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(urlEntry.value);
  } catch {
    console.log('URL_FORMAT: INVALIDA (no parsea como URL)');
    process.exit(1);
  }

  const hostParts = parsedUrl.hostname.split('.');
  const projectRef = hostParts[0] || '';
  const isStandardSupabaseDomain =
    parsedUrl.protocol === 'https:' &&
    hostParts.length === 3 &&
    hostParts[1] === 'supabase' &&
    hostParts[2] === 'co';
  const refMatchesStandardPattern = /^[a-z]{20}$/.test(projectRef);

  console.log('Protocolo HTTPS:', parsedUrl.protocol === 'https:');
  console.log('Dominio *.supabase.co estándar:', isStandardSupabaseDomain);
  console.log('Longitud project ref:', projectRef.length, '| Formato estándar 20 minúsculas [a-z]:', refMatchesStandardPattern);
  console.log('Pathname vacío (/):', parsedUrl.pathname === '/');
  console.log('Pathname length:', parsedUrl.pathname.length, '| Segmentos extra:', parsedUrl.pathname.split('/').filter(Boolean).length, '| Es ruta API (/rest/v1 o /auth/v1):', /^\/(rest|auth|storage)\/v\d+\/?$/.test(parsedUrl.pathname), '| Tiene query:', Boolean(parsedUrl.search), '| Tiene hash:', Boolean(parsedUrl.hash));
  console.log('Espacios extra en raw:', urlEntry.hasLeadingOrTrailingSpaceInRaw);
  console.log('Formato anon key:', anonEntry ? (anonEntry.value.startsWith('sb_publishable_') ? 'sb_publishable_*' : anonEntry.value.startsWith('eyJ') ? 'JWT legacy (eyJ*)' : 'desconocido') : 'FALTA');
  console.log('Formato secret key:', secretEntry ? (secretEntry.value.startsWith('sb_secret_') ? 'sb_secret_*' : secretEntry.value.startsWith('eyJ') ? 'JWT legacy (eyJ*)' : 'desconocido') : 'FALTA');

  // Si alguna clave es JWT legacy, verificar si el claim `ref` coincide con el hostname (sin imprimir ninguno)
  for (const [label, entry] of [['anon', anonEntry], ['secret', secretEntry]]) {
    if (entry && entry.value.startsWith('eyJ')) {
      try {
        const payload = JSON.parse(Buffer.from(entry.value.split('.')[1], 'base64url').toString('utf8'));
        console.log(`JWT ${label} ref coincide con hostname:`, payload.ref === projectRef);
      } catch {
        console.log(`JWT ${label}: no decodificable`);
      }
    }
  }

  console.log('\n=== 3. DIAGNÓSTICO DNS (SISTEMA + 8.8.8.8 + 1.1.1.1) ===');
  const host = parsedUrl.hostname;
  const checkDnsWithServer = async (serverLabel, serverIp) => {
    const resolver = new dns.Resolver();
    if (serverIp) resolver.setServers([serverIp]);
    try {
      const a = await resolver.resolve4(host);
      console.log(`DNS ${serverLabel}: OK (A records=${a.length})`);
      return true;
    } catch (errA) {
      try {
        const aaaa = await resolver.resolve6(host);
        console.log(`DNS ${serverLabel}: OK (AAAA records=${aaaa.length})`);
        return true;
      } catch (err6) {
        console.log(`DNS ${serverLabel}: FAIL (A=${errA.code}, AAAA=${err6.code})`);
        return false;
      }
    }
  };

  // Control: verificar que supabase.co y api.supabase.com sí resuelven (descartar falla general de internet/DNS)
  try {
    const ctrl = await dns.lookup('supabase.co');
    console.log('DNS Control (supabase.co): OK (familia IPv' + ctrl.family + ')');
  } catch (e) {
    console.log('DNS Control (supabase.co): FAIL (' + e.code + ')');
  }

  const okSys = await checkDnsWithServer('Sistema', null);
  const okGoogle = await checkDnsWithServer('Google 8.8.8.8', '8.8.8.8');
  const okCf = await checkDnsWithServer('Cloudflare 1.1.1.1', '1.1.1.1');

  if (!okSys && !okGoogle && !okCf) {
    console.log('\n=== 4. RESULTADO DE CLASIFICACIÓN ===');
    console.log('DIAGNÓSTICO: NXDOMAIN / ENOTFOUND en DNS público autoritativo (8.8.8.8 y 1.1.1.1).');
    console.log('CAUSA DIFERENCIADA: No es un fallo local de DNS ni error de RLS/credenciales; el hostname configurado en NEXT_PUBLIC_SUPABASE_URL NO existe en los servidores DNS de supabase.co (proyecto eliminado, ref antiguo o error tipográfico en el ref; un proyecto solo pausado normalmente sigue resolviendo o requiere restauración en el Dashboard).');
    process.exit(0);
  }

  console.log('\n=== 4. PRUEBA HTTP / AUTH / POSTGREST ===');
  try {
    const health = await fetch(`${urlEntry.value.replace(/\/$/, '')}/auth/v1/health`, {
      headers: { apikey: anonEntry.value },
      signal: AbortSignal.timeout(10000),
    });
    console.log('Auth /health HTTP:', health.status);
  } catch (e) {
    console.log('Auth /health ERROR:', e.message);
  }

  try {
    const rest = await fetch(`${urlEntry.value.replace(/\/$/, '')}/rest/v1/`, {
      headers: { apikey: anonEntry.value },
      signal: AbortSignal.timeout(10000),
    });
    console.log('PostgREST /rest/v1/ HTTP:', rest.status);
  } catch (e) {
    console.log('PostgREST /rest/v1/ ERROR:', e.message);
  }
})();
