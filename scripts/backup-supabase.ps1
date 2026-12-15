<#
.SYNOPSIS
  Respaldo verificable previo a migraciones — DISTORTDRAW STUDIO (Fase 2).
.DESCRIPTION
  Genera fuera del repositorio Git:
    1. schema.sql (estructura PostgreSQL --schema-only)
    2. data.sql (datos PostgreSQL --data-only)
    3. full.dump (formato custom para pg_restore)
    4. storage-and-migrations-inventory.json (inventario Storage + migraciones locales)
    5. manifest.sha256.json (hashes SHA-256 para comprobar integridad)

  REQUISITOS:
    - PostgreSQL client tools (`pg_dump` en PATH).
    - Variable de entorno `SUPABASE_DB_URL` con la cadena de conexión PostgreSQL
      (Session/Direct Pooler desde Supabase Dashboard -> Connect -> PostgreSQL).
      NO confundir con SUPABASE_SECRET_KEY ni NEXT_PUBLIC_SUPABASE_ANON_KEY.
  SEGURIDAD:
    - Nunca imprime claves ni contraseñas.
    - Guarda el respaldo fuera del repositorio Git.
#>

param(
  [string]$OutputBaseDir = "$env:USERPROFILE\Backups\distortdraw-studio"
)

$ErrorActionPreference = "Stop"

# 1. Verificar herramientas
if (-not (Get-Command pg_dump -ErrorAction SilentlyContinue)) {
  Write-Error "BLOQUEO: 'pg_dump' no está instalado en este equipo. Instala PostgreSQL Client Tools antes de ejecutar cualquier migración remota."
  exit 1
}

if (-not $env:SUPABASE_DB_URL) {
  Write-Error "BLOQUEO: Falta la variable de entorno de sesión SUPABASE_DB_URL (cadena PostgreSQL con contraseña de BD). No uses claves API."
  exit 1
}

# 2. Crear directorio externo fuera del repositorio Git
$timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$targetDir = Join-Path $OutputBaseDir $timestamp
New-Item -ItemType Directory -Path $targetDir -Force | Out-Null

Write-Host "Iniciando respaldo en directorio externo: $targetDir"

# 3. Respaldo de estructura (conservando GRANT/REVOKE y RLS), datos y dump completo (sin imprimir SUPABASE_DB_URL)
& pg_dump --dbname="$env:SUPABASE_DB_URL" --schema=public --schema-only --no-owner --file (Join-Path $targetDir "schema.sql")
if ($LASTEXITCODE -ne 0) { Write-Error "Falló pg_dump --schema-only"; exit 1 }

& pg_dump --dbname="$env:SUPABASE_DB_URL" --schema=public --data-only --no-owner --file (Join-Path $targetDir "data.sql")
if ($LASTEXITCODE -ne 0) { Write-Error "Falló pg_dump --data-only"; exit 1 }

& pg_dump --dbname="$env:SUPABASE_DB_URL" --schema=public --format=custom --no-owner --file (Join-Path $targetDir "full.dump")
if ($LASTEXITCODE -ne 0) { Write-Error "Falló pg_dump --format=custom"; exit 1 }

# 4. Inventario de Storage, configuración no secreta, migraciones y verificación SHA-256
node (Join-Path $PSScriptRoot "verify-backup.js") $targetDir
if ($LASTEXITCODE -ne 0) { Write-Error "Falló la verificación de integridad del respaldo"; exit 1 }

Write-Host "Respaldo completado y verificado (SHA-256 OK). Recuerda cifrarlo antes de copiarlo a almacenamiento externo."
