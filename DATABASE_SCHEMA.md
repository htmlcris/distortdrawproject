# MODELO DE DATOS Y ESQUEMA RELACIONAL (POSTGRESQL + SUPABASE) — DISTORTDRAW STUDIO

> **Versión:** 5.0.0 (Fase 1 — Preparación, Cifrado de Sobres y Validación Empírica)  
> **Motor:** PostgreSQL 16+ en Supabase con Row Level Security (RLS) al 100%  
> **Privacidad LOPDP:** Cédula condicional (no obligatoria), token por hash SHA-256 y anonimización logística

---

## 1. Diagrama Entidad-Relación Completo (ERD)

```mermaid
erDiagram
    PROFILES ||--o{ PAYMENT_TRANSACTIONS : verifies
    PROFILES ||--o{ AUDIT_LOGS : generates
    PROFILES ||--o{ EXPENSES : registers
    PROFILES ||--o{ PRODUCTION_EXCEPTIONS : records
    
    CATEGORIES ||--o{ PRODUCTS : categorizes
    ARTWORKS ||--o{ PRODUCTS : illustrates
    PRODUCTS ||--o{ PRODUCT_VARIANTS : has
    PRODUCTS ||--o{ PRODUCT_IMAGES : displays
    
    SHIPPING_ZONES ||--o{ ORDERS : applies_to
    
    ORDERS ||--|{ ORDER_ITEMS : contains
    PRODUCT_VARIANTS ||--o{ ORDER_ITEMS : snapshot_at_purchase
    
    ORDERS ||--o{ PAYMENT_TRANSACTIONS : receives
    ORDERS ||--o| ORDER_FINANCIAL_SNAPSHOTS : calculates
    ORDERS ||--o{ PRODUCTION_EXCEPTIONS : suffers
    ORDERS ||--o{ NOTIFICATIONS : triggers
    
    ORDER_ITEMS ||--o| PRODUCTION_ITEMS : schedules
    PRODUCTION_BATCHES ||--o{ PRODUCTION_ITEMS : groups
    PRODUCTION_BATCHES ||--o{ DAMAGED_STOCK_LOGS : records_defects

    PRODUCTS {
        uuid id PK
        uuid category_id FK
        uuid artwork_id FK
        enum product_type "TEXTILE | NON_TEXTILE"
        string name
        string slug UK
        text description
        int default_production_days "Valor base configurable (ej. 7)"
        boolean is_active
    }

    PRODUCT_VARIANTS {
        uuid id PK
        uuid product_id FK
        string garment_silhouette "CLASSIC_TEE | OVERSIZE_TEE | HOODIE | OVERSIZE_HOODIE | NULL"
        string size_or_dimension "XS, S, M, L, XL, XXL, PACK_5, A3, etc. (Dinámico)"
        string color
        string sku UK
        decimal current_price "Precio de catálogo editable"
        decimal current_cost_garment "Costo textil actual"
        decimal current_cost_print "Costo estampado actual"
        jsonb custom_attributes "Medidas reales del taller cuando sean confirmadas"
        boolean is_available
    }

    ORDERS {
        uuid id PK
        string order_number UK "Formato: DD-YYYY-NNNN"
        string tracking_token_hash UK "Hash SHA-256 (64 hex chars) del token de 192 bits"
        string customer_name
        string customer_email
        string customer_phone "WhatsApp (anonimizable tras entrega)"
        string customer_id_card "Cédula o RUC (NULLABLE: solo si >$50, factura con datos o courier obligatorio)"
        text shipping_address "Dirección de entrega (anonimizable tras entrega)"
        text shipping_reference
        uuid shipping_zone_id FK
        decimal subtotal_items "Prendas/artículos sin flete"
        decimal shipping_fee_charged "Flete cobrado al cliente"
        decimal discount_amount
        decimal total_amount "Total liquidado a transferir"
        enum status "PENDING_PAYMENT | PAYMENT_VERIFIED | IN_PRODUCTION | QUALITY_CHECK | PACKAGED | SHIPPED | DELIVERED | CANCELLED | RETURNED"
        string courier_name
        string tracking_number
        date estimated_delivery_date "Fecha estimada dinámica de entrega"
        boolean is_anonymized "Indica si los datos logísticos fueron anonimizados por LOPDP"
        datetime created_at
    }

    ORDER_ITEMS {
        uuid id PK
        uuid order_id FK
        uuid product_variant_id FK
        int quantity
        decimal unit_price_snapshot "Precio inmutable cobrado"
        decimal cost_garment_snapshot "Costo textil inmutable al momento de la venta"
        decimal cost_print_snapshot "Costo estampado inmutable al momento de la venta"
        decimal cost_packaging_snapshot "Costo de empaque y etiquetas asignado"
        decimal cost_design_royalty_snapshot "Mano de obra de diseño asignada"
        string product_type_snapshot
        string silhouette_snapshot
        string size_or_dimension_snapshot
        string artwork_title_snapshot
        decimal total_item_price
    }

    PAYMENT_TRANSACTIONS {
        uuid id PK
        uuid order_id FK
        string bank_destination "Banco Pichincha | Banco Guayaquil"
        string transaction_reference
        string voucher_file_path "Ruta en bucket privado payment-vouchers"
        decimal amount_declared
        enum status "SUBMITTED | VERIFIED | REJECTED"
        text rejection_reason
        uuid verified_by FK
        datetime verified_at
    }

    PRODUCTION_EXCEPTIONS {
        uuid id PK
        uuid order_id FK
        text reason "Falta de insumo, mantenimiento taller, feriado imprevisto"
        int days_added "Días hábiles añadidos a la estimación"
        boolean notified_to_customer
        uuid recorded_by FK
        datetime created_at
    }

    EXPENSES {
        uuid id PK
        enum category "SUPPLIER_TRANSPORT | PACKAGING_LABELS | ADVERTISING | TOOLS_SOFTWARE | DESIGN_LABOR | WORKSHOP_MAINTENANCE | GENERAL_OVERHEAD | OTHER"
        decimal amount
        text description
        date expense_date
        string receipt_url
        uuid related_batch_id FK
        uuid created_by FK
    }

    DAMAGED_STOCK_LOGS {
        uuid id PK
        uuid product_variant_id FK
        uuid batch_id FK
        int quantity_damaged
        decimal unit_cost_lost "Costo asumido como merma"
        enum defect_type "PRINT_ERROR | FABRIC_DEFECT | STAIN | CUT_ERROR | OTHER"
        text notes
        datetime logged_at
    }

    ORDER_FINANCIAL_SNAPSHOTS {
        uuid id PK
        uuid order_id FK
        decimal gross_items_income "Subtotal productos"
        decimal shipping_fee_collected "Flete cobrado"
        decimal direct_garment_cost "Suma textil"
        decimal direct_print_cost "Suma estampado"
        decimal packaging_labels_cost "Cajas, seda, marquillas, stickers"
        decimal supplier_freight_allocated "Transporte de proveedor a taller prorrateado"
        decimal design_labor_cost "Mano de obra de diseño"
        decimal shipping_actual_cost "Facturado por Servientrega/LaarCourier"
        decimal net_profit "Ganancia neta real de la orden"
        datetime finalized_at
    }
```

