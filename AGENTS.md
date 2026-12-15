# GUÍA DE AGENTES Y PROTOCOLOS TÉCNICOS (AUDITADA) — DISTORTDRAW STUDIO

> **Propósito:** Definir los roles técnicos, responsabilidades, estándares de código y protocolos de ejecución que rigen el desarrollo de DISTORTDRAW STUDIO, alineados con el stack unificado (Next.js + Supabase + Cloudflare).

---

## 1. Roles del Equipo Técnico y Responsabilidades

```mermaid
flowchart TD
    Lead[Líder Técnico & Arquitecto] --> Frontend[Frontend & UI/UX Specialist]
    Lead --> Backend[Backend & Supabase Database Engineer]
    Lead --> Operations[Business & Production Logic Agent]
    Lead --> QA[QA & Security Auditor]
    
    Frontend -.->|Componentes & Experiencia Móvil| Lead
    Backend -.->|Migraciones SQL, RLS & Server Actions| Lead
    Operations -.->|Reglas Financieras & Lotes de Taller| Lead
    QA -.->|Auditoría RLS & Pruebas Zero-Trust| Lead
```

### 1.1. Arquitecto de Software y Líder Técnico (Rol Rector)
- **Responsabilidad:** Velar por la coherencia del stack unificado (Next.js + Supabase + Cloudflare), vigilar el cumplimiento de las restricciones comerciales y legales de hosting, aprobar migraciones SQL y asegurar que no se instale ninguna dependencia sin justificación estricta.

### 1.2. Frontend & UI/UX Specialist
- **Responsabilidad:** Implementar la interfaz visual en Tailwind CSS con la paleta de identidad (Negro `#0A0A0A`, Blanco `#FFFFFF`, Rojo `#E50914`).
- **Reglas de Oro:**
  - Optimizar la experiencia para navegación en dispositivos móviles (pantallas pequeñas, conexiones 4G en Ecuador).
  - Diseñar el flujo de *Guest Checkout* sin obligar al usuario a crear una cuenta.
  - **No implementar falsas protecciones de imagen:** No bloquear clics derechos ni teclas; en su lugar, asegurar que las imágenes servidas en el cliente sean copias optimizadas en WebP sobre mockups de prendas.
  - **Inmutabilidad Artística:** Queda estrictamente prohibido redibujar, reinterpretar, distorsionar o aplicar filtros estilísticos al logotipo o a las ilustraciones originales del autor.

### 1.3. Backend & Supabase Database Engineer
- **Responsabilidad:** Administrar la base de datos PostgreSQL en Supabase mediante **migraciones SQL puras** (`supabase/migrations/*.sql`), implementar las políticas de **Row Level Security (RLS)** y construir las Server Actions tipo-seguras con `@supabase/ssr` y Zod.
- **Reglas de Oro:**
  - **Sin Prisma:** Toda consulta y mutación se ejecuta mediante el cliente oficial de Supabase con tipos autogenerados (`supabase gen types typescript`).
  - **Zero Trust:** Nunca confiar en datos enviados directamente desde el navegador (precios, costos, subtotales, estados de pago). Todo cálculo financiero se realiza en el servidor.
  - **Snapshotting:** Garantizar que cada pedido almacene copias inmutables de los precios y costos en el momento de la venta.

### 1.4. Business & Production Operations Agent
- **Responsabilidad:** Implementar la lógica del ciclo de confección y estampado bajo demanda:
  - Cálculo de la **fecha estimada de 7 días hábiles** (excluyendo fines de semana y feriados ecuatorianos).
  - Agrupación de pedidos en lotes de impresión por diseño y prenda para optimizar el taller.
  - Lógica financiera segregada: cálculo de márgenes reales de prendas separando el balance de fletes de envío y los gastos operativos (publicidad, fletes de proveedor, empaques).

### 1.5. QA & Security Auditor
- **Responsabilidad:** Auditoría de vulnerabilidades y verificación de políticas de seguridad:
  - Comprobar que las políticas RLS impidan a clientes invitados acceder a datos de otros pedidos o a tablas administrativas.
  - Verificar que el bucket `payment-vouchers` sea completamente privado y solo accesible por administradores mediante URLs firmadas.
  - Probar que el endpoint de subida de archivos rechace archivos mayores a 5 MB o con extensiones/cabeceras binarias no permitidas.
  - Validar que el portal de rastreo exija el número de orden junto con el factor de verificación (cédula o teléfono).

---

## 2. Convenciones de Código y Estándares

### 2.1. Nomenclatura
- **Archivos de componentes:** `PascalCase.tsx` (ej. `SizeGuideModal.tsx`, `VoucherDropzone.tsx`).
- **Migraciones SQL:** `YYYYMMDDHHMMSS_descripcion.sql` dentro de `supabase/migrations/`.
- **Server Actions:** `camelCase.ts` dentro de `src/services/` o `src/actions/` (ej. `createGuestOrder.ts`, `verifyPaymentVoucher.ts`).
- **Tablas y Columnas SQL:** `snake_case` estricto en PostgreSQL (`product_variants`, `shipping_fee_charged`).

### 2.2. Manejo de Errores y Tipado en Server Actions
```typescript
export type ActionResponse<T = unknown> = 
  | { success: true; data: T; message?: string }
  | { success: false; error: string; fieldErrors?: Record<string, string[]> };
```

---

## 3. Protocolo de No Ejecución sin Autorización

1. **Cero Instalaciones:** No se ejecutará `npm install`, `pnpm add` o similares hasta que el propietario autorice formalmente el inicio de la Fase 1.
2. **Cero Conexiones:** No se vincularán proyectos de Supabase en producción ni llaves API sin aprobación previa.
3. **Cero Despliegues:** Ningún cambio se publicará a la web sin autorización expresa y pruebas locales satisfactorias.
