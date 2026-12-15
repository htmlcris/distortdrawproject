# REGISTRO DE DECISIONES TÉCNICAS (ADR) — DISTORTDRAW STUDIO

> **Versión:** 5.0.0 (Fase 1 — Preparación, Cifrado de Sobres y Validación Empírica)  
> **Fecha:** Noviembre 2026  
> **Rol:** Arquitecto de Software & Auditor Técnico

---

## Índice de Decisiones Arquitectónicas

1. [ADR-001: Evaluación Técnica Empírica: vinext vs. OpenNext en Cloudflare Workers](#adr-001-evaluación-técnica-empírica-vinext-vs-opennext-en-cloudflare-workers)
2. [ADR-002: Descarte de Prisma a Favor de Supabase Client y Migraciones SQL Puras](#adr-002-descarte-de-prisma-a-favor-de-supabase-client-y-migraciones-sql-puras)
3. [ADR-003: Estrategia de Alojamiento y Descarte de Vercel Hobby para Uso Comercial](#adr-003-estrategia-de-alojamiento-y-descarte-de-vercel-hobby-para-uso-comercial)
4. [ADR-004: Sistema de Respaldo con Cifrado de Sobres (Envelope Encryption) y Métricas Medidas](#adr-004-sistema-de-respaldo-con-cifrado-de-sobres-envelope-encryption-y-métricas-medidas)
5. [ADR-005: Token de Rastreo: Transmisión Exclusiva en Cuerpo HTTPS, No-Referrer y Respuestas Uniformes](#adr-005-token-de-rastreo-transmisión-exclusiva-en-cuerpo-https-no-referrer-y-respuestas-uniformes)
6. [ADR-006: Gobernanza de Datos (LOPDP Ecuador): Cédula No Obligatoria y Segregación por Finalidad](#adr-006-gobernanza-de-datos-lopdp-ecuador-cédula-no-obligatoria-y-segregación-por-finalidad)
7. [ADR-007: Modelo de Productos Desacoplado (Textiles vs. No Textiles) y Variantes Dinámicas](#adr-007-modelo-de-productos-desacoplado-textiles-vs-no-textiles-y-variantes-dinámicas)
8. [ADR-008: Desglose Financiero Exhaustivo y Registro de Defectuosos / Cancelaciones](#adr-008-desglose-financiero-exhaustivo-y-registro-de-defectuosos--cancelaciones)
9. [ADR-009: Plazos de Producción Dinámicos con Registro de Excepciones del Administrador](#adr-009-plazos-de-producción-dinámicos-con-registro-de-excepciones-del-administrador)
10. [ADR-010: Verificación Manual Estricta de Transferencias Bancarias (Upload != Confirmado)](#adr-010-verificación-manual-estricta-de-transferencias-bancarias-upload--confirmado)

---

## ADR-004: Sistema de Respaldo con Cifrado de Sobres (Envelope Encryption) y Métricas Medidas

### Contexto
Para garantizar la confidencialidad, integridad y automatización de los respaldos sin exponer claves maestras ni comprometer el rendimiento, se requiere un esquema criptográfico industrial para bases de datos relacionales y almacenamiento de objetos.

### Decisión Técnica: Cifrado de Sobres (Envelope Encryption)
1. **Esquema de Claves en Dos Niveles:**
   - **Key Encryption Key (KEK) — Clave Maestra:**
     - Clave simétrica AES-256 (32 bytes) gestionada de forma externa en un servicio de secretos (KMS o variable de entorno de alta seguridad en el servidor de backups).
     - La KEK **nunca toca el almacenamiento de respaldos** ni reside en el repositorio.
   - **Data Encryption Key (DEK) — Clave de Datos Efímera:**
     - Por cada respaldo generado, el script genera una DEK aleatoria de 256 bits (`crypto.getRandomValues(32)`).
     - El volcado lógico (`dump.sql` y archivos de storage) se cifra con la DEK mediante **AES-256-GCM** (con vector de inicialización IV de 96 bits y etiqueta de autenticación de 128 bits).
     - La DEK se cifra con la KEK maestra (`encrypted_dek = encrypt(DEK, KEK)`).
   - **Estructura del Paquete de Respaldo:**
     - El archivo resultante contiene: `[Encrypted DEK Header (512 bytes)] + [IV (12 bytes)] + [Payload Cifrado con AES-GCM] + [Tag de Autenticación (16 bytes)]`.
2. **Separación Física de Almacenamiento:**
   - Los archivos de respaldo cifrados se transmiten a dos destinos externos independientes:
     - **Destino A:** Cloudflare R2 (`distortdraw-backups-primary`).
     - **Destino B:** AWS S3 / Backblaze B2 (`distortdraw-backups-secondary`).
   - Las llaves maestras residen en un llavero criptográfico offline (*cold storage*) resguardado por el propietario.
3. **Diferenciación Estricta entre Estimaciones y Mediciones Reales:**
   - **RPO (Punto Objetivo):** 24 horas (respaldo automático diario programado a las 02:00 UTC).
   - **RTO Teórico vs. RTO Medido en Prueba:**
     - *Estimación teórica previa:* 15 a 35 minutos.
     - *Métrica real medida en TEST-03:* Se registra el tiempo cronometrado exacto de volcado, cifrado de sobres, descifrado y restauración en una base de datos limpia.

---

## ADR-005: Token de Rastreo: Transmisión Exclusiva en Cuerpo HTTPS, No-Referrer y Respuestas Uniformes

### Contexto
Transmitir tokens de seguridad en la URL (`/rastreo?token=...`) genera vulnerabilidades críticas de fuga de credenciales:
- Quedan registrados en los logs de servidores web, balanceadores y proxies intermedios.
- Se filtran en el encabezado HTTP `Referer` hacia sitios externos.
- Quedan almacenados en el historial del navegador del usuario y pueden ser leídos por extensiones maliciosas.

### Decisión Técnica
1. **Cero Tokens en Parámetros de URL:**
   - Queda terminantemente prohibido incluir el `tracking_token` en query strings de la URL.
   - La consulta de pedido se realiza exclusivamente mediante una solicitud HTTP **POST** sobre HTTPS a la ruta `/api/order/track` o Server Action con el payload en el cuerpo JSON:
     ```json
     {
       "orderNumber": "DD-2026-1042",
       "token": "7e4b4bfb703d29ed584353bd278b78feaf57f8a33b32ca2c"
     }
     ```
2. **Encabezados de Seguridad Estrictos:**
   - La aplicación implementa `Referrer-Policy: no-referrer` en todas las respuestas para evitar cualquier filtración de cabeceras.
3. **Sanitización Estricta de Logs (Log Sanitization):**
   - El middleware y los handlers de Next.js filtran y eliminan cualquier campo llamado `token` o `tracking_token` antes de emitir trazas de log o auditoría.
4. **Respuestas Uniformes y Protección contra Ataques de Tiempos (Timing Attacks):**
   - Para evitar que un atacante determine si un número de orden existe o no, el servidor implementa:
     - **Comparación en Tiempo Constante:** Se calcula el SHA-256 del token recibido y se compara con `crypto.timingSafeEqual`.
     - **Respuesta Idéntica en Errores:** Tanto si la orden no existe como si el token es incorrecto, el servidor devuelve exactamente el mismo código de estado y mensaje:
       ```json
       {
         "success": false,
         "error": "No se encontró el pedido o las credenciales de rastreo son inválidas."
       }
       ```
     - Si la orden no existe, el servidor ejecuta un cálculo de hash dummy para igualar los milisegundos de procesamiento antes de responder.

---

## ADR-006: Gobernanza de Datos (LOPDP Ecuador): Cédula No Obligatoria y Segregación por Finalidad

### Contexto
De conformidad con la Ley Orgánica de Protección de Datos Personales (LOPDP) de Ecuador:
- El **Artículo 15 de la LOPDP** consagra el **Derecho de Eliminación (Supresión)** del titular de los datos.
- Sin embargo, el derecho a la eliminación encuentra una limitación legítima en el cumplimiento de obligaciones legales tributarias (normativa del SRI), las cuales exigen conservar los comprobantes de venta durante **7 años**.
- Se debe diferenciar de forma categórica la conservación de datos tributarios mínimos de la conservación de datos personales de entrega logística.

### Decisión Técnica y Legal
1. **La Cédula de Identidad NO es Obligatoria para Todos los Pedidos:**
   - Conforme a la Resolución del SRI en Ecuador (Reglamento de Comprobantes de Venta), las compras inferiores a **$50.00 USD** pueden emitirse válidamente a **"Consumidor Final"** sin exigir el número de cédula o RUC del comprador.
   - La cédula de identidad se solicitará **única y exclusivamente** cuando:
     a) El monto de la orden supere los $50.00 USD.
     b) El cliente solicite expresamente factura con datos para crédito tributario.
     c) El servicio de courier interprovincial (Servientrega / LaarCourier) exija de forma obligatoria la cédula del destinatario para la emisión de la guía física de remisión.
   - Para entregas locales en punto de retiro o courier local sin exigencia de guía fiscal, no se exige la cédula.
2. **Segregación de Conservación por Finalidad:**
   - **Finalidad Logística (Entrega Física):** Dirección domiciliaria detallada, geolocalización, referencias del inmueble y teléfono de contacto para el motorizado.
     - *Política:* Estos datos se conservan únicamente hasta que el pedido alcanza el estado `DELIVERED` o `CANCELLED`. Tras 30 días de la entrega a satisfacción (para gestionar posibles cambios o reclamos de garantía), los campos de dirección y teléfono se anonimizan (`ANONIMIZADO`), eliminando la información sensible.
   - **Finalidad Tributaria / Fiscal (SRI):** Nombre/Razón social, RUC/Cédula (si aplicó), fecha, número correlativo de comprobante y desglose monetario de la transacción.
     - *Política:* Estos datos mínimos se conservan bajo cifrado en reposo durante los **7 años legales exigidos por el Código Tributario ecuatoriano**, con acceso estrictamente restringido al administrador para fines contables.
