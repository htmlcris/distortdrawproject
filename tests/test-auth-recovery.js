// Pruebas automatizadas del sistema de recuperación de cuenta (Sección 6)
// Verifica rutas, redirecciones, protección contra open-redirect, cookies seguras,
// sesión obligatoria en /admin/reset-password y ausencia de filtración de secretos.
const { spawn } = require('child_process');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const PORT = 3137;
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let passed = 0;
let failed = 0;

function assert(cond, label, detail = '') {
  if (cond) {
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
      await fetch(BASE + '/admin/login');
      ready = true;
    } catch {
      await sleep(500);
    }
  }

  if (!ready) {
    console.error('Server did not start in time.');
    server.kill();
    process.exit(1);
  }

  try {
    // 1. /admin/login contiene enlace a /admin/forgot-password y banners de confirmación/error
    const loginHtml = await (await fetch(BASE + '/admin/login')).text();
    assert(loginHtml.includes('/admin/forgot-password'), 'GET /admin/login enlaza a /admin/forgot-password');
    assert(loginHtml.includes('¿Olvidaste tu contraseña?'), 'GET /admin/login muestra "¿Olvidaste tu contraseña?"');

    const updatedHtml = await (await fetch(BASE + '/admin/login?password=updated')).text();
    assert(updatedHtml.includes('Contraseña actualizada'), 'GET /admin/login?password=updated muestra confirmación');

    const invalidHtml = await (await fetch(BASE + '/admin/login?recovery=invalid')).text();
    assert(invalidHtml.includes('no es válido o expiró'), 'GET /admin/login?recovery=invalid muestra aviso seguro');

    // 2. /admin/forgot-password responde 200 y no expone detalles técnicos
    const forgotRes = await fetch(BASE + '/admin/forgot-password');
    const forgotHtml = await forgotRes.text();
    assert(forgotRes.status === 200, 'GET /admin/forgot-password responde 200');
    assert(!forgotHtml.includes('Detalle técnico'), '/admin/forgot-password no contiene bloque "Detalle técnico"');
    assert(!forgotHtml.includes('sb_secret'), '/admin/forgot-password no expone secretos');

    // 3. /admin/reset-password sin sesión de recuperación redirige a /admin/login?recovery=session-required
    const resetNoSession = await fetch(BASE + '/admin/reset-password', { redirect: 'manual' });
    assert(
      resetNoSession.status === 307 &&
        (resetNoSession.headers.get('location') || '').includes('/admin/login?recovery=session-required'),
      'GET /admin/reset-password sin sesión redirige a /admin/login?recovery=session-required',
      `status=${resetNoSession.status} loc=${resetNoSession.headers.get('location')}`
    );

    // 4. /auth/callback sin parámetros redirige a /admin/login?recovery=invalid con Cache-Control: no-store
    const cbEmpty = await fetch(BASE + '/auth/callback', { redirect: 'manual' });
    assert(
      cbEmpty.status === 307 &&
        (cbEmpty.headers.get('location') || '').includes('/admin/login?recovery=invalid'),
      'GET /auth/callback sin código/token redirige a /admin/login?recovery=invalid'
    );
    assert(
      (cbEmpty.headers.get('cache-control') || '').includes('no-store'),
      'GET /auth/callback establece Cache-Control: no-store'
    );

    // 5. /auth/callback con parámetro ?error= redirige a /admin/login?recovery=invalid
    const cbError = await fetch(BASE + '/auth/callback?error=access_denied', { redirect: 'manual' });
    assert(
      cbError.status === 307 &&
        (cbError.headers.get('location') || '').includes('/admin/login?recovery=invalid'),
      'GET /auth/callback?error=access_denied redirige a /admin/login?recovery=invalid'
    );

    // 6. Protección contra Open Redirect (?next=https://evil.example)
    const cbOpenRedirect = await fetch(
      BASE + '/auth/callback?next=https://evil.example&redirect_to=https://evil.example',
      { redirect: 'manual' }
    );
    const loc = cbOpenRedirect.headers.get('location') || '';
    assert(
      !loc.includes('evil.example') && loc.includes('/admin/login?recovery=invalid'),
      'GET /auth/callback bloquea redirecciones externas arbitrarias',
      `loc=${loc}`
    );

    // 7. /auth/callback con token_hash inválido redirige a /admin/login?recovery=invalid
    const cbBadToken = await fetch(
      BASE + '/auth/callback?token_hash=invalid_test_hash_000&type=recovery',
      { redirect: 'manual' }
    );
    assert(
      cbBadToken.status === 307 &&
        (cbBadToken.headers.get('location') || '').includes('/admin/login?recovery=invalid'),
      'GET /auth/callback con token_hash inválido redirige a /admin/login?recovery=invalid'
    );

    // 8. POST /api/auth/clear-recovery invalida la cookie HttpOnly
    const clearRes = await fetch(BASE + '/api/auth/clear-recovery', { method: 'POST' });
    const setCookie = clearRes.headers.get('set-cookie') || '';
    assert(
      clearRes.status === 200 &&
        setCookie.includes('dd_recovery_session=') &&
        setCookie.includes('Max-Age=0') &&
        setCookie.toLowerCase().includes('httponly'),
      'POST /api/auth/clear-recovery expira cookie HttpOnly dd_recovery_session',
      `status=${clearRes.status} cookie=${setCookie}`
    );
  } finally {
    server.kill();
  }

  console.log(`\nRESUMEN RECUPERACIÓN DE CUENTA: ${passed} aprobadas, ${failed} fallidas.`);
  process.exit(failed > 0 ? 1 : 0);
})();
