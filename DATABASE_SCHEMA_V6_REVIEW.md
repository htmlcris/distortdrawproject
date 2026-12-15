# DISTORTDRAW STUDIO - Revisión de Esquema y Seguridad V6

## Alcance

Esta revisión complementa la migración inicial
`20261116000001_initial_schema.sql`. La migración inicial no debe
reescribirse ni ejecutarse hasta haber sido aplicada al proyecto destino.
La migración complementaria debe ejecutarse inmediatamente después.

## Modelo complementario

### Catálogo

- `categories`: categorías públicas camisetas y hoodies.
- `artworks`: conserva las 19 obras originales.
- `products`: una fila por obra y prenda, para un total teórico de 76
  combinaciones.
- `product_variants`: identifica la combinación exacta de obra, prenda,
  talla y color.
- `product_images`: imágenes públicas asociadas a cada producto.

Las variantes no representan inventario terminado. Todas se marcan como
producción bajo demanda. Los precios actuales son:

- Camiseta clásica: USD 25.00.
- Camiseta oversize: USD 35.00.
- Hoodie clásico: USD 44.99.
- Hoodie oversize: USD 49.99.

Colores y tallas quedan restringidos por comprobaciones SQL.

### Clientes y direcciones

- `customers`: identidad registrada o invitada.
- `customer_addresses`: direcciones asociadas a un cliente.
- Un invitado no necesita `auth_user_id`.
- Un cliente registrado tiene `auth_user_id` y está ligado a `auth.users`.

### Pedidos

`orders` conserva los datos existentes y añade:

- `customer_id`
- `auth_user_id`
- `shipping_address_id`
- `shipping_quote_id`
- `currency`
- `payment_method`
- `source`

`order_items` conserva los snapshots históricos de precio y costo.

### Envios y seguimiento

- `shipping_quotes` prepara cotizaciones de Sendifico sin integrar una API.
- `shipments` almacena el envío confirmado y su referencia.
- `order_tracking_events` conserva eventos internos y externos.
- El hash de seguimiento existente debe contener exactamente 64 caracteres
  hexadecimales.

El valor plano del token nunca se almacena. Los invitados deben consultar
mediante una Server Action o endpoint de servidor que valide el token.

### Pagos

`payment_transactions` conserva los comprobantes de transferencia. Se
restringe el destino bancario a Banco Pichincha y se incorpora una ruta
privada de Storage.

El estado `SUBMITTED` no confirma el pago. Solo el flujo administrativo
debe cambiarlo a `VERIFIED` o `REJECTED`.

### Producción y finanzas

Se conservan las tablas existentes de producción, incidencias, gastos,
mermas y snapshots financieros.

Los datos internos se limitan a administradores mediante RLS.

## Seguridad RLS

La migración:

- Habilita RLS en las tablas nuevas.
- Permite lectura pública solo al catálogo y zonas de envío activas.
- Impide a visitantes crear pedidos, artículos o pagos.
- Permite al cliente autenticado consultar solamente sus propios pedidos.
- Permite a administradores operar las tablas administrativas.
- Impide lecturas públicas de pagos, comprobantes, envíos, finanzas y
  registros internos.
- No crea políticas públicas permissivas.

### Función administrativa

`public.is_admin()` es `SECURITY DEFINER`, tiene `search_path = ''` y
consulta únicamente perfiles activos con rol `ADMIN`.

Todas las políticas administrativas usan:

- `USING (public.is_admin())`
- `WITH CHECK (public.is_admin())`

### Protección de roles

Un usuario no puede editar su propio rol o estado administrativo. Un
usuario no puede asignar `ADMIN` si ya existe un administrador activo.
La primera creación debe hacerse fuera del frontend.

### Protección de datos históricos

La migración añade triggers que:

- Impiden pedidos creados directamente por clientes.
- Permiten la creación de pedidos solamente desde el rol `service_role`.
- Impiden modificar identidad, totales, moneda o método de pago mediante
  una actualización posterior.
- Impiden actualizar o eliminar snapshots de artículos.
- Impiden modificar o eliminar snapshots financieros.
- Permiten insertar pagos solo mediante `service_role`.
- Permiten al administrador revisar pagos sin confirmar automáticamente.

Las operaciones normales deben ejecutarse desde Server Actions en el
servidor con la clave secreta. La clave secreta no debe aparecer en
componentes ni variables públicas.

## Storage

El bucket `payment-vouchers` se crea privado. El límite configurado es
5 MB y los tipos admitidos son JPEG, PNG, WebP y PDF.

No existe política pública de escritura o lectura. Los administradores
pueden leer, actualizar y eliminar objetos mediante RLS. La Server Action
debe subir mediante el backend con credenciales exclusivas de servidor.

## Creación del primer administrador

Crear primero al usuario en Supabase Auth. Después, desde el SQL Editor
como propietario del proyecto o usando una sesión de instalación
autorizada, ejecutar una instrucción equivalente a:

```sql
INSERT INTO public.profiles (
  id,
  full_name,
  role,
  is_active
)
VALUES (
  '<UUID_DEL_USUARIO_AUTH>',
  'Propietario DISTORTDRAW',
  'ADMIN',
  TRUE
)
ON CONFLICT (id) DO UPDATE
SET role = 'ADMIN',
    is_active = TRUE,
    full_name = EXCLUDED.full_name;
```

El segundo paso debe ejecutarse una sola vez. El frontend no debe exponer
ninguna acción para crear administradores.

## Validación recomendada antes de aplicar

1. Ejecutar ambas migraciones en una base de datos temporal.
2. Confirmar que existen exactamente 19 obras activas.
3. Confirmar 76 productos activos de obra/prenda.
4. Confirmar el conteo de variantes por prenda.
5. Ejecutar pruebas con roles `anon`, `authenticated` no administrador y
   `authenticated` administrador.
6. Confirmar que `anon` no puede insertar pedidos, artículos ni pagos.
7. Confirmar que el cliente autenticado solo ve sus propios pedidos.
8. Confirmar que el bucket es privado y que ningún usuario puede descargar
   comprobantes sin ser administrador.
9. Confirmar que el primer administrador puede actualizar estados de pago
   sin tener acceso de escritura directa al cliente.

## Riesgos y decisiones externas pendientes

1. Configurar credenciales reales de Sendifico y un contrato de cotización.
2. Confirmar dirección remitente, tarifas y zonas soportadas.
3. Confirmar datos bancarios públicos necesarios para transferencias.
4. Configurar correo y WhatsApp de notificaciones.
5. Definir el token de seguimiento y su algoritmo de comparación en el
   servidor.
6. Implementar endpoints de Server Action que usen la clave secreta.
7. Definir retención y anonimización LOPDP real.
8. Completar feriados ecuatorianos o permitiendo excepciones administrativas.
9. Confirmar si se requiere cédula según monto o envío.
10. Configurar límites reales de Cloudflare/VPS y backups cifrados.
