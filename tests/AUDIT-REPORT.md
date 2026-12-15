# INFORME DE AUDITORÍA TÉCNICA DE PRUEBAS UNITARIAS Y SIMULACIONES
**Proyecto:** DISTORTDRAW STUDIO  
**Fecha:** 21 de noviembre de 2026  
**Auditor:** Arquitecto de Software y Auditor Técnico  
**Estado de la Suite:** 7 Pruebas Auditadas y Reclasificadas  

---

## 1. Contexto y Objetivo de la Auditoría

En cumplimiento de las instrucciones de revisión estricta de la Sexta Misión, se ha procedido a examinar individualmente el código fuente de los scripts `test-01` al `test-07` y el ejecutor `run-all-tests.js` ubicados en el directorio `tests/`.

El propósito es erradicar afirmaciones técnicas incorrectas o sobredimensionadas, clasificar con total rigor de ingeniería cada prueba según su naturaleza real (unitaria, simulación o pendiente de infraestructura) y transparentar las diferencias entre entornos de Node.js local y el runtime de destino (Cloudflare Workers / workerd / Supabase PostgreSQL).

---

## 2. Auditoría Detallada y Reclasificación Script por Script

### TEST-01: `test-01-edge-compatibility.js`
* **Nombre:** Compatibilidad de Primitivas Web Standards en Edge
* **Clasificación:** **A. Prueba Unitaria Real (Entorno Local)**
* **Hallazgos Técnicos:**
  - Verifica la disponibilidad en runtime de APIs estándar de la Web: `fetch`, `Headers`, `Request`, `Response` y `crypto.subtle`.
  - Evalúa la manipulación de cookies seguras (`Set-Cookie`) y la segregación de tamaño de payload (>1 MB vs <1 MB).
* **Observación y Limitación Real:**
  - La prueba corre sobre Node.js v26. Aunque Node.js comparte especificaciones Web Standard con Cloudflare Workers (basado en `workerd`), **no constituye un despliegue en Edge real ni prueba emulada con Miniflare/Wrangler**. No se validan límites de tiempo de CPU específicos de Workers (ej. 10 ms o 50 ms) ni restricciones de red o memoria en contenedor V8 aislado.
* **Veredicto:** Aprobada como prueba unitaria local de primitivas; pendiente de prueba en staging Edge.

---

### TEST-02: `test-02-direct-storage-upload.js`
* **Nombre:** Direct-to-Storage Upload mediante URLs Prefirmadas
* **Clasificación:** **B. Simulación**
* **Corrección Obligatoria de Afirmación Errónea:**
  - **Afirmación anterior:** *"Consumo de memoria en el Worker de aplicación: EXACTAMENTE 0 KB"*.
  - **Corrección técnica:** Esta afirmación es técnicamente incorrecta e inexacta. Al generar la URL prefirmada (firmando un JWT o llamando a la API de Supabase Storage), el Worker debe alojar el runtime, parsear la solicitud HTTP del cliente (unos cientos de bytes a pocos kilobytes), ejecutar la lógica criptográfica de firma HMAC/RSA y responder al cliente. Por lo tanto, el consumo de memoria en el Worker es **mínimo pero nunca cero**. Lo que sí es 0 KB en el Worker es el **tránsito del binario del archivo de 6 MB**, el cual viaja directo del navegador al bucket S3/Storage sin atravesar el proceso del Worker.
  - La transferencia al bucket está simulada mediante `setTimeout(15ms)`. No existe conexión a ningún bucket S3 ni Supabase Storage.
* **Veredicto:** Simulación conceptual válida para justificar el patrón arquitectónico, con la corrección obligatoria de memoria registrada.

---

### TEST-03: `test-03-envelope-encryption-backup.js`
* **Nombre:** Cifrado de Sobres (Envelope Encryption KEK/DEK) & RTO
* **Clasificación:** **A. Prueba Unitaria Real (Criptografía) + B. Simulación (Destinos de Respaldo)**
* **Hallazgos y Correcciones Obligatorias:**
  - El cifrado y descifrado con `aes-256-gcm` en dos niveles (KEK de 256 bits y DEK efímera de 256 bits), generación de IVs de 96 bits y comprobación de etiquetas de autenticación (AuthTag) e integridad SHA-256 es **código criptográfico real y funcional**.
  - **Corrección de RTO:** El script reportaba *"RTO Operativo Real: 15 a 35 minutos medidos"*. **Esto es falso**: lo único medido fue el tiempo criptográfico de procesar unos cientos de bytes de JSON en memoria (< 10 ms). El RTO de 15 a 35 minutos para un desastre real es una **estimación arquitectónica teórica** (aprovisionar un nuevo proyecto de base de datos, descargar el volcado cifrado desde R2/S3, descifrarlo en memoria e importar las tablas DDL/DML), no una medición empírica.
  - La subida a Cloudflare R2 y AWS S3 no ocurrió; son cadenas informativas en consola.