---

## 2. Script de Migración SQL Completo (`supabase/migrations/20261116000001_initial_schema.sql`)

```sql
-- =====================================================================
-- MIGRACIÓN MAESTRA DE BASE DE DATOS — DISTORTDRAW STUDIO
-- Versión: 5.0 (PostgreSQL 16+ en Supabase)
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ---------------------------------------------------------------------
-- 1. TIPOS ENUMERADOS
-- ---------------------------------------------------------------------
CREATE TYPE user_role AS ENUM ('ADMIN', 'STAFF');

CREATE TYPE product_type AS ENUM ('TEXTILE', 'NON_TEXTILE');

CREATE TYPE order_status AS ENUM (
    'PENDING_PAYMENT',
    'PAYMENT_VERIFIED',
    'IN_PRODUCTION',
    'QUALITY_CHECK',
    'PACKAGED',
    'SHIPPED',
    'DELIVERED',
    'CANCELLED',
    'RETURNED'
);

CREATE TYPE payment_status AS ENUM (
    'SUBMITTED',
    'VERIFIED',
    'REJECTED'
);

CREATE TYPE production_status AS ENUM (
    'QUEUED',
    'IN_PROGRESS',
    'QUALITY_CHECK',
    'COMPLETED'
);

CREATE TYPE expense_category AS ENUM (
    'SUPPLIER_TRANSPORT',
    'PACKAGING_LABELS',
    'ADVERTISING',
    'TOOLS_SOFTWARE',
    'DESIGN_LABOR',
    'WORKSHOP_MAINTENANCE',
    'GENERAL_OVERHEAD',
    'OTHER'
);

CREATE TYPE defect_type AS ENUM (
    'PRINT_ERROR',
    'FABRIC_DEFECT',
    'STAIN',
    'CUT_ERROR',
    'OTHER'
);

CREATE TYPE notification_channel AS ENUM ('WHATSAPP', 'EMAIL');
CREATE TYPE notification_status AS ENUM ('PENDING', 'SENT', 'FAILED');

-- ---------------------------------------------------------------------
-- 2. TABLA DE PERFILES ADMINISTRATIVOS (EXTIENDE auth.users)
-- ---------------------------------------------------------------------
CREATE TABLE public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL,
    role user_role NOT NULL DEFAULT 'STAFF',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------
-- 3. CATÁLOGO DESACOPLADO: OBRAS, PRODUCTOS Y VARIANTES DINÁMICAS
-- ---------------------------------------------------------------------
CREATE TABLE public.categories (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    description TEXT,
    display_order INT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.artworks (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    code TEXT NOT NULL UNIQUE, -- Ej: "DD-ART-001"
    title TEXT NOT NULL,
    description TEXT,
    technique TEXT DEFAULT 'Tinta y digitalización original',
    created_date DATE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.products (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    category_id UUID NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
    artwork_id UUID NOT NULL REFERENCES public.artworks(id) ON DELETE RESTRICT,
    product_type product_type NOT NULL DEFAULT 'TEXTILE',
    name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL,
    default_production_days INT NOT NULL DEFAULT 7,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.product_variants (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    garment_silhouette TEXT, -- Ej: 'CLASSIC_TEE', 'OVERSIZE_TEE', 'CLASSIC_HOODIE', 'OVERSIZE_HOODIE', o NULL para no textiles
    size_or_dimension TEXT NOT NULL, -- Ej: 'XS', 'S', 'M', 'L', 'XL', 'PACK_5', 'A3' (Dinámico, sin enums rígidos)
    color TEXT NOT NULL DEFAULT 'BLACK',
    sku TEXT NOT NULL UNIQUE,
    current_price NUMERIC(10, 2) NOT NULL CHECK (current_price >= 0),
    current_cost_garment NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (current_cost_garment >= 0),
    current_cost_print NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (current_cost_print >= 0),
    custom_attributes JSONB DEFAULT '{}'::jsonb, -- Almacena medidas reales del taller cuando sean confirmadas
    is_available BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_product_variant UNIQUE (product_id, garment_silhouette, size_or_dimension, color)
);

CREATE TABLE public.product_images (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    image_url TEXT NOT NULL,
    alt_text TEXT NOT NULL,
    is_primary BOOLEAN NOT NULL DEFAULT FALSE,
    sort_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------
-- 4. ZONAS LOGÍSTICAS DE ENVÍO
-- ---------------------------------------------------------------------
CREATE TABLE public.shipping_zones (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    province TEXT NOT NULL,
    city TEXT NOT NULL,
    rate NUMERIC(10, 2) NOT NULL CHECK (rate >= 0),
    transit_days_estimate INT NOT NULL DEFAULT 2,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------
-- 5. PEDIDOS CON PRIVACIDAD LOPDP Y TOKEN POR HASH SHA-256
-- ---------------------------------------------------------------------
CREATE TABLE public.orders (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    order_number TEXT NOT NULL UNIQUE, -- Formato: DD-YYYY-NNNN
    tracking_token_hash VARCHAR(64) NOT NULL UNIQUE, -- Hash SHA-256 (64 hex chars). Token plano NUNCA se almacena
    
    customer_name TEXT NOT NULL,
    customer_email TEXT NOT NULL,
    customer_phone TEXT NOT NULL, -- WhatsApp para notificaciones de entrega
    customer_id_card TEXT, -- Cédula/RUC (NULLABLE: solo si >$50, factura con datos o courier obligatorio)
    
    shipping_address TEXT NOT NULL,
    shipping_reference TEXT,
    shipping_zone_id UUID NOT NULL REFERENCES public.shipping_zones(id) ON DELETE RESTRICT,
    
    subtotal_items NUMERIC(10, 2) NOT NULL CHECK (subtotal_items >= 0),
    shipping_fee_charged NUMERIC(10, 2) NOT NULL CHECK (shipping_fee_charged >= 0),
    discount_amount NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
    total_amount NUMERIC(10, 2) NOT NULL CHECK (total_amount >= 0),
    
    status order_status NOT NULL DEFAULT 'PENDING_PAYMENT',
    estimated_delivery_date DATE,
    
    courier_name TEXT,
    tracking_number TEXT,
    is_anonymized BOOLEAN NOT NULL DEFAULT FALSE, -- Flag para gestión LOPDP post-entrega
    
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Ítems del pedido con snapshots históricos inmutables
CREATE TABLE public.order_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
    product_variant_id UUID NOT NULL REFERENCES public.product_variants(id) ON DELETE RESTRICT,
    quantity INT NOT NULL CHECK (quantity > 0),
    
    unit_price_snapshot NUMERIC(10, 2) NOT NULL CHECK (unit_price_snapshot >= 0),
    cost_garment_snapshot NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (cost_garment_snapshot >= 0),
    cost_print_snapshot NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (cost_print_snapshot >= 0),
    cost_packaging_snapshot NUMERIC(10, 2) NOT NULL DEFAULT 1.50 CHECK (cost_packaging_snapshot >= 0),
    cost_design_royalty_snapshot NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (cost_design_royalty_snapshot >= 0),
    
    product_type_snapshot TEXT NOT NULL,
    silhouette_snapshot TEXT,
    size_or_dimension_snapshot TEXT NOT NULL,
    artwork_title_snapshot TEXT NOT NULL,
    total_item_price NUMERIC(10, 2) NOT NULL CHECK (total_item_price >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------
-- 6. TRANSACCIONES BANCARIAS Y COMPROBANTES PRIVADOS
-- ---------------------------------------------------------------------
CREATE TABLE public.payment_transactions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
    bank_destination TEXT NOT NULL,
    transaction_reference TEXT,
    voucher_file_path TEXT NOT NULL, -- Ruta privada en bucket 'payment-vouchers'
    amount_declared NUMERIC(10, 2) NOT NULL CHECK (amount_declared >= 0),
    
    status payment_status NOT NULL DEFAULT 'SUBMITTED',
    rejection_reason TEXT,
    
    verified_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    verified_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------
-- 7. TALLER, LOTES Y EXCEPCIONES DINÁMICAS DE PRODUCCIÓN
-- ---------------------------------------------------------------------
CREATE TABLE public.production_batches (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    batch_number TEXT NOT NULL UNIQUE,
    artwork_code TEXT NOT NULL,
    silhouette_type TEXT,
    status production_status NOT NULL DEFAULT 'QUEUED',
    estimated_completion_date DATE NOT NULL,
    actual_completion_date TIMESTAMPTZ,
    workshop_notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.production_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    order_item_id UUID NOT NULL UNIQUE REFERENCES public.order_items(id) ON DELETE CASCADE,
    batch_id UUID REFERENCES public.production_batches(id) ON DELETE SET NULL,
    status production_status NOT NULL DEFAULT 'QUEUED',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.production_exceptions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
    reason TEXT NOT NULL,
    days_added INT NOT NULL DEFAULT 0,
    notified_to_customer BOOLEAN NOT NULL DEFAULT FALSE,
    recorded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.damaged_stock_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    product_variant_id UUID NOT NULL REFERENCES public.product_variants(id) ON DELETE RESTRICT,
    batch_id UUID REFERENCES public.production_batches(id) ON DELETE SET NULL,
    quantity_damaged INT NOT NULL CHECK (quantity_damaged > 0),
    unit_cost_lost NUMERIC(10, 2) NOT NULL CHECK (unit_cost_lost >= 0),
    defect_type defect_type NOT NULL,
    notes TEXT,
    logged_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------
-- 8. GASTOS Y CONTABILIDAD FINANCIERA SEGREGADA
-- ---------------------------------------------------------------------
CREATE TABLE public.expenses (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    category expense_category NOT NULL,
    amount NUMERIC(10, 2) NOT NULL CHECK (amount > 0),
    description TEXT NOT NULL,
    expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
    receipt_url TEXT,
    related_batch_id UUID REFERENCES public.production_batches(id) ON DELETE SET NULL,
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.order_financial_snapshots (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    order_id UUID NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE CASCADE,
    
    gross_items_income NUMERIC(10, 2) NOT NULL,
    shipping_fee_collected NUMERIC(10, 2) NOT NULL,
    
    direct_garment_cost NUMERIC(10, 2) NOT NULL,
    direct_print_cost NUMERIC(10, 2) NOT NULL,
    packaging_labels_cost NUMERIC(10, 2) NOT NULL DEFAULT 1.50,
    supplier_freight_allocated NUMERIC(10, 2) NOT NULL DEFAULT 0,
    design_labor_cost NUMERIC(10, 2) NOT NULL DEFAULT 0,
    shipping_actual_cost NUMERIC(10, 2) NOT NULL DEFAULT 0,
    
    net_profit NUMERIC(10, 2) NOT NULL,
    finalized_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------
-- 9. AUDITORÍA Y NOTIFICACIONES
-- ---------------------------------------------------------------------
CREATE TABLE public.audit_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    admin_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    table_affected TEXT NOT NULL,
    record_id TEXT NOT NULL,
    previous_state JSONB,
    new_state JSONB,
    ip_address TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.notifications (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
    channel notification_channel NOT NULL,
    recipient TEXT NOT NULL,
    template_name TEXT NOT NULL,
    payload JSONB NOT NULL,
    status notification_status NOT NULL DEFAULT 'PENDING',
    sent_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------
-- 10. ÍNDICES DE RENDIMIENTO Y BÚSQUEDA
-- ---------------------------------------------------------------------
CREATE INDEX idx_products_slug ON public.products(slug);
CREATE INDEX idx_product_variants_sku ON public.product_variants(sku);
CREATE INDEX idx_orders_order_number ON public.orders(order_number);
CREATE INDEX idx_orders_tracking_hash ON public.orders(tracking_token_hash);
CREATE INDEX idx_orders_status ON public.orders(status);
CREATE INDEX idx_payment_order_id ON public.payment_transactions(order_id);
CREATE INDEX idx_production_batch_status ON public.production_batches(status);
CREATE INDEX idx_audit_logs_action ON public.audit_logs(action);

-- ---------------------------------------------------------------------
-- 11. POLÍTICAS DE ROW LEVEL SECURITY (RLS)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid() AND role = 'ADMIN' AND is_active = TRUE
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.artworks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipping_zones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.production_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.production_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.production_exceptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.damaged_stock_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_financial_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- Lectura pública para la tienda
CREATE POLICY "Public read active categories" ON public.categories FOR SELECT USING (is_active = TRUE);
CREATE POLICY "Public read active artworks" ON public.artworks FOR SELECT USING (is_active = TRUE);
CREATE POLICY "Public read active products" ON public.products FOR SELECT USING (is_active = TRUE);
CREATE POLICY "Public read active variants" ON public.product_variants FOR SELECT USING (is_available = TRUE);
CREATE POLICY "Public read product images" ON public.product_images FOR SELECT USING (TRUE);
CREATE POLICY "Public read shipping zones" ON public.shipping_zones FOR SELECT USING (is_active = TRUE);

-- Creación de pedidos por invitados
CREATE POLICY "Allow guest order insertion" ON public.orders FOR INSERT WITH CHECK (
    status = 'PENDING_PAYMENT'
);
CREATE POLICY "Allow guest order items insertion" ON public.order_items FOR INSERT WITH CHECK (TRUE);
CREATE POLICY "Allow guest voucher submission" ON public.payment_transactions FOR INSERT WITH CHECK (
    status = 'SUBMITTED'
);

-- Acceso total a administradores
CREATE POLICY "Admin full access profiles" ON public.profiles FOR ALL USING (public.is_admin());
CREATE POLICY "Admin full access categories" ON public.categories FOR ALL USING (public.is_admin());
CREATE POLICY "Admin full access artworks" ON public.artworks FOR ALL USING (public.is_admin());
CREATE POLICY "Admin full access products" ON public.products FOR ALL USING (public.is_admin());
CREATE POLICY "Admin full access variants" ON public.product_variants FOR ALL USING (public.is_admin());
CREATE POLICY "Admin full access images" ON public.product_images FOR ALL USING (public.is_admin());
CREATE POLICY "Admin full access shipping" ON public.shipping_zones FOR ALL USING (public.is_admin());
CREATE POLICY "Admin full access orders" ON public.orders FOR ALL USING (public.is_admin());
CREATE POLICY "Admin full access order items" ON public.order_items FOR ALL USING (public.is_admin());
CREATE POLICY "Admin full access payments" ON public.payment_transactions FOR ALL USING (public.is_admin());
CREATE POLICY "Admin full access batches" ON public.production_batches FOR ALL USING (public.is_admin());
CREATE POLICY "Admin full access prod items" ON public.production_items FOR ALL USING (public.is_admin());
CREATE POLICY "Admin full access exceptions" ON public.production_exceptions FOR ALL USING (public.is_admin());
CREATE POLICY "Admin full access damaged logs" ON public.damaged_stock_logs FOR ALL USING (public.is_admin());
CREATE POLICY "Admin full access expenses" ON public.expenses FOR ALL USING (public.is_admin());
CREATE POLICY "Admin full access financials" ON public.order_financial_snapshots FOR ALL USING (public.is_admin());
CREATE POLICY "Admin full access audit" ON public.audit_logs FOR ALL USING (public.is_admin());
CREATE POLICY "Admin full access notifications" ON public.notifications FOR ALL USING (public.is_admin());
```
