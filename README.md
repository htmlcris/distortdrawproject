# DISTORTDRAW STUDIO

> **Plataforma Integral de E-Commerce, Producción Bajo Demanda y Gestión para DISTORTDRAW**  
> *Streetwear Ecuatoriano de Autor con Ilustraciones Originales.*

---

## 1. Visión y Modelo Operativo

**DISTORTDRAW** es una marca independiente de ropa urbana de autor (*streetwear*) en Ecuador, fundamentada en las ilustraciones y estética original de su creador.

La plataforma web integra en un ecosistema unificado:
1. **Tienda Online (Storefront):** Compra fluida sin cuenta obligatoria (*Guest Checkout*), guía de tallas dinámica y diseño responsive de alto impacto (Negro `#0A0A0A`, Blanco `#FFFFFF`, Rojo `#E50914`).
2. **Panel Administrativo (Backoffice):** Gestión protegida por roles para administración de catálogo, pedidos y finanzas.
3. **Gestión de Pedidos (OMS):** Flujo de estados con cotejo manual de comprobantes bancarios.
4. **Control de Producción:** Taller bajo demanda con estimación inicial de 7 días hábiles de confección, reprogramación por excepciones y seguimiento de lotes.
5. **Gestión Financiera Segregada:** Contabilidad estricta que distingue ingresos de prendas, costos directos, costos de taller, fletes cobrados vs. reales y gastos operativos.
6. **Automatizaciones & Rastreo Seguro:** Consulta por POST HTTPS con token criptográfico (hash SHA-256), sin tokens en URLs y enlaces directos con WhatsApp preformateados.

---

## 2. Stack Tecnológico Unificado

| Área | Tecnología | Propósito |
| :--- | :--- | :--- |
| **Framework Fullstack** | **Next.js 15 (App Router)** | Renderizado híbrido (SSR para catálogo, Client Components en checkout), tipado estricto con TypeScript. |
| **Estilos** | **Tailwind CSS** | Sistema de diseño utilitario en paleta blanco/negro/rojo con cero tiempo de ejecución CSS. |
| **Base de Datos** | **Supabase PostgreSQL 16+** | Base de datos relacional con **Row Level Security (RLS)** obligatorio en todas las tablas. |
| **Acceso a Datos** | **Supabase Client (`@supabase/ssr`) + SQL Migrations** | **Sin Prisma.** Consultas tipo-seguras en el edge, compatibilidad nativa con RLS y migraciones SQL versionadas. |
| **Autenticación** | **Supabase Auth** | Autenticación basada en sesiones y cookies seguras para el panel administrativo. |
| **Almacenamiento** | **Supabase Storage** | Buckets divididos: `web-artworks` (público) y `payment-vouchers` (privado con RLS). Subida directa mediante *Presigned URLs*. |
| **Validaciones** | **Zod** | Validación isomórfica e inquebrantable de datos en servidor y cliente (Zero-Trust). |
| **Control de Versiones** | **GitHub** | Control de versiones, ramas y despliegue continuo (cero datos personales en Git). |
| **Alojamiento Evaluado** | **Cloudflare Workers (vinext / OpenNext)** | Cumplimiento comercial estricto. Alternativa de contingencia inmediata: Contenedor Node.js en VPS Linux (Hetzner / DigitalOcean). |

---

## 3. Estado de los Recursos Gráficos de Marca

> **ACTIVOS INCORPORADOS:**  
> Los archivos oficiales de marca han sido extraídos de la carpeta de trabajo del propietario e incorporados en `public/brand/`:
> - `public/brand/logo-distortdraw.png` (Logotipo e imagotipo oficial).
> - `public/brand/fondo-distortdraw.png` (Fondo oficial de la marca).
> - `public/brand/tallas.txt` (Catálogo inicial textil y directrices de medidas confirmadas).
>  
> Queda preservada la autenticidad e inmutabilidad de los artes y dibujos del ilustrador.

---

## 4. Índice de Documentación Técnica

- [`TECHNICAL_DECISIONS.md`](file:///C:/Users/Usuario/.gemini/antigravity/scratch/distortdraw-studio/TECHNICAL_DECISIONS.md) — Registro de decisiones arquitectónicas (ADR-001 al ADR-010).
- [`PROJECT_PLAN.md`](file:///C:/Users/Usuario/.gemini/antigravity/scratch/distortdraw-studio/PROJECT_PLAN.md) — Plan integral del proyecto, modelo comercial y políticas de gobernanza LOPDP.
- [`ARCHITECTURE.md`](file:///C:/Users/Usuario/.gemini/antigravity/scratch/distortdraw-studio/ARCHITECTURE.md) — Arquitectura de software, diagramas de secuencia, cifrado de sobres y políticas RLS.
- [`DATABASE_SCHEMA.md`](file:///C:/Users/Usuario/.gemini/antigravity/scratch/distortdraw-studio/DATABASE_SCHEMA.md) — DDL PostgreSQL con RLS y cédula condicional.
- [`DEVELOPMENT_ROADMAP.md`](file:///C:/Users/Usuario/.gemini/antigravity/scratch/distortdraw-studio/DEVELOPMENT_ROADMAP.md) — Cronograma e informe de resultados de las pruebas TEST-01 a TEST-07.
- [`AGENTS.md`](file:///C:/Users/Usuario/.gemini/antigravity/scratch/distortdraw-studio/AGENTS.md) — Protocolos técnicos y roles del equipo.

---

## 5. Estado Actual del Proyecto

> **FASE 1: PREPARACIÓN Y PRUEBAS TÉCNICAS AISLADAS (COMPLETADA CON ÉXITO)**  
> *Batería de pruebas de infraestructura (TEST-01 a TEST-07) ejecutada y certificada empíricamente (100% de aprobación). En espera de la autorización formal del propietario para dar inicio a la Fase 2 (Catálogo Dinámico y Panel Administrativo).*
