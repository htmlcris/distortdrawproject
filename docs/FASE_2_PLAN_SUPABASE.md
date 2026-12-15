# DISTORTDRAW STUDIO — PLAN DE PREPARACIÓN Y AUDITORÍA FINAL FASE 2 (SUPABASE)

> **Estado:** SOLO PREPARACIÓN Y AUDITORÍA LOCAL. Ninguna migración ni escritura ha sido ejecutada en el proyecto Supabase remoto (`https://xtmluelsttgoprdyrrwy.supabase.co`).
> **Decisiones confirmadas del propietario:** Envíos = `quote` · Colores = `all` · Registro de clientes = `accounts`.
> **Respaldo previo:** **PENDIENTE / NO REALIZADO TODAVÍA** (bloqueado hasta instalar `pg_dump`, configurar `SUPABASE_DB_URL` de forma segura y verificar el manifiesto SHA-256).

---

## 1. Estado Actual de la Base de Datos Remota (Lectura Verificada)

- **Proyecto:** `DISTORTDRAW STUDIO` (`xtmluelsttgoprdyrrwy`), estado **Healthy**, `/auth/v1/health` → `200 OK` (`GoTrue v2.199.0`).
- **Migraciones previas ya aplicadas manualmente en SQL Editor (NO modificar ni reaplicar):**
  - V1: `20261116000001_initial_schema.sql`
  - V6: `20261128000001_launch_security_catalog.sql`
  - V7: `20261128000002_launch_security_hardening.sql`
- **Tablas existentes en `public`:** 27 tablas (`categories=2`, `artworks=19`, `products=76`, `product_variants=722`, `product_images=76`, `shipping_zones=0`, `orders=0`, `customers=0`, `payment_transactions=0`, `shipping_quotes=0`, `order_financial_snapshots=0`, más tablas operativas, de gobierno y ajustes).
- **Usuarios en `auth.users`:** 1 usuario confirmado (propietario ADMIN activo; recuperación de contraseña y acceso a `/admin` ya verificados).
- **Storage:** Bucket `payment-vouchers` existente, privado (`public = false`), límite `5 MB`, MIME `image/jpeg`, `image/png`, `image/webp`, `application/pdf`, `0` objetos.

---

## 2. Auditoría Exacta del Excel de Costos (`ALEXIS_Plantilla_Multiproducto_Costos_CORREGIDA.xlsx`)

Archivo localizado y verificado directamente en:
`C:\Users\Usuario\Downloads\ALEXIS_Plantilla_Multiproducto_Costos_CORREGIDA.xlsx` (hojas `Catalogo`, `Detalle costos`, `Gastos fijos`, `Rentabilidad`).

### 2.1 Componentes verificados en la hoja `Detalle costos` (filas 4–27)

| Código | Prenda | Lote ref. | Prenda | Estampado | Maquila | Etiqueta | Diseño | Envío prov. (fórmula Excel) | Total exacto (4 dec.) | Redondeado (2 dec.) | Precio tienda vigente | Precio Excel | Diferencia precio |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `RAI-001` | Camiseta clásica | 6 | 4.75 | 6.75 | 2.25 | 0.10 | 2.00 | `0.9167` (`=5.5/6`) | **`16.7667`** | `$16.77` | **`$25.00`** | `$25.00` | `$0.00` |
| `RAI-002` | Camiseta oversize | 1 | 8.00 | 8.50 | 2.25 | 0.10 | 2.00 | `5.5000` (`=5.5`) | **`26.3500`** | `$26.35` | **`$35.00`** | `$35.00` | `$0.00` |
| `RAI-003` | Hoodie clásico | 3 | 12.00 | 8.50 | 2.25 | 0.10 | 2.00 | `1.8333` (`=5.5/3`) | **`26.6833`** | `$26.68` | **`$44.99`** | `$44.99` | `$0.00` |
| `RAI-004` | Hoodie oversize | 1 | 14.50 | 8.50 | 2.25 | 0.10 | 2.00 | `5.5000` (`=5.5`) | **`32.8500`** | `$32.85` | **`$49.99`** | `$54.99` | **`-$5.00`** |

