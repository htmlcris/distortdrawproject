# Sendifico en Ecuador

El servidor usa la [API pública](https://api.sendifico.com/api/public/openapi.yaml) con versión `2026-01-01`, país EC y moneda USD.

## Configuración local

1. Guarda una dirección de remitente en Sendifico y crea una clave en [Integraciones](https://app.sendifico.com/integrations).
2. Añade `SENDIFICO_API_KEY` al archivo privado `.env`. Evita el prefijo `NEXT_PUBLIC_`.
3. Ejecuta `node --env-file=.env scripts/sendifico-senders.mjs` desde la raíz. Solo consulta las direcciones. Identifica el remitente de tu taller y añade su ID numérico como `SENDIFICO_SENDER_ADDRESS_ID` en el mismo archivo.
4. Reinicia el servidor de desarrollo. En checkout introduce provincia y cantón. Si aparece el selector de parroquia, elige una y vuelve a cotizar. Cotizar no genera una guía.

La aplicación necesita las tablas y permisos de las migraciones existentes de Supabase, incluida `20261210000002_shipping_quote_orders.sql`. Las cotizaciones guardadas caducan en 30 minutos. El paquete se estima según la cantidad de prendas. Verifica peso, medidas, transportista y tarifa antes de comprar.

## Despacho

En Administración → Envíos, introduce el UUID de un pedido con pago verificado y cotización con parroquia. Crea el borrador una sola vez. El identificador externo en Sendifico es el UUID del pedido. Si hay un corte de red comprueba ese identificador en Sendifico antes de reintentar.

Compra la guía desde Sendifico. Consulta el estado y el número de guía desde el panel. Cuando el pedido esté en `PACKAGED` y entregues el paquete, registra allí el despacho con la transportista y guía definitivas. La consulta de estado es de solo lectura.

Para pruebas locales sin credenciales ejecuta `node --test tests/sendifico.test.cjs`.