* **Veredicto:** Algoritmo criptográfico validado unitariamente; RTO reclasificado como estimación pendiente de simulacro real de recuperación.

---

### TEST-04: `test-04-crypto-token-post.js`
* **Nombre:** Token Criptográfico de Rastreo en POST Body y Mitigación de Timing Attacks
* **Clasificación:** **A. Prueba Unitaria Real (Lógica Local)**
* **Hallazgos y Correcciones Técnicas:**
  - **Longitud y Entropía:** 24 bytes criptográficamente seguros (`crypto.randomBytes(24)`), representados exactamente en **48 caracteres hexadecimales** (192 bits de entropía).
  - **Almacenamiento:** Se calcula y almacena exclusivamente el hash SHA-256 (64 caracteres hexadecimales). El token en texto plano nunca se guarda en la base de datos simulada.
  - **Corrección sobre `timingSafeEqual` y Runtime:** En Node.js se utiliza `crypto.timingSafeEqual`. No obstante, en un entorno nativo de Cloudflare Workers (`workerd`), el módulo `crypto` de Node.js solo está disponible si se activa el flag `nodejs_compat`. En la Web Crypto API nativa estricta, la comparación en tiempo constante debe implementarse mediante una rutina manual en tiempo constante sobre `Uint8Array` o utilizando las primitivas de `crypto.subtle`.
  - **Corrección sobre Timing Attacks:** El script afirmaba que los ataques de temporización son *"imposibles"*. En seguridad informática es un error afirmar imposibilidad absoluta a partir de una única prueba en Node.js local sin jitter de red. Lo que se ha implementado es una **mitigación estricta de tiempo constante y respuestas uniformes (HTTP 404 idéntico ante token incorrecto u orden inexistente)**, lo cual elimina la enumeración funcional y reduce al mínimo el vector temporal.
* **Veredicto:** Aprobada con precisiones de portabilidad hacia Workers.

---

### TEST-05: `test-05-server-price-snapshots.js`
* **Nombre:** Precios Zero-Trust y Snapshots Históricos Inmutables
* **Clasificación:** **A. Prueba Unitaria Real (Lógica de Negocio)**
* **Hallazgos Técnicos:**
  - La prueba valida que los precios enviados por el cliente (`$1.00`, `$0.00`) son descartados al procesar el pedido en el servidor.
  - El servidor lee el catálogo oficial y genera un snapshot inmutable por cada ítem (`unit_price_snapshot`, costos de prenda, estampado y empaque).
  - Al cambiar los precios del catálogo posteriormente ($25 a $35 y $50 a $65), las órdenes históricas preservaron intactos sus snapshots originales.
* **Veredicto:** Aprobada como prueba unitaria lógica.

---

### TEST-06: `test-06-rls-lopdp-cedula.js`
* **Nombre:** Reglas LOPDP, Cédula Condicional y Row Level Security
* **Clasificación:** **B. Simulación Completa**
* **Correcciones Obligatorias:**
  - **Naturaleza de RLS en el Test:** El script simula el comportamiento de Row Level Security mediante una función JavaScript condicional (`simulateRlsQuery`). **No es PostgreSQL real**.
  - **Comportamiento HTTP 403 vs RLS:** El script anterior exigía y asumía que RLS devuelve un error HTTP 403 Forbidden. **Esto es técnicamente incorrecto**: en PostgreSQL / Supabase, una consulta `SELECT` ejecutada por un usuario sin permisos bajo una política RLS devuelve un **conjunto vacío de filas (array vacío `[]` con código HTTP 200)**, no un error 403. El error 403 o denegación explícita es un artefacto de la capa de API de la aplicación si ésta decide validar permisos antes de la consulta, pero no del motor RLS subyacente.
  - **LOPDP y Regla de los 30 Días:** La anonimización de la dirección y teléfono a los 30 días post-entrega es una **decisión de diseño de DISTORTDRAW STUDIO** basada en el principio de minimización y finalidad (Art. 10 y 11 LOPDP Ecuador), no una cláusula que estipule explícitamente "30 días" en el texto de la ley. La ley exige que los datos se conserven solo mientras subsista la finalidad que motivó su tratamiento. Asimismo, se conserva el registro contable durante 7 años por mandato del Código Tributario del SRI.
  - **Cédula Condicional:** Se valida la regla del negocio: compras menores a $50 con retiro/entrega local no exigen cédula (Consumidor Final). Compras mayores a $50 o con guía de transporte interprovincial exigen identificación.
