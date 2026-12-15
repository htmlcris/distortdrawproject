# ARQUITECTURA TÉCNICA DEL SISTEMA (VALIDADA) — DISTORTDRAW STUDIO

> **Versión:** 5.0.0 (Fase 1 — Preparación, Cifrado de Sobres y Validación Empírica)  
> **Enfoque:** Resiliencia de Despliegue, Cifrado de Sobres (Envelope Encryption) y Privacidad LOPDP

---

## 1. Topología del Sistema y Stack Tecnológico

```mermaid
flowchart TB
    subgraph Clients [Capa de Clientes]
        GuestMobile[Compradores Invitados - Móviles 4G Ecuador]
        GuestDesktop[Compradores Invitados - Escritorio]
        AdminApp[Administrador / Propietario]
    end

    subgraph HostingInfrastructure [Infraestructura de Alojamiento]
        CFWorkers[Cloudflare Workers - vinext / OpenNext]
        EdgeNetwork[Cloudflare Edge Cache & SSL Estricto]
    end

    subgraph AppPlatform [Next.js 15 App Router]
        StorefrontApp[Storefront: Catálogo & Guest Checkout]
        AdminAppModule[Backoffice Admin: Catálogo, Pedidos, Taller & Finanzas]
        ServerActionsHandler[Server Actions - Validación Zod & Zero-Trust]
        TrackingModule[Módulo de Rastreo: POST HTTPS + Hash SHA-256]
    end

    subgraph SupabaseCloud [Plataforma Primaria Supabase]
        SupaAuth[Supabase Auth - Sesiones Seguras Admin]
        SupaPostgres[(PostgreSQL 16+ - RLS Habilitado al 100%)]
        PublicBucket[(Bucket Público: web-artworks)]
        PrivateBucket[(Bucket Privado: payment-vouchers)]
    end

    subgraph DisasterRecovery [Sistema de Respaldo 3-2-1 con Cifrado de Sobres]
        BackupWorker[Exportador Desatendido KEK/DEK]
        R2Primary[(Destino A: Cloudflare R2 - distortdraw-backups-primary)]
        S3Secondary[(Destino B: AWS S3 / Backblaze B2 - distortdraw-backups-secondary)]
    end

    subgraph RealWorldOps [Operaciones Reales]
        EcuadorBanks[Banca en Línea Ecuador - Pichincha / Guayaquil]
        CouriersEC[Couriers Ecuador - Servientrega / LaarCourier]
    end

    GuestMobile --> EdgeNetwork
    GuestDesktop --> EdgeNetwork
    AdminApp --> EdgeNetwork
    EdgeNetwork --> CFWorkers
    CFWorkers --> StorefrontApp
    CFWorkers --> AdminAppModule

    StorefrontApp --> ServerActionsHandler
    AdminAppModule --> ServerActionsHandler
    StorefrontApp --> TrackingModule

    ServerActionsHandler --> SupaAuth
    ServerActionsHandler --> SupaPostgres
    ServerActionsHandler --> PublicBucket
    
    %% Flujo de Subida Directa para Comprobantes Bancarios
    StorefrontApp -.->|1. Solicita URL Firmada| ServerActionsHandler
    ServerActionsHandler -.->|2. Retorna Presigned URL| StorefrontApp
    StorefrontApp -->|3. Subida Directa Binaria| PrivateBucket

    AdminApp -.->|Cotejo de Saldo Real en App Bancaria| EcuadorBanks
    AdminAppModule --> CouriersEC

    SupaPostgres -.->|Dump Diario con DEK Efímera| BackupWorker
    BackupWorker --> R2Primary
    BackupWorker --> S3Secondary
```

---

## 2. Decisión de Infraestructura: OpenNext vs. vinext

### 2.1. Estado Actual de la Documentación Oficial de Cloudflare
- **Cloudflare recomienda formalmente `vinext` para proyectos nuevos**, impulsando un runtime nativo y compilación con Vite.
- **`vinext` se encuentra en fase Beta**, mientras que **OpenNext (`@opennextjs/cloudflare`)** es la alternativa consolidada en producción para aplicaciones existentes.

### 2.2. Protocolo de Pruebas Empíricas en la Fase 1
1. `npx vinext check` y `npx vinext init` para evaluar la compatibilidad del árbol de rutas de Next.js 15.
2. Compilación y preview con `@opennextjs/cloudflare`.
3. Evaluación de las primitivas críticas:
   - App Router y layouts anidados.
   - Server Actions con validación Zod.
   - Supabase SSR (`@supabase/ssr`) y propagación de cookies `Set-Cookie`.
   - Subida directa (*Presigned URLs*) a Supabase Storage.
   - Consumo de memoria (límite de 128 MB) y tiempo de CPU (límite de 10 ms).
4. **Plan de Respaldo Inmediato:** En caso de que ambos adaptadores presenten fallos por límites de serverless, se activa el despliegue en **Contenedor Node.js en VPS Linux (Hetzner / DigitalOcean)**.

---

## 3. Rediseño del Sistema de Respaldos: Cifrado de Sobres (Envelope Encryption)

