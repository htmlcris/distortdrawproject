# PLAN DE PROYECTO (VALIDADO) — DISTORTDRAW STUDIO

> **Versión:** 5.0.0 (Fase 1 — Preparación, Cifrado de Sobres y Validación Empírica)  
> **Líder Técnico & Auditor:** Arquitecto de Software  
> **Fecha:** Noviembre 2026  
> **Estado:** Fase 1 — Setup y Pruebas Técnicas Aisladas Autorizadas

---

## 1. Visión y Modelo Operativo

**DISTORTDRAW** es una marca de *streetwear* ecuatoriana independiente de autor, sustentada en las ilustraciones y el arte original de su creador.

### Principios Fundamentales del Negocio:
1. **Confección Bajo Demanda (Made-to-Order):** No se inmoviliza capital en inventario pre-impreso masivo.
2. **Estimación Inicial de 7 Días Hábiles:** Plazo de producción artesanal flexible, modificable por el administrador ante contingencias o temporadas altas.
3. **Validación Manual de Pagos:** Transferencia bancaria nacional ecuatoriana (Banco Pichincha, Banco Guayaquil). La carga del comprobante ubica el pedido en espera; **ningún pedido entra a producción sin la aprobación manual del administrador tras contrastar su cuenta bancaria.**
4. **Flete de Envío Segregado:** Cobrado al comprador y auditado de forma independiente al margen de las prendas.

---

## 2. Auditoría y Confirmación de Activos de Marca

Se ha inspeccionado formalmente la carpeta de recursos del propietario ubicada en:  
`c:\Users\Usuario\Desktop\DistortDraw Studio`

### Activos Verificados y Disponibles:
1. **Logotipo Oficial:** `loguito distortdraw si.png` (Isotipo y logotipo de marca preservados sin alteraciones).
2. **Fondo de Marca:** `fondo distortdraw.png` (Arte de fondo oficial).
3. **Catálogo Borrador Preliminar:** `catalogo borrador 2.docx` (Documento de trabajo con referencias visuales y precios tentativos de borrador: Camiseta clásica $25.00, Camiseta oversize $35.00, Hoodie clásico $44.99, Hoodie oversize $49.99).
4. **Ficha de Tallas Confirmadas (`tallas.txt`):**
   - **Camiseta de algodón adulto (Regular):** XS, S, M, L, XL.
   - **Camiseta oversize:** S, M, L, XL.
   - **Hoodie adulto clásico:** S, M, L, XL.
   - **Hoodie adulto oversize:** S, M, L, XL.

> **Reglas Obligatorias Sobre Recursos y Medidas:**  
> - **Precios y Costos No Definitivos:** Los valores del borrador son referencias iniciales; ningún precio de venta o costo unitario se fijará como definitivo sin la confirmación explícita del propietario.  
> - **Cero Invención de Medidas:** No se inventarán medidas en centímetros ni tablas de tallaje falsas. La integración de tablas de medidas queda formalmente en espera hasta que el proveedor textil entregue las especificaciones físicas reales.  
> - **Variantes Dinámicas:** El panel administrativo permitirá agregar, deshabilitar o editar tallas, colores y medidas en el futuro sin alterar las órdenes pasadas.

---

## 3. Modelo de Productos: Textiles vs. No Textiles

El catálogo se segmenta en dos líneas con tratamientos desacoplados:

1. **Línea Textil:** Silueta textil (`CLASSIC_TEE`, `OVERSIZE_TEE`, `CLASSIC_HOODIE`, `OVERSIZE_HOODIE`), tallas textiles y color de prenda.
2. **Línea No Textil:** Stickers vinílicos (packs o individuales) y posters/art prints (formatos A3, A2) con dimensiones y acabados de material (mate, brillante).

---

## 4. Rastreo Criptográfico Seguro (Token en POST HTTPS)

- **Cero Tokens en URLs:** El token nunca se expone en cadenas de consulta (query params), evitando fugas en logs de acceso, historial y encabezados Referer.
- **Transmisión por POST:** El cliente consulta el pedido mediante un formulario que envía un POST HTTPS con `{ orderNumber, token }`.
- **Token Criptográfico:** Token aleatorio de 192 bits (24 bytes) representado por **48 caracteres hexadecimales**.
- **Almacenamiento por Hash:** La base de datos almacena únicamente el hash **SHA-256 (64 caracteres hex)**. El token en texto plano nunca se guarda en el servidor.
- **Respuestas Uniformes:** Errores idénticos en tiempo constante para órdenes inexistentes o tokens erróneos, previniendo ataques de enumeración.

