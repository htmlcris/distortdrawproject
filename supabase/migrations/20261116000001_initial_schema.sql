-- =====================================================================
-- MIGRACIÓN MAESTRA DE BASE DE DATOS — DISTORTDRAW STUDIO
-- Versión: 5.0 (PostgreSQL 16+ en Supabase)
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. TIPOS ENUMERADOS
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
CREATE TYPE payment_status AS ENUM ('SUBMITTED', 'VERIFIED', 'REJECTED');
CREATE TYPE production_status AS ENUM ('QUEUED', 'IN_PROGRESS', 'QUALITY_CHECK', 'COMPLETED');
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
CREATE TYPE defect_type AS ENUM ('PRINT_ERROR', 'FABRIC_DEFECT', 'STAIN', 'CUT_ERROR', 'OTHER');
CREATE TYPE notification_channel AS ENUM ('WHATSAPP', 'EMAIL');
CREATE TYPE notification_status AS ENUM ('PENDING', 'SENT', 'FAILED');

-- 2. TABLA DE PERFILES
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL,
    role user_role NOT NULL DEFAULT 'STAFF',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. CATÁLOGO DESACOPLADO
CREATE TABLE IF NOT EXISTS public.categories (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    description TEXT,
    display_order INT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.artworks (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    code TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    description TEXT,
    technique TEXT DEFAULT 'Tinta y digitalización original',
    created_date DATE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.products (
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

CREATE TABLE IF NOT EXISTS public.product_variants (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    garment_silhouette TEXT,
    size_or_dimension TEXT NOT NULL,
    color TEXT NOT NULL DEFAULT 'BLACK',
    sku TEXT NOT NULL UNIQUE,
    current_price NUMERIC(10, 2) NOT NULL CHECK (current_price >= 0),
    current_cost_garment NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (current_cost_garment >= 0),
    current_cost_print NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (current_cost_print >= 0),
    custom_attributes JSONB DEFAULT '{}'::jsonb,
    is_available BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_product_variant UNIQUE (product_id, garment_silhouette, size_or_dimension, color)
);

CREATE TABLE IF NOT EXISTS public.product_images (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    image_url TEXT NOT NULL,
    alt_text TEXT NOT NULL,
    is_primary BOOLEAN NOT NULL DEFAULT FALSE,
    sort_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. ZONAS LOGÍSTICAS DE ENVÍO
CREATE TABLE IF NOT EXISTS public.shipping_zones (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    province TEXT NOT NULL,
    city TEXT NOT NULL,
    rate NUMERIC(10, 2) NOT NULL CHECK (rate >= 0),
    transit_days_estimate INT NOT NULL DEFAULT 2,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. PEDIDOS CON PRIVACIDAD LOPDP Y TOKEN POR HASH SHA-256
CREATE TABLE IF NOT EXISTS public.orders (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    order_number TEXT NOT NULL UNIQUE,
    tracking_token_hash VARCHAR(64) NOT NULL UNIQUE,
    customer_name TEXT NOT NULL,
    customer_email TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    customer_id_card TEXT,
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
    is_anonymized BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.order_items (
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

-- 6. TRANSACCIONES BANCARIAS
CREATE TABLE IF NOT EXISTS public.payment_transactions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
    bank_destination TEXT NOT NULL,
    transaction_reference TEXT,
    voucher_file_path TEXT NOT NULL,
    amount_declared NUMERIC(10, 2) NOT NULL CHECK (amount_declared >= 0),
    status payment_status NOT NULL DEFAULT 'SUBMITTED',
    rejection_reason TEXT,
    verified_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    verified_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. TALLER Y EXCEPCIONES
CREATE TABLE IF NOT EXISTS public.production_batches (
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

CREATE TABLE IF NOT EXISTS public.production_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    order_item_id UUID NOT NULL UNIQUE REFERENCES public.order_items(id) ON DELETE CASCADE,
    batch_id UUID REFERENCES public.production_batches(id) ON DELETE SET NULL,
    status production_status NOT NULL DEFAULT 'QUEUED',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.production_exceptions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
    reason TEXT NOT NULL,
    days_added INT NOT NULL DEFAULT 0,
    notified_to_customer BOOLEAN NOT NULL DEFAULT FALSE,
    recorded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.damaged_stock_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    product_variant_id UUID NOT NULL REFERENCES public.product_variants(id) ON DELETE RESTRICT,
    batch_id UUID REFERENCES public.production_batches(id) ON DELETE SET NULL,
    quantity_damaged INT NOT NULL CHECK (quantity_damaged > 0),
    unit_cost_lost NUMERIC(10, 2) NOT NULL CHECK (unit_cost_lost >= 0),
    defect_type defect_type NOT NULL,
    notes TEXT,
    logged_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. GASTOS Y FINANZAS
CREATE TABLE IF NOT EXISTS public.expenses (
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

CREATE TABLE IF NOT EXISTS public.order_financial_snapshots (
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

-- 9. AUDITORÍA Y NOTIFICACIONES
CREATE TABLE IF NOT EXISTS public.audit_logs (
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

CREATE TABLE IF NOT EXISTS public.notifications (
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

-- RLS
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
