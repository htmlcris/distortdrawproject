// Inventario de Storage/migraciones y verificación SHA-256 de respaldos (Fase 2)
// Uso:
//   node scripts/verify-backup.js <directorio_respaldo> [--verify-only]
// NUNCA imprime claves API, contraseñas ni valores secretos.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');

const ROOT = path.join(__dirname, '..');
const targetDir = process.argv[2];
const verifyOnly = process.argv.includes('--verify-only');

if (!targetDir || !fs.existsSync(targetDir)) {
  console.error('Indica un directorio de respaldo existente.');
  process.exit(1);
}

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

function loadEnvSafe() {
  const envPath = path.join(ROOT, '.env.local');
  const env = {};
  if (!fs.existsSync(envPath)) return env;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const eq = t.indexOf('=');
    if (eq === -1) continue;
    env[t.slice(0, eq).trim()] = t.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
  }
  return env;
}

(async () => {
  const manifestPath = path.join(targetDir, 'manifest.sha256.json');

  if (verifyOnly) {
    if (!fs.existsSync(manifestPath)) {
      console.error('No se encontró manifest.sha256.json');
      process.exit(1);
    }
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    let ok = true;
    for (const [name, expected] of Object.entries(manifest.files || {})) {
      const fp = path.join(targetDir, name);
      if (!fs.existsSync(fp)) {
        console.error(`FALTA ARCHIVO: ${name}`);
        ok = false;
        continue;
      }
      const actual = sha256File(fp);
      if (actual !== expected.sha256) {
        console.error(`CHECKSUM DISTINTO: ${name}`);
        ok = false;
      } else {
        console.log(`OK ${name} (${expected.bytes} bytes)`);
      }
    }
    process.exit(ok ? 0 : 1);
  }

  // 1. Inventario de migraciones locales (nombres y SHA-256)
  const migDir = path.join(ROOT, 'supabase', 'migrations');
  const migrations = fs.existsSync(migDir)
    ? fs
        .readdirSync(migDir)
        .filter((f) => f.endsWith('.sql'))
        .sort()
        .map((f) => ({
          file: f,
          sha256: sha256File(path.join(migDir, f)),
          bytes: fs.statSync(path.join(migDir, f)).size,
        }))
    : [];

  // 2. Inventario solo-lectura de Storage (si hay conexión y credenciales)
  const env = loadEnvSafe();
  const storageInventory = { checked: false, buckets: [] };
  if (env.NEXT_PUBLIC_SUPABASE_URL && env.SUPABASE_SECRET_KEY) {
    try {
      const origin = new URL(env.NEXT_PUBLIC_SUPABASE_URL).origin;
      const svc = createClient(origin, env.SUPABASE_SECRET_KEY, {
        auth: { persistSession: false },
      });
      const { data: buckets, error } = await svc.storage.listBuckets();
      if (!error && buckets) {
        storageInventory.checked = true;
        async function listRecursive(bucketName, prefix) {
          const found = [];
          const { data: entries, error: listErr } = await svc.storage
            .from(bucketName)
            .list(prefix, { limit: 1000 });
          if (listErr || !entries) return found;
          for (const entry of entries) {
            const fullPath = prefix ? `${prefix}/${entry.name}` : entry.name;
            if (entry.id === null) {
              // Carpeta virtual en Storage
              found.push(...(await listRecursive(bucketName, fullPath)));
            } else {
              found.push({
                path: fullPath,
                size: entry.metadata?.size ?? null,
                mimetype: entry.metadata?.mimetype ?? null,
                updated_at: entry.updated_at ?? null,
              });
            }
          }
          return found;
        }

        for (const b of buckets) {
          const objects = await listRecursive(b.name, '');
          storageInventory.buckets.push({
            name: b.name,
            public: b.public,
            file_size_limit: b.file_size_limit,
            allowed_mime_types: b.allowed_mime_types,
            object_count: objects.length,
            objects,
          });
        }
      }
    } catch {
      storageInventory.checked = false;
    }
  }

  const inventoryFile = path.join(targetDir, 'storage-and-migrations-inventory.json');
  fs.writeFileSync(
    inventoryFile,
    JSON.stringify(
      {
        createdAt: new Date().toISOString(),
        envVarNamesPresent: Object.keys(env),
        localMigrations: migrations,
        storageInventory,
      },
      null,
      2
    ),
    'utf8'
  );

  // 3. Calcular manifiesto SHA-256 de todos los artefactos del respaldo
  const files = {};
  for (const name of fs.readdirSync(targetDir)) {
    if (name === 'manifest.sha256.json') continue;
    const fp = path.join(targetDir, name);
    if (!fs.statSync(fp).isFile()) continue;
    const size = fs.statSync(fp).size;
    if (size === 0) {
      console.error(`ADVERTENCIA: archivo vacío detectado en respaldo: ${name}`);
      process.exit(1);
    }
    files[name] = { bytes: size, sha256: sha256File(fp) };
  }

  fs.writeFileSync(
    manifestPath,
    JSON.stringify({ generatedAt: new Date().toISOString(), files }, null, 2),
    'utf8'
  );

  console.log(`Manifiesto SHA-256 generado con ${Object.keys(files).length} archivo(s).`);
})();