### 2.2 Diferencias y hallazgos documentados del Excel
1. **Precisión decimal de 4 decimales (`0.9167` y `1.8333`):** En Excel, `=5.5/6 = 0.916666...` (suma `G4 = 16.766666...`) y `=5.5/3 = 1.833333...` (suma `G16 = 26.683333...`). La versión anterior de M6 usaba `NUMERIC(10, 2)`, lo que habría truncado/redondeado `0.9167 → 0.92` y `1.8333 → 1.83`. **Corregido localmente:** M6 ahora utiliza `NUMERIC(10, 4)` para los 6 componentes y `total_production_cost`, añade `total_production_cost_rounded NUMERIC(10, 2)` y `reference_batch_units`, e incluye carga idempotente (`ON CONFLICT DO NOTHING`) de las 4 prendas.
2. **Redondeo de centavos en totales:** `16.7667` vs `$16.77` (`+$0.0033`/prenda) y `26.6833` vs `$26.68` (`-$0.0033`/prenda). Oversize (`$26.35`) y Hoodie oversize (`$32.85`) tienen diferencia exacta `0.0000`.
3. **Discrepancia de precio comercial en Hoodie Oversize:** El Excel (`Catalogo!D7`, `Rentabilidad!C7`) muestra `$54.99` (contribución `$22.14`, margen `40.26%`), mientras la tienda y BD mantienen **`$49.99`** (contribución `$17.14`, margen `34.29%`). **Regla respetada:** no se modificó ningún precio comercial (`$49.99` intacto).
4. **Corrección en código local (`src/lib/finances.ts` y panel Finanzas):** `PRODUCTION_COST_TEMPLATE` tenía valores antiguos de referencia y omitía `maquila`. Fue actualizado localmente con los 6 componentes exactos del Excel (sin modificar precios de venta) y la tabla de referencia en [AdminDashboardClient.tsx](file:///C:/Users/Usuario/.gemini/antigravity/scratch/distortdraw-studio/src/app/admin/(protected)/AdminDashboardClient.tsx) muestra ahora las 6 columnas + costo unitario.
5. **Separación contable del envío:** El rubro `Envío` de `Detalle costos` es flete de abastecimiento/proveedor (`Producción`), completamente independiente del flete courier Sendifico cobrado al cliente (`orders.shipping_fee_charged` / `shipments.shipping_cost_actual`).
6. **Gastos fijos de referencia del Excel (hoja `Gastos fijos`):** `$96.00/mes` (`Internet $25`, `Servicios básicos $6`, `Publicidad $10`, `Transporte $50`, `Participación en ferias $5`). Documentado únicamente como referencia; no se inserta automáticamente en `public.expenses`.

---

## 3. Auditoría Profunda de M3: Cotizaciones (`quote`)

### 3.1 Hallazgos críticos detectados y corregidos localmente
1. **Consumo NO atómico previo (CRÍTICO — CORREGIDO):** Antes existía una ventana entre `INSERT INTO public.orders` y una segunda llamada HTTP `UPDATE public.shipping_quotes SET status = 'ACCEPTED'`. Ante una caída de proceso o dos solicitudes simultáneas, una cotización podía quedar con estado `QUOTED` inconsistente o fallar con error `500` por colisión `23505`.
   - **Corrección en M3:** Se agregó el trigger **`AFTER INSERT`** `consume_order_shipping_quote_trigger` en `public.orders`. En conjunto con `BEFORE INSERT` (`validate_order_shipping_quote_trigger`, que toma bloqueo exclusivo `FOR UPDATE` sobre la fila de `shipping_quotes`), la validación, la inserción del pedido y el marcado `status = 'ACCEPTED', order_id = NEW.id` ocurren **atómicamente dentro de la misma transacción PostgreSQL**.
   - **Corrección en `src/app/api/orders/route.ts`:** Se eliminó el `UPDATE shipping_quotes` no atómico post-inserción y se mapean limpiamente los conflictos concurrentes (`23505` / `SHIPPING_QUOTE_REUSED` → `409`, `SHIPPING_QUOTE_EXPIRED` → `422`, `SHIPPING_QUOTE_OWNER_MISMATCH` → `403`), sin filtrar mensajes internos de PostgreSQL.
2. **Propietario de cotización para clientes recién registrados sin fila en `customers` (ALTO — CORREGIDO):** Un cliente recién registrado en `auth.users` que aún no editó `/cuenta` tenía `customer_id = NULL`.
   - **Corrección en M3 + `/api/shipping/quote` + `/api/orders`:** Se agregó `shipping_quotes.auth_user_id` (indexado) y se valida tanto en API como en el trigger PostgreSQL `validate_order_shipping_quote` que una cotización con `auth_user_id` o `customer_id` no pueda ser consumida por otra cuenta ni por un invitado.
3. **Eliminación de fallback implícito a `shipping_zones` (ALTO — CORREGIDO):** `POST /api/orders` ahora opera en modo `quote` puro y exige obligatoriamente `shippingQuoteId` (nunca cae en `shipping_zones` si alguien omite la cotización).
4. **Cotización obsoleta al editar destino/carrito en Checkout (MEDIO — CORREGIDO):** [CheckoutClient.tsx](file:///C:/Users/Usuario/.gemini/antigravity/scratch/distortdraw-studio/src/app/checkout/CheckoutClient.tsx) invalida automáticamente `selectedCarrier` y `quoteResult` cada vez que cambia `province`, `city` o `totalItems`.

### 3.2 Matriz de verificación M3 (9 controles)

| Control | Mecanismo aplicado | Estado |
|---|---|---|
| Consumo atómico | `BEFORE INSERT ... FOR UPDATE` + `AFTER INSERT consume_order_shipping_quote` en la misma transacción SQL | **Preparado localmente** (pendiente prueba en PG real) |
| Solicitudes simultáneas | Bloqueo de fila `FOR UPDATE` + índice único `orders_shipping_quote_id_uidx` + traducción `23505 → 409` | **Preparado localmente** |
| Caducidad 30 min | `QUOTE_TTL_MINUTES = 30` en `/api/shipping/quote` + verificación en API y `expires_at <= clock_timestamp()` en PG | **Verificado localmente** |
| Validación de destino | Comparación normalizada (sin tildes/espacios/mayúsculas) de `destination_province` y `destination_city` en `/api/orders` | **Verificado localmente** |
| Validación de precio | El cliente nunca envía precio de flete; `/api/orders` toma `quote.quoted_amount` y PG bloquea `shipping_fee_charged IS DISTINCT FROM quoted_amount` | **Verificado localmente** |
| Cantidad de prendas | `/api/orders` compara `sum(items.quantity)` vs `quote.request_payload.totalGarments` (`422 SHIPPING_QUOTE_PACKAGE_MISMATCH`) | **Verificado localmente** |
| Propietario de cotización | Validación de `auth_user_id` y `customer_id` en API (`403`) y en trigger SQL M3 | **Verificado localmente** |
| Ausencia de reutilización | `status <> 'QUOTED' OR order_id IS NOT NULL` + `UNIQUE INDEX` parcial + consumo atómico `ACCEPTED` | **Preparado localmente** |
| Manejo de errores y reintentos | `releaseIdempotency()` libera la llave ante rechazos `400/403/409/422/503`; `CheckoutClient` regenera llave en errores recuperables | **Verificado localmente** |

> **Escenario residual abierto (documentado honestamente):** Para un pedido **invitado** (`auth_user_id IS NULL`), la cotización no tiene usuario autenticado; su protección contra apropiación descansa en UUIDv4 impredecible (122 bits), vigencia de 30 min, consumo único atómico y coincidencia exacta de provincia, ciudad y número de prendas. Además, `recentIdempotencyKeys` en memoria solo cubre una instancia (mitigado por el índice único `orders_shipping_quote_id_uidx` y la verificación en BD de 2 minutos `recentDuplicate`), y si falla `INSERT order_items` después de crear `orders`, la orden queda sin ítems hasta consolidar la creación en una función transaccional única en una fase posterior.

---

## 4. Auditoría Profunda de M4: Permisos Mínimos de `service_role`

### 4.1 Hallazgo de privilegios innecesarios detectado y corregido
Al cruzar el código real de los **únicos 4 archivos** que usan `createSupabaseServiceClient()` ([orders/route.ts](file:///C:/Users/Usuario/.gemini/antigravity/scratch/distortdraw-studio/src/app/api/orders/route.ts), [payments/voucher/route.ts](file:///C:/Users/Usuario/.gemini/antigravity/scratch/distortdraw-studio/src/app/api/payments/voucher/route.ts), [shipping/quote/route.ts](file:///C:/Users/Usuario/.gemini/antigravity/scratch/distortdraw-studio/src/app/api/shipping/quote/route.ts) y [tracking/route.ts](file:///C:/Users/Usuario/.gemini/antigravity/scratch/distortdraw-studio/src/app/api/tracking/route.ts)):
- **Se eliminaron de M4** `GRANT INSERT ON public.customers` y `GRANT INSERT ON public.notifications` (ninguna ruta `service_role` inserta en esas tablas; las notificaciones las encola el propietario vía `authenticated`).
- **Se eliminó de M6** `GRANT SELECT ON public.garment_cost_structures TO service_role` (estructura financiera exclusiva del propietario).

### 4.2 Matriz efectiva de `service_role` (V7 + M2 + M4)

| Recurso / Área sensible | Permiso `service_role` | Verificación de mínimo privilegio |
|---|---|---|
| `expenses`, `damaged_stock_logs`, `garment_cost_structures`, `order_financial_adjustments`, `order_item_adjustments` | **NINGUNO (0 acceso)** | Sin exposición de finanzas ni costos del taller |
| `profiles`, `platform_settings`, `owner_admin_events` | **NINGUNO (0 acceso)** | Sin acceso a perfiles administrativos ni singleton propietario |
| `production_batches`, `production_items`, `production_exceptions`, `shipments`, `notifications` | **NINGUNO (0 acceso)** | Operación exclusiva de propietario (`authenticated` + `is_admin()`) |
| `review_payment_transaction()`, `bootstrap_owner_admin()` | **REVOKED (0 EXECUTE)** | Imposible aprobar pagos ni crear admins con `SUPABASE_SECRET_KEY` |
| `payment_transactions` | `SELECT, INSERT` (V7) + `UPDATE` solo 4 columnas de subida (`voucher_upload_*`, `voucher_storage_object_path`) | Bloqueado alterar `status`, `verified_by`, `verified_at`, `amount_declared`; acceso solo tras validar `order_number` + `timingSafeEqual(tokenHash)` |
| `orders` | `SELECT, INSERT` (V7) + `UPDATE` solo 4 columnas operativas | Trigger V7 exige `PENDING_PAYMENT` al insertar y prohíbe `DELETE` |
| `order_items`, `order_financial_snapshots`, `audit_logs` | `INSERT` (+ `SELECT` en `order_items`/`order_financial_snapshots` por V7; `audit_logs` solo `INSERT`) | Triggers V6/V7 prohíben `UPDATE`/`DELETE` (snapshots inmutables) |
| `order_tracking_events` *(M2 + M4)* | `SELECT, INSERT` | Lectura para `/api/tracking` (tras validar token) e inserción inicial al crear pedido; sin `UPDATE`/`DELETE` |
| `shipping_quotes` *(M4)* | `SELECT, INSERT` + `UPDATE (status, order_id, updated_at)` | Impide modificar `quoted_amount`, `expires_at`, `currency`, `provider` o `auth_user_id`; sin `DELETE` |
| `products`, `product_variants`, `artworks`, `customers`, `customer_addresses`, `shipping_zones` | Solo `SELECT` (V7) | Sin ninguna escritura |

---

## 5. Auditoría Profunda de M5: Cuentas de Clientes (`accounts`), RLS y Aislamiento Admin

### 5.1 Hallazgos detectados y corregidos localmente
1. **Confirmación de correo con `type=email` en `/auth/callback` (MEDIO — CORREGIDO):** [auth/callback/route.ts](file:///C:/Users/Usuario/.gemini/antigravity/scratch/distortdraw-studio/src/app/auth/callback/route.ts) aceptaba solo `type=signup` para `token_hash` con `intent=customer-confirm`. Ahora acepta `type=signup` y `type=email` únicamente para `intent=customer-confirm`, manteniendo intacto el flujo exclusivo `/admin/reset-password`.
2. **Política duplicada en `order_items` (BAJO — CORREGIDO):** M5 ahora ejecuta `DROP POLICY IF EXISTS "Order items own read" ON public.order_items;` antes de crear la política canónica `"Customer own order items read"`.
3. **Lectura propia de cotizaciones con `auth_user_id` (MEDIO — CORREGIDO):** `"Customer own shipping quotes read"` en M5 ahora incluye `auth_user_id = auth.uid()`, cubriendo clientes recién registrados sin fila previa en `customers`.

### 5.2 Matriz de verificación M5 (8 controles)

| Flujo / Requisito | Implementación y verificación | Estado |
|---|---|---|
| Registro de cliente (`/cuenta/registro`) | `signUp` sin campos de rol, validación contraseña (>=8, letra+número), confirmación genérica anti-enumeración | **Verificado localmente** (envío de correo real pendiente) |
| Confirmación de correo (`/auth/callback?intent=customer-confirm`) | Soporta PKCE `code` y `token_hash` (`signup`/`email`), `Cache-Control: no-store`, bloqueo open-redirect | **Verificado localmente** |
| Inicio de sesión (`/cuenta/login`) | `signInWithPassword` → `/cuenta`, sin acceso a `/admin` | **Verificado localmente** |
| Recuperación de contraseña (`/cuenta/recuperar` → `/cuenta/nueva-contrasena`) | Cookie `HttpOnly` `dd_customer_recovery` con `path: '/cuenta/nueva-contrasena'`, separada de `dd_recovery_session` (`/admin/reset-password`) | **Verificado localmente** |
| Asociación con pedidos | `/api/orders` guarda `source='REGISTERED'` + `auth_user_id` (+ `customer_id` si existe); M5 aplica `orders_registered_auth_user_check` | **Verificado localmente** |
| Acceso exclusivo a datos propios | `/api/account/profile` y `/api/account/orders` usan sesión SSR `authenticated` filtrada por `auth.uid()` y respaldada por RLS (`orders`, `order_items`, `order_tracking_events`, `shipments`, `shipping_quotes`, `customers`) | **Verificado localmente** (pendiente prueba multi-usuario en Supabase real) |
| Protección contra escalamiento de privilegios | `is_admin()` consulta únicamente `platform_settings.owner_user_id = auth.uid()` JOIN `profiles`; `profiles` tiene `REVOKE INSERT/UPDATE/DELETE` y trigger `protect_profile_role`; `PATCH /api/account/profile` ignora campos extra (`zod`) y jamás toca `profiles` | **Verificado localmente** |
| Separación total del administrador | `/admin` y `/admin/reset-password` exigen `verifyOwnerAccess()` (`is_admin() === true`); todos los `/api/admin/*` devuelven `401`/`403`; `payment_transactions` permanece `is_admin()` exclusivo | **Verificado localmente** |

---

## 6. Estado Consolidado de Todas las Migraciones

| ID | Archivo | Estado Remoto | Estado Local | ¿Cambia precios / borra datos? |
|---|---|---|---|---|
| **V1** | `20261116000001_initial_schema.sql` | **APLICADA** *(SQL Editor — NO reaplicar)* | Intacta | N/A |
| **V6** | `20261128000001_launch_security_catalog.sql` | **APLICADA** *(SQL Editor — NO reaplicar)* | Intacta | N/A |
| **V7** | `20261128000002_launch_security_hardening.sql` | **APLICADA** *(SQL Editor — NO reaplicar)* | Intacta | N/A |
| **M1** | `20261209000001_enable_all_garment_colors.sql` | **PENDIENTE** *(NO aplicada)* | Lista y auditada (`722 → 969`, idempotente) | No / No |
| **M2** | `20261210000001_tracking_events_service_read.sql` | **PENDIENTE** *(NO aplicada)* | Lista y auditada | No / No |
| **M3** | `20261210000002_shipping_quote_orders.sql` | **PENDIENTE** *(NO aplicada)* | Lista y auditada (consumo atómico `FOR UPDATE` + `AFTER INSERT` + `auth_user_id`) | No / No |
| **M4** | `20261210000003_backend_minimal_grants.sql` | **PENDIENTE** *(NO aplicada)* | Lista y auditada (mínimo privilegio sin `customers`/`notifications`) | No / No |
| **M5** | `20261210000004_customer_accounts_rls.sql` | **PENDIENTE** *(NO aplicada)* | Lista y auditada (RLS limpio sin duplicados) | No / No |
| **M6** | `20261210000005_production_cost_components_proposal.sql` | **PENDIENTE** *(NO aplicada)* | Lista y auditada (`NUMERIC(10,4)`, 6 componentes Excel exactos, sin acceso `service_role`) | No / No |

---

## 7. Dependencias entre Migraciones

1. **V1 → V6 → V7** *(ya aplicadas remotamente)*.
2. **M1** depende solo de V6.
3. **M2** depende solo de V7.
4. **M3** depende de V6 y V7 (`shipping_quotes`, `orders`).
5. **M4** depende de M2 y M3 (permisos de lectura/escritura requeridos por `/api/tracking`, `/api/shipping/quote` y el trigger atómico de M3).
6. **M5** depende de V6, V7 y **M3** (usa `shipping_quotes.auth_user_id` añadido en M3).
7. **M6** es independiente (tabla nueva aditiva con los 6 componentes verificados del Excel).

---

## 8. Procedimiento Seguro de Respaldo y Restauración (Guía Exacta para Windows)

> **Estado actual del respaldo:** **NO EXISTE respaldo realizado todavía.** `pg_dump`, `psql`, `supabase` CLI y `docker` no están instalados en este equipo. Ninguna migración remota puede autorizarse hasta completar los pasos 1–4 y comprobar `exit 0` en `--verify-only`.

### Paso 1 — Instalar PostgreSQL Client Tools en Windows (solo herramientas de cliente)
Opción A (recomendada con `winget` en PowerShell):
```powershell
winget install --id PostgreSQL.PostgreSQL.16 --exact --silent
```
Opción B (instalador oficial EDB `postgresql.org/download/windows/`):
- Ejecutar el instalador y marcar **únicamente `Command Line Tools`** (no es necesario instalar el servidor PostgreSQL local ni pgAdmin).
- Añadir al `PATH` del usuario (si el instalador no lo agregó): `C:\Program Files\PostgreSQL\16\bin`.
- Abrir una **nueva** ventana de PowerShell y comprobar:
```powershell
pg_dump --version
pg_restore --version
```

### Paso 2 — Obtener y cargar `SUPABASE_DB_URL` sin exponer la contraseña
1. En **Supabase Dashboard → Proyecto `DISTORTDRAW STUDIO` → botón `Connect` → pestaña `Session pooler` (o `Direct connection` si tienes IPv6)**, copiar la URI PostgreSQL (`postgresql://postgres.xtmluelsttgoprdyrrwy:[YOUR-PASSWORD]@aws-0-...pooler.supabase.com:5432/postgres`).
   - **Nunca** confundir la contraseña de base de datos con `SUPABASE_SECRET_KEY` ni con `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
   - **Nunca** pegar la contraseña en chats, capturas, logs ni archivos dentro del repositorio Git (`.env.local` no debe contener `SUPABASE_DB_URL`).
2. En tu sesión local de PowerShell, leer la cadena de forma **oculta** (no aparece en pantalla ni queda guardada en el historial de comandos):
```powershell
$sec = Read-Host -Prompt "Pega SUPABASE_DB_URL (entrada oculta)" -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec)
try { $env:SUPABASE_DB_URL = [Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
```

### Paso 3 — Ejecutar el respaldo fuera del repositorio Git y verificar SHA-256
```powershell
Set-Location "C:\Users\Usuario\.gemini\antigravity\scratch\distortdraw-studio"
.\scripts\backup-supabase.ps1
```
El script genera en `%USERPROFILE%\Backups\distortdraw-studio\<timestamp>\`:
- `schema.sql` (estructura `public` conservando `GRANT`/`REVOKE` y políticas RLS)
- `data.sql` (datos `public`)
- `full.dump` (formato binario `custom` para `pg_restore`)
- `storage-and-migrations-inventory.json` (inventario recursivo de buckets/objetos Storage, nombres de variables presentes sin valores y SHA-256 de migraciones locales)
- `manifest.sha256.json` (checksums SHA-256 de cada artefacto)

### Paso 4 — Comprobar integridad, limpiar la variable de sesión y copiar cifrado
```powershell
node scripts/verify-backup.js "$env:USERPROFILE\Backups\distortdraw-studio\<timestamp>" --verify-only
Remove-Item Env:SUPABASE_DB_URL
```
Guardar una segunda copia **cifrada** (ej. 7-Zip AES-256 o cifrado de sobres) en almacenamiento externo independiente, manteniendo la clave separada del archivo cifrado.

### Procedimiento de restauración
1. **Restauración completa en staging o proyecto nuevo:** `pg_restore --clean --if-exists --no-owner --dbname="$env:SUPABASE_DB_URL" full.dump`
2. **Restauración por tabla:** `pg_restore -t public.<tabla> --dbname="$env:SUPABASE_DB_URL" full.dump`
3. **Storage:** recrear bucket `payment-vouchers` (`public=false`, `5 MB`, MIME permitidos) y restaurar objetos desde la copia cifrada externa.
4. **Elementos de recreación manual documentados:** usuarios `auth.users` (si se migra de proyecto), configuración de Auth (Site URL, Redirect URLs, SMTP propio) y bootstrap único del propietario vía `bootstrap_owner_admin()`.

---

## 9. Pruebas Ejecutadas Localmente y Resultados (Auditoría Final)

Todas las pruebas se ejecutaron **100% en entorno local aislado** (sin red externa ni escrituras en Supabase remoto):

| Verificación / Suite | Comando | Resultado | Alcance verificado |
|---|---|---|---|
| **ESLint 9 + Next 15** | `npm run lint` | **APROBADO (`exit 0`)** | 0 errores, 0 advertencias |
| **TypeScript estricto** | `npx tsc --noEmit` | **APROBADO (`exit 0`)** | 0 errores de tipos |
| **Compilación de producción** | `npx next build` | **APROBADO (`exit 0`)** | 27/27 páginas estáticas generadas; middleware y APIs compiladas |
| **Suite Preparación + Auditoría Final Fase 2 (A–F)** | `node tests/phase2-preparation-suite.js` | **81/81 aprobadas (`exit 0`)** | SQL no destructivo/sin `GRANT ALL`/sin `$54.99`, M1 (`722 → 969`), M3 atómico (`FOR UPDATE` + `AFTER INSERT` + `auth_user_id` + `23505→409` + modo `quote` puro + invalidación UI), M4 mínimo privilegio, M5 RLS y callback (`signup`/`email`/open-redirect/inyección de rol), M6 (`NUMERIC(10,4)`, 6 componentes Excel, totales exactos `16.7667`/`26.3500`/`26.6833`/`32.8500`) |
| **Suite Recuperación de Cuenta (Propietario)** | `node tests/test-auth-recovery.js` | **14/14 aprobadas (`exit 0`)** | Regresión cero en `/admin/forgot-password`, `/admin/reset-password`, `/auth/callback` y cookies `HttpOnly` |
| **Suite Auditoría Funcional Local** | `node tests/audit-functional-suite.js` | **37/37 aprobadas (`exit 0`)** | Regresión cero en catálogo, carrito, finanzas, rutas admin, pagos, envíos y `/api/tracking` |
| **Suite Unitaria / Simulada Fase 1** | `node tests/run-all-tests.js` | **7/7 aprobadas (`exit 0`)** | Pruebas unitarias/simuladas locales (`TEST-01` a `TEST-07`); no sustituyen pruebas de integración remota |
| **Verificador de integridad de respaldo** | `node scripts/verify-backup.js <tmp>` + `--verify-only` | **VERIFICADO (`exit 0` íntegro / `exit 1` adulterado)** | Genera `manifest.sha256.json` y detecta alteración de 1 byte |
| **Guarda de prerrequisitos de respaldo** | `.\scripts\backup-supabase.ps1` | **BLOQUEO ESPERADO (`exit 1`)** | Se detiene de forma segura detectando ausencia de `pg_dump` |

---

## 10. Riesgos Todavía Abiertos

1. **Bloqueo de respaldo real (Crítico):** Sin `pg_dump` instalado ni respaldo verificado con SHA-256, no debe ejecutarse ninguna migración en el proyecto Supabase remoto.
2. **Verificación empírica en PostgreSQL real de triggers V7 + M3 (Alto):** Falta comprobar en BD real que `sb_secret_*` ejecuta los triggers `SECURITY INVOKER` (`protect_order_writes`, `protect_payment_writes`, `validate_order_shipping_quote`, `consume_order_shipping_quote`) con `current_user = 'service_role'` y permiso `FOR UPDATE` + `UPDATE (status, order_id, updated_at)`.
3. **Atomicidad completa de `orders` + `order_items` + `order_financial_snapshots` (Medio):** M3 ya hace atómica la dupla `orders` ↔ `shipping_quotes`, pero `order_items` y `order_financial_snapshots` aún se insertan en llamadas posteriores de `/api/orders`. Si la inserción de `order_items` fallara tras crearse el pedido, requeriría revisión/limpieza manual; para operación de alto volumen se recomienda consolidar la creación en una función SQL transaccional (`create_order_atomic`) en una fase posterior.
4. **Inmutabilidad del `idempotencyKey` en múltiples instancias (Medio):** `recentIdempotencyKeys` vive en memoria del proceso; en Cloudflare Workers multi-aislado la protección efectiva entre instancias recae en `orders_shipping_quote_id_uidx` (único por cotización) y en la ventana de 2 minutos en BD (`recentDuplicate`).
5. **Cotizaciones de invitados sin sesión (Bajo/Medio):** Al no existir `auth.uid()` en invitados, se protege por UUIDv4 (122 bits), vigencia 30 min, consumo atómico único y coincidencia de provincia/ciudad/cantidad de prendas.
6. **Cuota SMTP gratuita de Supabase Auth (Medio):** El SMTP integrado (~2 correos/hora) resulta insuficiente al abrir `/cuenta/registro` al público; configurar SMTP propio (Resend/Postmark/Brevo) antes del lanzamiento público.
7. **Disponibilidad física de colores y margen Hoodie Oversize (Medio):** Habilitar `969` variantes no garantiza stock con el proveedor (gestionar en `/admin → Catálogo`); además, mantener Hoodie Oversize en `$49.99` frente a `$54.99` del Excel reduce la contribución estimada de `$22.14` a `$17.14`.
8. **Columna `maquila` en `order_financial_snapshots` (Bajo):** M6 separa los 6 rubros en `garment_cost_structures`; la tabla histórica `order_financial_snapshots` (V1) aún no tiene columna dedicada para `maquila_cost` (evaluar en Fase 3B si deseas añadirla sin alterar snapshots previos).

---

## 11. Variables de Entorno y Configuración Faltante

| Variable / Ajuste | Uso | Obligatoria para |
|---|---|---|
| `SUPABASE_DB_URL` *(solo sesión PowerShell oculta, nunca en Git ni `.env.local`)* | `pg_dump` / `pg_restore` | Respaldo verificable previo a migraciones |
| `SENDIFICO_API_KEY` y `SENDIFICO_API_BASE_URL` | API Sendifico | Cotización real de envíos y emisión de guías |
| `CATALOG_SOURCE=supabase` | Desactivar modo demo local temporal | Catálogo 100% en vivo desde Supabase |
| `NEXT_PUBLIC_BANK_NAME`, `NEXT_PUBLIC_BANK_ACCOUNT_TYPE`, `NEXT_PUBLIC_BANK_ACCOUNT_NUMBER`, `NEXT_PUBLIC_BANK_ACCOUNT_HOLDER`, `NEXT_PUBLIC_BANK_ACCOUNT_ID` | Datos públicos Banco Pichincha en `/checkout` | Checkout comercial real |
| Supabase Dashboard → Auth → URL Configuration + SMTP | Añadir `http://localhost:3000/auth/callback` y SMTP propio | Registro y recuperación de clientes reales |

---

## 12. Pruebas Pendientes de Infraestructura Real (Post-Autorización)

1. Ejecución verificada del respaldo real (`backup-supabase.ps1` + `verify-backup.js --verify-only` con `exit 0`).
2. Aplicación controlada M1 → M2 → M3 → M4 → M5 → M6 en SQL Editor y comprobación de `969` variantes y 4 filas en `garment_cost_structures`.
3. Prueba controlada de concurrencia y consumo atómico en M3 (dos solicitudes simultáneas con la misma cotización → 1 `201`, 1 `409 SHIPPING_QUOTE_REUSED`).
4. Prueba controlada con 2 cuentas de cliente de prueba (A y B): registro, confirmación, login, recuperación, aislamiento RLS (A no ve pedidos/cotizaciones de B, ni accede a `/admin` ni `/api/admin/*`).
5. Prueba controlada del bucket privado `payment-vouchers` con `sb_secret_*`, bloqueo público (`400/403/404`), URL firmada solo propietario y eliminación del archivo de prueba.
6. Activación y verificación de `CATALOG_SOURCE=supabase` antes de retirar `TEMPORARY_DEMO_LOCAL_CATALOG`.

---

## 13. Procedimiento de Rollback (Si Algo Falla al Ejecutar)

- **M1:** desactivar las 247 variantes nuevas sin pedidos (`UPDATE public.product_variants SET is_available = FALSE WHERE ...`).
- **M2 / M4:** `REVOKE` puntual de los privilegios concedidos en `order_tracking_events` y `shipping_quotes`.
- **M3:** `DROP TRIGGER` de `validate_order_shipping_quote_trigger` y `consume_order_shipping_quote_trigger`, `DROP FUNCTION` de ambas y `DROP INDEX orders_shipping_quote_id_uidx` (restaurar `NOT NULL` en `shipping_zone_id` solo si no existen pedidos con `shipping_zone_id IS NULL`).
- **M5:** `DROP POLICY` de las 4 políticas nuevas y `DROP CONSTRAINT orders_registered_auth_user_check` (restaurar `"Order items own read"` si se revierte).
- **M6:** tabla independiente; retirar únicamente si no tiene referencias externas.
- **Frontend:** omitir `CATALOG_SOURCE=supabase` restablece al instante el catálogo demo de respaldo.

---

## 14. Requisitos Previos para Autorizar la Ejecución Remota

1. **Respaldo real verificado:** instalar `pg_dump`, ejecutar `.\scripts\backup-supabase.ps1` con `SUPABASE_DB_URL` cargada de forma oculta y confirmar `verify-backup.js --verify-only` en `exit 0`.
2. **Autorización explícita de migraciones:** confirmar aplicación en orden **M1 → M2 → M3 → M4 → M5 → M6** desde Supabase SQL Editor.
3. **Ratificación de precio Hoodie Oversize:** confirmar **`$49.99`** vigente (descartando `$54.99` del Excel).
4. **Credenciales y configuración externa:** definir `SENDIFICO_API_KEY`, `SENDIFICO_API_BASE_URL`, `NEXT_PUBLIC_BANK_*`, `http://localhost:3000/auth/callback` y plan SMTP en Supabase Auth.