```mermaid
flowchart TD
    subgraph Origen [Entorno de Base de Datos y Storage]
        DB[(PostgreSQL Supabase)]
        StorageFiles[Archivos de Comprobantes y Artes]
    end

    subgraph Cifrado [Motor de Cifrado de Sobres]
        GenDEK[Generador: Genera DEK de 256 bits efímera única]
        DataEncrypt[Cifra Dump y Archivos con DEK usando AES-256-GCM]
        KEK[Key Encryption Key Maestra en KMS / Cold Storage]
        KeyEncrypt[Cifra la DEK usando la KEK Maestra]
        EnvelopePackage[Arma Paquete: DEK Cifrada + IV + Payload Cifrado + Tag]
    end

    subgraph Destinos [Almacenamiento Offsite Cifrado - CERO GIT]
        DestA[(Destino A: Cloudflare R2)]
        DestB[(Destino B: AWS S3 / Backblaze B2)]
    end

    DB --> GenDEK
    StorageFiles --> GenDEK
    GenDEK --> DataEncrypt
    DataEncrypt --> EnvelopePackage
    
    KEK --> KeyEncrypt
    GenDEK --> KeyEncrypt
    KeyEncrypt --> EnvelopePackage
    
    EnvelopePackage --> DestA
    EnvelopePackage --> DestB
```

### Reglas de Seguridad del Respaldo:
1. **Eliminación Total de Git:** Queda estrictamente prohibido respaldar datos en Git.
2. **Cifrado de Sobres:** Cada respaldo utiliza una clave de datos (DEK) efímera de un solo uso; la clave maestra (KEK) nunca se expone en tránsito ni se guarda en los buckets.
3. **Doble Destino Externo Independiente:** Cloudflare R2 y AWS S3 / Backblaze B2.
4. **Separación de Claves:** La KEK reside fuera de la nube en almacenamiento seguro offline.
5. **Métricas de Recuperación Reales (RTO y RPO):**
   - **RPO:** 24 horas.
   - **RTO Teórico vs Medido:** Se diferencia el estimado de 15 a 35 minutos del resultado que se cronometre y certifique en la prueba empírica de restauración (**TEST-03**).

---

## 4. Rastreo Seguro sin URLs: POST HTTPS, No-Referrer y Hash SHA-256

```mermaid
sequenceDiagram
    autonumber
    actor Cliente
    participant Browser as Navegador del Cliente
    participant Server as Next.js API / Server Action
    participant Crypto as Web Crypto API
    participant DB as PostgreSQL (Supabase)

    Cliente->>Browser: Ingresa a /rastreo e introduce Número de Pedido y Token
    Browser->>Server: POST /api/order/track (Body JSON: { orderNumber, token })
    Note over Browser,Server: Cero tokens en URL. Header: Referrer-Policy: no-referrer
    Server->>Crypto: crypto.subtle.digest('SHA-256', token_recibido)
    Crypto-->>Server: Hash resultante (64 hex chars)
    Server->>DB: SELECT * FROM orders WHERE order_number = $1
    alt Orden Existe Y Hash Coincide (crypto.timingSafeEqual)
        DB-->>Server: Retorna datos de la orden
        Server-->>Browser: JSON { success: true, order: { status, deliveryDate, ... } }
    else Orden No Existe O Hash Inválido
        Note over Server: Ejecuta cálculo dummy para evitar Timing Attacks
        Server-->>Browser: JSON { success: false, error: "Pedido o credenciales inválidas" } (404/403 uniforme)
    end
```

### Directrices de Protección del Token:
- **Cero Tokens en URLs:** El token nunca viaja en query params ni forma parte de enlaces indexables o registrables en historial.
- **Transmisión Segura:** Enviado exclusivamente en el cuerpo de una petición POST cifrada por TLS/HTTPS.
- **Referrer-Policy:** La aplicación envía `Referrer-Policy: no-referrer`.
- **Sanitización de Logs:** Middleware y handlers eliminan el campo `token` antes de emitir cualquier traza de registro.
- **Respuestas Uniformes:** Respuesta idéntica en tiempo constante ante órdenes inexistentes o tokens erróneos para prevenir ataques de enumeración.

---

## 5. Gobernanza de Datos (LOPDP Ecuador) y Envíos

### Requisitos Reales de Couriers en Ecuador (Servientrega / LaarCourier):
1. Nombres y Apellidos completos del destinatario.
2. Cédula de Identidad o RUC del comprador (exigida cuando el pedido supera los $50.00 USD conforme a normativa del SRI o cuando el courier emite guía física interprovincial con controles policiales).
3. Número de teléfono celular para entrega.
4. Dirección completa con provincia, cantón, calle principal, número, calle secundaria y referencia.

### Política de Privacidad y Segregación por Finalidad:
- **Cédula Condicional:** En compras menores a $50.00 USD con retiro local o sin exigencia de guía fiscal, no se exige la cédula (emitido a Consumidor Final).
- **Finalidad Logística (Entrega):** Datos de dirección detallada y teléfono se anonimizan a los 30 días posteriores a la entrega a satisfacción (`DELIVERED`).
- **Finalidad Tributaria (SRI):** Comprobantes fiscales y datos mínimos de facturación se conservan cifrados en reposo durante los **7 años exigidos por el Código Tributario ecuatoriano**.
