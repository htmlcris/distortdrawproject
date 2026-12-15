// Smoke test: arranca `next start` en un puerto local, solicita rutas y verifica
// códigos HTTP, enlaces internos e imágenes referenciadas en el HTML.
// No imprime variables de entorno ni cookies.
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const ROOT = 'C:/Users/Usuario/.gemini/antigravity/scratch/distortdraw-studio';
const PORT = 3123;
const BASE = `http://127.0.0.1:${PORT}`;

const ROUTES = ['/', '/explorar', '/catalogo', '/catalogo?prenda=hoodie-oversize'];
const mock = fs.readFileSync(path.join(ROOT, 'src/lib/mock-data.ts'), 'utf8');
for (const m of mock.matchAll(/slug: '([^']+)'/g)) ROUTES.push(`/producto/${m[1]}`);
ROUTES.push('/producto/no-existe', '/admin/login', '/admin/forgot-password', '/admin', '/admin/reset-password');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const server = spawn(process.execPath, [path.join(ROOT, 'node_modules/next/dist/bin/next'), 'start', '-p', String(PORT), '-H', '127.0.0.1'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
  let serverErr = '';
  server.stderr.on('data', (d) => { serverErr += d.toString(); });

  let ready = false;
  for (let i = 0; i < 60 && !ready; i++) {
    try { await fetch(BASE + '/'); ready = true; } catch { await sleep(500); }
  }
  if (!ready) { console.log('SERVER_NOT_READY'); server.kill(); process.exit(1); }

  const assets = new Set();
  const links = new Set();
  let failures = 0;
  for (const r of ROUTES) {
    const t0 = Date.now();
    let res;
    try {
      res = await fetch(BASE + r, { redirect: 'manual' });
    } catch (e) {
      console.log(`ERR  ${r} -> ${e.message}`); failures++; continue;
    }
    const loc = res.headers.get('location');
    const body = res.status === 200 ? await res.text() : '';
    console.log(`${res.status}  ${r}${loc ? ' -> ' + loc.replace(BASE, '') : ''}  (${Date.now() - t0} ms)`);
    for (const m of body.matchAll(/(?:src|srcSet|srcset)="([^"]+)"/g)) {
      for (const part of m[1].split(',')) {
        const u = part.trim().split(' ')[0].replace(/&amp;/g, '&');
        if (u.startsWith('/')) assets.add(u);
      }
    }
    for (const m of body.matchAll(/href="(\/[^"#]*)"/g)) links.add(m[1].replace(/&amp;/g, '&'));
  }

  // Verificar imágenes (incluye /_next/image optimizadas) y enlaces internos
  let brokenAssets = 0;
  const imgList = [...assets].filter((u) => u.includes('/images/') || u.includes('/brand/') || u.startsWith('/_next/image'));
  for (const u of imgList) {
    const res = await fetch(BASE + u);
    if (res.status !== 200) { brokenAssets++; console.log(`BROKEN_ASSET ${res.status} ${u}`); }
  }
  let brokenLinks = 0;
  for (const l of links) {
    if (l.startsWith('/_next/')) continue;
    const res = await fetch(BASE + l, { redirect: 'manual' });
    if (res.status >= 400 && !(l === '/admin')) { brokenLinks++; console.log(`BROKEN_LINK ${res.status} ${l}`); }
  }
  console.log(`\nImagenes verificadas: ${imgList.length}, rotas: ${brokenAssets}`);
  console.log(`Enlaces internos verificados: ${links.size}, rotos: ${brokenLinks}`);
  const errLines = serverErr.split('\n').filter((l) => l.trim()).map((l) => l.replace(/https?:\/\/[^\s]+/g, '[url]'));
  console.log(`Lineas stderr del servidor: ${errLines.length}`);
  errLines.slice(0, 15).forEach((l) => console.log('  STDERR: ' + l.slice(0, 200)));
  server.kill();
  process.exit(failures + brokenAssets + brokenLinks > 0 ? 1 : 0);
})();
