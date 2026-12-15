'use client';

import { memo, useLayoutEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { X } from 'lucide-react';
import { DesignProduct, GARMENTS, GarmentType, ProductColor, getDesignGarmentOption } from '@/lib/mock-data';
import ProductDetailClient from '@/app/producto/[slug]/ProductDetailClient';

interface ProductCardProps {
  product: DesignProduct;
  forcedGarment: GarmentType;
  initialColor?: ProductColor;
}

function ProductCard({ product, forcedGarment, initialColor }: ProductCardProps) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLAnchorElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const garment = GARMENTS[forcedGarment];
  const photos = product.garmentColorVariants?.[garment.mainCategory];
  const colors = getDesignGarmentOption(product, forcedGarment)?.availableColors ?? [];
  const color = initialColor ?? colors.find(c => photos?.[c])
    ?? colors.find(c => product.colorVariants?.[c]) ?? colors[0];
  const image = photos?.[color] || product.colorVariants?.[color] || product.frontBackMockup;
  const href = `/producto/${product.slug}?prenda=${forcedGarment}&color=${color}`;

  useLayoutEffect(() => {
    const panel = dialog.current;
    const card = trigger.current;
    if (!open || !panel || !card) return;
    const rect = card.getBoundingClientRect();
    const animate = !card.matches(':focus-visible') && window.matchMedia('(prefers-reduced-motion: no-preference)').matches;
    panel.showModal();
    if (animate) {
      const dx = rect.left + rect.width / 2 - panel.clientWidth / 2;
      const dy = rect.top + rect.height / 2 - panel.clientHeight / 2;
      const scale = Math.min(rect.width / panel.clientWidth, rect.height / panel.clientHeight);
      panel.animate([
        { transform: `translate(${dx}px, ${dy}px) scale(${scale})`, opacity: 0.65 },
        { transform: 'none', opacity: 1 },
      ], { duration: 320, easing: 'cubic-bezier(.23,1,.32,1)' });
    }
    return () => panel.close();
  }, [open]);

  function close() {
    dialog.current?.close();
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  return (
    <article className="product-card">
      <a ref={trigger} href={href} aria-haspopup="dialog" onClick={event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        setOpen(true);
      }}>
        <div className="product-card__visual">
          <Image src={image} alt="" fill sizes="(max-width: 607px) 94vw, (max-width: 968px) 46vw, (max-width: 1300px) 30vw, 23vw" className="garment-image" />
        </div>
        <h2>{product.title}</h2>
      </a>
      {open && (
        <dialog ref={dialog} className="purchase-screen" aria-label={product.title}
          onCancel={event => { event.preventDefault(); close(); }}>
          <div className="purchase-bar">
            <button type="button" onClick={close}><X size={20} aria-hidden /> Volver al catálogo</button>
          </div>
          <ProductDetailClient product={product} quickBuy={{ garment: forcedGarment, color, close }} />
        </dialog>
      )}
    </article>
  );
}

export default memo(ProductCard);
