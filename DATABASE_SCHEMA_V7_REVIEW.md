# DISTORTDRAW STUDIO — Revisión V7

## Alcance y estado

V7 es una migración complementaria para aplicarse una sola vez después de:

1. `20261116000001_initial_schema.sql`
2. `20261128000001_launch_security_catalog.sql`

La migración inicial y V6 no fueron modificadas. No se ejecutó SQL ni se
conectó con Supabase. Esta revisión es estática; no certifica sintaxis,
grants efectivos, semántica real de triggers o Storage en el proyecto.

## Cambios de seguridad

### Identidad del backend y `SUPABASE_SECRET_KEY`

V6 comparaba `auth.jwt() ->> 'role'` en triggers definidos `SECURITY
DEFINER`. La secret key `sb_secret_...` no es un JWT. V7 reemplaza esos
triggers por funciones `SECURITY INVOKER` y comprueba
`current_user = 'service_role'` dentro del contexto efectivo del trigger.

No se usa `session_user`, no se consulta un claim JWT para identificar la
secret key y no se usa una GUC como autorización. Las funciones definer que
permanecen (`is_admin()` y `bootstrap_owner_admin()`) no confían en
`current_user` después de elevar privilegios.

La documentación oficial de Supabase sobre API keys indica que las claves
secretas se mapean al rol PostgreSQL `service_role`, que tiene `BYPASSRLS`.
La documentación no sustituye una prueba del valor de `current_user` dentro
del trigger y de la ruta API exacta que usará DISTORTDRAW. Esa prueba es
obligatoria antes de usar este mecanismo.

### Pedidos

- Se eliminan las políticas V6 `Admin orders FOR ALL`.
- Lectura del cliente registrado: solo su `auth_user_id`.
- Lectura del propietario: `public.is_admin()`.
- Actualización del propietario: solo `status`,
  `estimated_delivery_date`, `courier_name` y `tracking_number`.
- No se concede INSERT ni DELETE a `anon` ni `authenticated`.
- El backend solo puede insertar pedidos con estado `PENDING_PAYMENT`;
  `created_at` y `updated_at` se fijan en PostgreSQL al insertarlos.
- El trigger rechaza DELETE para todos los roles.
- Se protegen `id`, número, hash de seguimiento, identidad, dirección, zona,
  importes, moneda, método de pago, fuente, referencias y `created_at`.
- El trigger limita transiciones de estado.
- El pedido no puede pasar a `PAYMENT_VERIFIED` sin una transacción en estado
  `VERIFIED`; el trigger de pagos exige `UPLOADED` antes de permitir esa
  revisión.
- El servidor confiable puede crear pedidos. Sus updates pasan por la misma
  protección de datos históricos y estado operativo.

`updated_at` lo fija el trigger y no se acepta como valor confiable del
cliente. La anonimización que altere identidad o dirección requiere una
operación de privacidad separada, aprobada y auditada; V7 no permite
reescribir esos campos.

### Administrador propietario único

`platform_settings` contiene un solo registro y un único `owner_user_id`.
No es accesible por `anon` o `authenticated`. El índice parcial de perfiles
impide más de un ADMIN activo.

`bootstrap_owner_admin()`:

- Bloquea la fila singleton.
- Rechaza un segundo uso o un ADMIN previo.
- Verifica que el usuario exista en `auth.users`.
- Registra el propietario y crea/actualiza su perfil ADMIN.
- Registra un evento de bootstrap.
- No tiene `EXECUTE` para `PUBLIC`, `anon`, `authenticated` ni
  `service_role`; no hay endpoint de aplicación. Se ejecuta una sola vez
  por un operador SQL con privilegios de propietario.

Las políticas de escritura V6 de `profiles` se eliminan y se revocan
permisos DML a los roles de aplicación. El trigger impide asignar ADMIN a
un usuario distinto del singleton.

#### Recuperación administrativa

El propietario Auth puede recuperar acceso mediante el proceso de
recuperación de Supabase Auth; el `owner_user_id` y el rol permanecen.
Si se pierde esa cuenta o debe transferirse la propiedad, requiere un
procedimiento manual del propietario PostgreSQL, en ventana de
mantenimiento, con respaldo y evento de auditoría. No existe un endpoint
de transferencia ni un mecanismo de recuperación desde la aplicación.