---

## 5. Protección de Datos Personales (LOPDP Ecuador) y Envíos

De acuerdo con la Ley Orgánica de Protección de Datos Personales (LOPDP) de Ecuador y las regulaciones del SRI:

### Cédula No Obligatoria para Todos los Pedidos:
- Conforme a la normativa tributaria ecuatoriana, las compras menores a **$50.00 USD** pueden emitirse a "Consumidor Final" sin exigir cédula ni RUC.
- La identificación se recopila únicamente cuando:
  1. El monto supera los $50.00 USD.
  2. El cliente solicita factura con datos para crédito fiscal.
  3. El courier (Servientrega / LaarCourier) exige obligatoriamente la cédula para la guía de remisión interprovincial.

### Segregación por Finalidad:
- **Datos Logísticos (Entrega):** Dirección exacta y teléfono celular se anonimizan a los 30 días posteriores a la entrega a satisfacción (`DELIVERED`).
- **Datos Tributarios (SRI):** Facturación y comprobantes mínimos se conservan cifrados durante los **7 años exigidos por el Código Tributario**.

---

## 6. Sistema Financiero Integral y Segregado

El sistema financiero audita y registra:
1. **Costos Directos por Prenda:** Prenda base textil, estampado o maquila, empaque y etiquetas, mano de obra de diseño / regalías del artista.
2. **Logística y Cadena de Suministro:** Flete de proveedor textil a taller y conciliación independiente de fletes (cobrado vs. facturado por Servientrega/LaarCourier).
3. **Gastos Operativos:** Publicidad digital (Meta Ads, TikTok), herramientas digitales y gastos generales del estudio.
4. **Mermas, Defectuosos y Cancelaciones:** Registro en `damaged_stock_logs` para auditar pérdidas reales sin alterar costos de prendas sanas.
5. **Inmutabilidad Absoluta:** Snapshots históricos inmutables en cada orden.

---

## 7. Producción Dinámica y Registro de Excepciones

- Plazo inicial de 7 días hábiles configurable globalmente o por pedido.
- Entidad `production_exceptions` para registrar contingencias de taller con actualización inmediata en el portal de rastreo.

---

## 8. Infraestructura, Respaldo 3-2-1 con Cifrado de Sobres y Costos Reales

### 8.1. Comparativa de Opciones de Despliegue
- **Cloudflare Workers (vinext / OpenNext):**
  - Cloudflare recomienda **vinext** para proyectos nuevos (en beta), manteniendo OpenNext como alternativa consolidada.
  - Plan gratuito: hasta 100,000 peticiones/día, 128 MB RAM y 10 ms CPU.
  - Subida directa a Supabase Storage (*Presigned URLs*) para no saturar memoria del Worker.
- **Contenedor Node.js en VPS Linux (Hetzner / DigitalOcean por $4-$6/mes):**
  - Alternativa de respaldo inmediata sin restricciones serverless y con soporte nativo para `sharp`.

### 8.2. Sistema Independiente de Respaldos con Cifrado de Sobres
- **Eliminación total de Git para respaldos.**
- **Cifrado de Sobres (Envelope Encryption):** DEK efímera de 256 bits generada por respaldo, cifrada con KEK maestra en cold storage offline.
- **Doble destino offsite cifrado (AES-256):** Cloudflare R2 como destino principal y AWS S3 / Backblaze B2 como segundo destino independiente.
- **RPO:** 24 horas. **RTO Medido:** Se evalúa y documenta formalmente en la prueba empírica TEST-03.

### 8.3. Estimación de Costos Reales
| Etapa del Negocio | Infraestructura | Costo Mensual Real |
| :--- | :--- | :--- |
| **Fase 0 - Pruebas y Validación** | Supabase Free + Cloudflare Workers Free | **$0.00 USD** |
| **Lanzamiento Inicial** | Cloudflare Free + Supabase Free + Dominio propio | **~$1.00 - $3.00 USD / mes** |
| **Operación Activa** | Cloudflare Workers ($5) + Supabase Pro ($25) para cero pausas | **~$30.00 USD / mes** |
| **Alternativa VPS** | Servidor Linux Hetzner / DigitalOcean | **~$4.00 - $6.00 USD / mes** |
