import React, { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { DESIGNS } from '@/lib/mock-data';
import { getStorefrontDesignBySlug, TEMPORARY_DEMO_LOCAL_CATALOG } from '@/lib/catalog';
import ProductDetailClient from './ProductDetailClient';

export function generateStaticParams() {
  return TEMPORARY_DEMO_LOCAL_CATALOG ? DESIGNS.map(({ slug }) => ({ slug })) : [];
}

interface ProductPageProps {
  params: Promise<{
    slug: string;
  }>;
}

export default async function ProductDetailPage({ params }: ProductPageProps) {
  const { slug } = await params;
  const { design, liveSource, statusNotice } = await getStorefrontDesignBySlug(slug);

  if (!design) {
    notFound();
  }

  return (
    <Suspense
      fallback={
        <div role="status" className="max-w-7xl mx-auto px-4 py-20 text-center text-foreground">
          Preparando las opciones de {design.title}…
        </div>
      }
    >
      <ProductDetailClient
        product={design}
        liveSource={liveSource}
        statusNotice={statusNotice}
      />
    </Suspense>
  );
}