### Storage

El bucket `payment-vouchers` se mantiene privado y limita tamaño/MIME. Solo
el propietario autenticado puede leer desde Storage. No se crean políticas
públicas ni política de INSERT para `service_role`: las claves secretas
Supabase documentadas usan `service_role` con `BYPASSRLS`.

Cuando se implemente, el backend debe subir con `SUPABASE_SECRET_KEY`,
exclusivamente en server-side.
Antes de subir debe validar tamaño máximo de 5 MB, MIME real por firma
binaria, extensión concordante, pedido existente y unicidad de la ruta.
Los clientes nunca reciben la secret key ni una URL pública del objeto.
Una URL firmada, si se implementa, debe tener vida corta y generarse solo
tras comprobar autorización.

La disponibilidad real de Storage con el key format del proyecto y la
tabla `storage.objects` debe probarse con Supabase real.

### Pagos y recuperación de subida

`voucher_file_path` sigue siendo `NOT NULL` según la migración inicial y
representa la clave de objeto reservada. `voucher_storage_object_path`
queda NULL hasta que Storage confirme la carga. V7 añade:

- `voucher_upload_state`: `PENDING_UPLOAD`, `UPLOADED` o `FAILED`.
- `voucher_upload_attempts`.
- `voucher_upload_error`.
- Restricciones para que `UPLOADED` signifique que ambas rutas coinciden.

Flujo recuperable:

1. Crear la transacción con estado `SUBMITTED`, `voucher_file_path` como
   ruta aleatoria reservada, y estado `PENDING_UPLOAD`.
2. Subir el comprobante al bucket con el backend.
3. Si falla, guardar `FAILED` y el error saneado; reintentar usando la misma
   ruta reservada.
4. Si Storage confirma, actualizar `voucher_storage_object_path` y estado
   `UPLOADED`.
5. El propietario revisa manualmente mediante
   `review_payment_transaction()`. `authenticated` no tiene `UPDATE` directo
   sobre pagos; la función verifica `is_admin()`, fija usuario/fecha desde
   PostgreSQL y registra el evento en `audit_logs`.

El RPC de revisión puede ser invocado por el rol `authenticated`, pero solo
una sesión cuyo `auth.uid()` sea el propietario supera la comprobación. No
usa `current_user` dentro de una función elevada. El bootstrap del propietario
sigue sin `EXECUTE` para ningún rol de API.

Storage y PostgreSQL no comparten una transacción atómica. Deben probarse
fallos entre los pasos y crearse una rutina de conciliación de objetos
huérfanos y pagos pendientes.

### Artículos y snapshots financieros

Los triggers permiten insertar artículos y snapshots solamente desde el
rol efectivo `service_role`; no permiten UPDATE ni DELETE.

`order_item_adjustments` y `order_financial_adjustments` son tablas
append-only. Guardan tipo, delta, motivo, usuario y fecha. No sobrescriben
los registros de origen. Se permite SELECT/INSERT al propietario; los
updates y deletes no tienen política y se revocan.

### Privilegios efectivos previstos

V7 reconstruye los ACL de las tablas de aplicación V1/V6/V7: revoca
`ALL PRIVILEGES` —incluidos `TRUNCATE`, `DELETE`, `REFERENCES` y `TRIGGER`—
de `PUBLIC`, `anon`, `authenticated` y `service_role`, y después restablece
las operaciones compatibles con las políticas:

- `anon`: solo SELECT del catálogo/zones públicas sujeto a sus políticas.
- `authenticated`: SELECT sujeto a RLS; UPDATE solo en columnas operativas de
  pedidos; CRUD en categorías, catálogo, clientes, direcciones y tablas
  operativas únicamente donde las políticas V6 lo autorizan; SELECT/INSERT de
  ajustes sujeto a `is_admin()`. No tiene UPDATE de pagos ni
  INSERT/DELETE/TRUNCATE en pedidos, pagos, artículos, snapshots o auditoría.
- `service_role`: SELECT/INSERT de pedidos, artículos, pagos y snapshots;
  UPDATE de columnas operativas de pedidos y solo de los metadatos de carga
  del comprobante; INSERT de `audit_logs`; SELECT limitado a catálogo, zonas,
  clientes, direcciones y cotizaciones para validar el checkout.