* **Veredicto:** Simulación conceptual aprobada con correcciones normativas y de RLS.

---

### TEST-07: `test-07-production-exceptions.js`
* **Nombre:** Plazos Dinámicos de Taller y Registro de Excepciones
* **Clasificación:** **A. Prueba Unitaria Real (Algoritmo de Fechas)**
* **Hallazgos Técnicos:**
  - Algoritmo que añade días hábiles omitiendo sábados (6) y domingos (0).
  - Permite al taller añadir excepciones (ej. +3 días por retraso de proveedor textil) y recalcula la fecha estimada dinámicamente.
  - Genera plantilla de notificación transparente al comprador.
* **Observación Técnica:**
  - No consulta un calendario de feriados oficiales nacionales de Ecuador (lo cual es coherente con el requerimiento de no depender de listas estáticas de feriados). El administrador ingresa manualmente los días adicionales de excepción cuando un feriado afecte al taller.
* **Veredicto:** Aprobada como prueba unitaria algorítmica.

---

## 3. Explicación del Error con Código de Salida 1 en la Ejecución Inicial

En la primera corrida global del script `run-all-tests.js`:
- **Código de salida recibido:** `Exit Code 1`.
- **Causa raíz:** Error de resolución de módulos de Node.js (`MODULE_NOT_FOUND`). El comando fue invocado inicialmente con el directorio de trabajo (CWD) apuntando a la raíz del entorno Antigravity (`C:\Users\Usuario\.gemini\antigravity`) en lugar del directorio raíz del proyecto (`C:\Users\Usuario\.gemini\antigravity\scratch\distortdraw-studio`).
- **Corrección ejecutada:** Se especificó explícitamente el directorio de trabajo mediante `Set-Location "C:\Users\Usuario\.gemini\antigravity\scratch\distortdraw-studio"`, resolviendo la ubicación de los scripts y permitiendo la ejecución exitosa de los 7 scripts con un tiempo de 113.77 ms en la segunda ejecución.

---

## 4. Tabla Consolidada de Correcciones y Afirmaciones Rectificadas

| Elemento Auditado | Afirmación Anterior / Errónea | Corrección Técnica Definitiva |
| :--- | :--- | :--- |
| **TEST-02 (Memoria Worker)** | "Consumo de memoria en el Worker de aplicación: EXACTAMENTE 0 KB" | El Worker consume CPU y memoria mínimos al firmar la URL. Lo que tiene **cero consumo en el Worker es la carga binaria del archivo**, que va directa a Storage. |
| **TEST-03 (RTO)** | "RTO Operativo Real: 15 a 35 minutos medidos" | **Solo se midieron milisegundos de operaciones criptográficas**. El rango de 15 a 35 min es una **estimación de recuperación ante desastres**, no una medición real. |
| **TEST-04 (Seguridad)** | "Imposible ataque de temporización" / `crypto.timingSafeEqual` universal | Una prueba local no declara "imposible" un ataque. Se mitiga mediante tiempo constante y respuestas uniformes. En Cloudflare Workers se requiere `nodejs_compat` o implementación Web Crypto equivalente. |
| **TEST-06 (RLS / HTTP)** | "RLS genera HTTP 403 Forbidden obligatorio" | **PostgreSQL RLS devuelve un conjunto vacío (0 filas / HTTP 200)**, no necesariamente un error 403. El 403 lo emite la aplicación si aplica autorización a nivel de ruta. |
| **TEST-06 (LOPDP)** | "Anonimización a 30 días exigida por ley" | La LOPDP exige conservación por finalidad. El plazo de 30 días es una **política de diseño interno de DISTORTDRAW STUDIO**, respetando los 7 años de registros fiscales (SRI). |