- `service_role` no tiene UPDATE de estados de pago, permisos sobre perfiles,
  escritura de clientes/direcciones/cotizaciones, ni permisos de escritura en
  producción. El backend no podrá realizar esas operaciones hasta que una
  necesidad concreta y su autorización sean diseñadas y concedidas.

Se revocan grants directos heredados de `service_role` y `PUBLIC` en todas las
tablas de aplicación enumeradas en V1/V6/V7. Los grants restaurados para
`authenticated` no habilitan a un cliente normal a realizar operaciones
administrativas: RLS sigue aplicando, y las políticas mutativas existentes
requieren `is_admin()`. Esta declaración no demuestra los ACL efectivos ni la
ausencia de membresías heredadas; deben verificarse en staging con
`has_table_privilege` y pruebas de API.

### Auditoría

La política V6 `Admin audit logs FOR ALL` se elimina. El propietario puede
leer `audit_logs`, pero no insertar, actualizar, borrar ni truncar directamente.
El backend (`service_role`) solo recibe INSERT. La revisión de pagos escribe
un evento dentro de la misma transacción del cambio de estado. `owner_admin_events`
no es accesible por roles de aplicación; el bootstrap, como función definer,
escribe el evento bajo el propietario SQL.

## Objetos nuevos o reemplazados

- Tablas: `platform_settings`, `owner_admin_events`,
  `order_item_adjustments`, `order_financial_adjustments`.
- Funciones reemplazadas: `is_admin()`, `protect_profile_role()`,
  `protect_order_writes()`, `protect_order_item_snapshots()`,
  `protect_financial_snapshot_writes()`, `protect_payment_writes()`.
- Funciones nuevas: `bootstrap_owner_admin()`,
  `review_payment_transaction()`.
- Triggers reemplazados: protección de perfil, pedido, artículo, pago y
  snapshot financiero.
- Trigger nuevo: protección append-only de ajustes.
- Políticas de pedidos, perfiles, pagos y snapshots reemplazadas o
  separadas.
- Política administrativa amplia de `audit_logs` reemplazada por lectura
  exclusiva del propietario y escritura backend append-only.
- Bucket existente `payment-vouchers`: se reafirma privado; sin política
  pública ni INSERT de cliente.

## Aplicación inicial del propietario

Después de aplicar V1, V6 y V7 en un entorno de preparación:

1. Crear el usuario propietario en Supabase Auth.
2. Un operador autorizado abre SQL Editor como propietario de la base.
3. Ejecuta una única vez `public.bootstrap_owner_admin(UUID, TEXT, TEXT)`
   con el UUID Auth y un motivo auditable.
4. Verifica una sola fila ADMIN activa y que `public.is_admin()` devuelve
   true para esa sesión Auth.
5. No conceder acceso a la función desde roles API.

No llamar esta función desde Server Actions ni endpoints HTTP.

## Riesgos y límites pendientes

1. Debe confirmarse en el proyecto real que la petición con
   `SUPABASE_SECRET_KEY` llega al trigger con `current_user =
   'service_role'`. La documentación oficial confirma el mapeo general de
   secret key a `service_role`, no el contexto de cada extensión/trigger.
2. Deben confirmarse los grants explícitos y heredados de cada rol, las
   membresías y que no exista `TRUNCATE` efectivo para roles de aplicación.
   `BYPASSRLS` no sustituye privilegios SQL.
3. Debe probarse el privilegio de lectura/subida de Storage con una
   clave secret nueva y sin políticas INSERT.
4. La recuperación de propiedad requiere operación manual PostgreSQL.
5. La anonimización legal de PII no está implementada en V7.
6. La clave secreta debe permanecer en módulo server-only y no pasar por
   componentes cliente, respuestas, logs o bundles.
7. El backend debe validar precio, usuario, envío y comprobante. SQL no
   valida la firma binaria completa del archivo.
8. La migración está diseñada para ejecutarse una sola vez; V1 contiene
   `CREATE TYPE` sin `IF NOT EXISTS`, por lo que volver a ejecutar V1
   manualmente no es seguro.
9. Esta entrega no implementa el cliente Supabase server-side ni las acciones
   de creación de pedidos/pagos; la búsqueda estática previa del código de
   aplicación no encontró esa integración. La migración no hace que esas
   operaciones estén disponibles por sí sola.
10. El backend no podrá escribir clientes, direcciones, cotizaciones Sendifico,
    envíos, producción, gastos ni ajustes con los grants mínimos de V7. No se
    conceden esos permisos sin una especificación de operaciones concreta.

## Pruebas necesarias antes de producción

### PostgreSQL/Supabase real

1. Aplicar V1, V6 y V7 consecutivamente en una base de staging limpia.
2. Medir `current_user` en trigger con `sb_secret_...` y con clave pública
   anon/authenticated.
3. Confirmar bypass RLS, grants y permisos efectivos de `service_role`.
4. Confirmar una sola fila singleton y un solo ADMIN activo.
5. Ejecutar el bootstrap una vez y confirmar que el segundo intento falla.
6. Intentar crear perfiles ADMIN por anon, authenticated, propietario y
   service_role; solo el bootstrap SQL inicial debe crear al owner.
7. Comprobar `has_table_privilege` para todos los roles sobre todas las tablas
   de aplicación, especialmente `TRUNCATE`. Intentar INSERT/DELETE/TRUNCATE de
   pedidos como anon, usuario normal y propietario; deben fallar. Confirmar que
   las políticas V6 y sus operaciones previstas siguen funcionando.
8. Intentar modificación de todos los campos históricos; debe fallar.
9. Probar cada transición permitida y prohibida de estado.
   Intentar marcar un pedido como `PAYMENT_VERIFIED` sin pago verificado y
   confirmar que se rechaza; repetir después de la revisión manual exitosa.
10. Confirmar INSERT backend de pedido solo en `PENDING_PAYMENT`, timestamps
    generados por PostgreSQL e inserción de artículos/snapshot con la clave
    secret nueva.
11. Confirmar que service_role no puede cambiar el estado del pago, que solo
    puede actualizar metadatos de carga, que el usuario normal no puede llamar
    exitosamente al RPC de revisión, que el propietario no puede actualizar
    pagos directamente y que el RPC solo acepta su revisión después de
    `UPLOADED`.
12. Probar fallos de Storage antes/después de escribir el objeto y ejecutar
    la conciliación.
13. Probar acceso a comprobantes como anon, usuario normal, propietario y
    service_role.
14. Intentar UPDATE/DELETE/TRUNCATE de artículos, snapshots, ajustes y
    auditoría desde los roles de aplicación; confirmar que solo los INSERT
    autorizados funcionan.
15. Probar recuperación manual del propietario en staging.

### Revisión estática

La revisión del SQL confirma nombres de tablas/columnas contra V1/V6 y
ordena tablas antes de funciones/triggers que las usan. No sustituye una
validación con parser PostgreSQL ni demuestra grants, RLS efectiva, el rol
que observa el trigger o el comportamiento del bucket.

## Diferencias respecto a la V7 anterior

- Los INSERT backend de pedidos exigen `PENDING_PAYMENT` y fijan ambas fechas
  desde PostgreSQL.
- Se revocan privilegios completos en las tablas sensibles y se otorgan
  permisos mínimos, incluyendo revocación de `TRUNCATE`.
- Se elimina el UPDATE directo de pagos para `authenticated`; la revisión se
  realiza por un RPC `SECURITY DEFINER` limitado a `is_admin()`.
- La revisión manual exige comprobante `UPLOADED`, registra usuario/fecha y
  añade un evento de auditoría en la misma transacción.
- `audit_logs` deja de tener política `FOR ALL`; el propietario solo lee y el
  backend solo inserta.
- Se reconstruyen los ACL de las tablas V1/V6/V7: se eliminan grants heredados,
  incluidos `TRUNCATE`, y se documentan las operaciones backend sin permisos.
- No se afirma que `current_user` sea `service_role` sin comprobarlo en
  Supabase real.

## Referencia documental

- Supabase API Keys: https://supabase.com/docs/guides/getting-started/api-keys
  - Documenta las secret keys `sb_secret_...`, su uso solo en backend, el
    mapeo a `service_role` y `BYPASSRLS`.
- PostgreSQL: `current_user` es la identidad efectiva de ejecución; la
  prueba de V7 depende de que PostgREST configure el rol esperado antes de
  que se invoque el trigger.
