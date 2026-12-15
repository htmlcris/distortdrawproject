'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  DesignProduct,
  GarmentType,
  GARMENTS,
  ProductColor,
  getDesignGarmentOption,
} from '@/lib/mock-data';
import SizeSelector from '@/components/SizeSelector';
import ColorSelector from '@/components/ColorSelector';
import { Clock, ShieldCheck, ArrowLeft, Truck, AlertCircle, ShoppingBag, Sparkles, Layers, ArrowRight } from 'lucide-react';
import { useCart } from '@/components/CartContext';

interface ProductDetailClientProps {
  product: DesignProduct;
  liveSource?: boolean;
  statusNotice?: string;
  quickBuy?: { garment: GarmentType; color: ProductColor; close: () => void };
}

export default function ProductDetailClient({
  product,
  liveSource = true,
  statusNotice,
  quickBuy,
}: ProductDetailClientProps) {
  const searchParams = useSearchParams();
  const initialPrenda = quickBuy?.garment ?? searchParams.get('prenda') as GarmentType | null;

  const availableGarments = product.availableGarments.filter((g) =>
    Boolean(getDesignGarmentOption(product, g))
  );

  const initialGarment: GarmentType =
    initialPrenda && availableGarments.includes(initialPrenda)
      ? initialPrenda
      : availableGarments.includes(product.defaultGarment)
        ? product.defaultGarment
        : availableGarments[0] || 'camiseta-clasica';

  const [selectedGarment, setSelectedGarment] = useState<GarmentType>(initialGarment);

  const garmentConfig = GARMENTS[selectedGarment];
  const currentOption = getDesignGarmentOption(product, selectedGarment);

  const getBestColorForGarment = (garment: GarmentType): ProductColor | null => {
    const opt = getDesignGarmentOption(product, garment);
    const colors = opt?.availableColors || [];
    if (colors.length === 0) return null;

    const mainCategory = GARMENTS[garment].mainCategory;
    const garmentSpecific = product.garmentColorVariants?.[mainCategory];
    if (garmentSpecific) {
      const match = colors.find((c) => garmentSpecific[c]);
      if (match) return match;
    }
    if (product.colorVariants) {
      const match = colors.find((c) => product.colorVariants?.[c]);
      if (match) return match;
    }
    return colors[0];
  };

  const getSizesForSelection = (garment: GarmentType, color: ProductColor | null): string[] => {
    const opt = getDesignGarmentOption(product, garment);
    if (!opt) return [];
    if (color && opt.sizesByColor[color]) {
      return opt.sizesByColor[color] || [];
    }
    const firstColor = opt.availableColors[0];
    return firstColor ? opt.sizesByColor[firstColor] || [] : [];
  };

  const requestedColor = quickBuy?.color ?? searchParams.get('color') as ProductColor | null;
  const initialColor = requestedColor && currentOption?.availableColors.includes(requestedColor)
    ? requestedColor
    : getBestColorForGarment(initialGarment);
  const sizesRef = React.useRef<HTMLDivElement>(null);

  const [selectedColor, setSelectedColor] = useState<ProductColor | null>(initialColor);
  const [selectedSize, setSelectedSize] = useState<string | null>(null);
  const [quantity, setQuantity] = useState<number>(1);
  const [addedFeedback, setAddedFeedback] = useState(false);
  const [viewMode, setViewMode] = useState<'garment' | 'art'>('garment');
  const { addItem } = useCart();

  const availableColors = currentOption?.availableColors || [];
  const availableSizes = getSizesForSelection(selectedGarment, selectedColor);

  // Ajustar colores y tallas estrictamente según las variantes de la nueva prenda
  const handleGarmentChange = (newGarment: GarmentType) => {
    setSelectedGarment(newGarment);
    const newOpt = getDesignGarmentOption(product, newGarment);
    const newColors = newOpt?.availableColors || [];
    const nextColor =
      selectedColor && newColors.includes(selectedColor)
        ? selectedColor
        : getBestColorForGarment(newGarment);
    setSelectedColor(nextColor);

    const nextSizes = getSizesForSelection(newGarment, nextColor);
    if (!selectedSize || !nextSizes.includes(selectedSize)) {
      setSelectedSize(null);
    }
  };

  // Al cambiar de color, actualizar tallas exclusivamente a las disponibles para ese color
  const handleColorChange = (newColor: ProductColor) => {
    setSelectedColor(newColor);
    const nextSizes = getSizesForSelection(selectedGarment, newColor);
    if (!selectedSize || !nextSizes.includes(selectedSize)) {
      setSelectedSize(null);
    }
  };

  // Determinar la imagen a mostrar según la prenda y el color seleccionado
  const garmentSpecificPhoto =
    selectedColor && product.garmentColorVariants?.[garmentConfig.mainCategory]?.[selectedColor];
  const colorSpecificPhoto =
    selectedColor && product.colorVariants?.[selectedColor];
  const hasRealPhotoForColor = Boolean(garmentSpecificPhoto || (product.mainCategory === garmentConfig.mainCategory && colorSpecificPhoto));
  const activeImage = garmentSpecificPhoto || colorSpecificPhoto || product.frontBackMockup;

  // Precio obtenido directamente de la variante de la prenda seleccionada (desde Supabase)
  const unitPrice = currentOption ? currentOption.price : garmentConfig.price;
  const subtotal = unitPrice * quantity;

  return (
    <div className="product-detail max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      
      {/* Breadcrumb / Navegación */}
      {!quickBuy && <div className="product-detail__breadcrumbs flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/catalogo"
          className="inline-flex items-center gap-2 text-xs font-mono text-gray-400 hover:text-distort-red-text transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>VOLVER AL CATÁLOGO</span>
        </Link>
        <span className="text-xs font-mono text-distort-red-text flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5" />
          <span>Obra Original de Autor</span>
        </span>
      </div>}

      {/* Aviso transparente si Supabase no respondió en esta carga */}
      {!liveSource && statusNotice && (
        <div className="p-3.5 rounded-xl bg-[#16120b] border border-amber-900/50 text-xs font-mono text-amber-200">
          {statusNotice}
        </div>
      )}

      <div className="purchase-layout grid grid-cols-1 lg:grid-cols-2 gap-12 items-start">
        
        {/* Columna Izquierda: Fotografías de Frente y Espalda */}
        <div className="space-y-4">
          <div className="product-detail__visual relative bg-surface-inset border border-[#262626] rounded-2xl overflow-hidden flex items-center justify-center shadow-2xl">
            
            {/* Imagen Principal Limpia */}
            <div className="w-full h-full relative overflow-hidden bg-[#0c0c0c] flex items-center justify-center">
              <Image
                src={viewMode === 'garment' ? activeImage : (product.drawingArt || activeImage)}
                alt={`${product.title} - Vista`}
                fill
                sizes="(max-width: 1024px) 100vw, 50vw"
                priority
                className="garment-image"
              />
            </div>

          </div>
          {!quickBuy && <div className="detail-tools">
            <div className="inline-flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-distort-red-text" />
              <span>Diseño Original</span>
            </div>

            <div className="inline-flex items-center gap-2">
              <Clock className="w-4 h-4 text-distort-red-text" />
              <span>7 días laborables</span>
            </div>

            {/* Alternador de Vista (Prenda Frente/Espalda vs Ilustración Original) */}
            {product.drawingArt && (
              <div className="view-switch flex items-center gap-1">
                <button
                  type="button"
                  aria-pressed={viewMode === 'garment'} onClick={() => setViewMode('garment')}
                  className={`px-2.5 py-1 text-micro font-mono rounded font-bold transition-colors ${
                    viewMode === 'garment' ? 'bg-distort-red text-white' : 'text-gray-400 hover:text-white'
                  }`}
                >
                  Prenda
                </button>
                <button
                  type="button"
                  aria-pressed={viewMode === 'art'} onClick={() => setViewMode('art')}
                  className={`px-2.5 py-1 text-micro font-mono rounded font-bold transition-colors ${
                    viewMode === 'art' ? 'bg-distort-red text-white' : 'text-gray-400 hover:text-white'
                  }`}
                >
                  Ilustración
                </button>
              </div>
            )}
          </div>}

          {/* Aviso Transparente de Color si no existe fotografía en ese tono */}
          {!hasRealPhotoForColor && selectedColor && (
            <div className="p-3 bg-surface-elevated border border-[#2b2b2b] rounded-xl flex items-center gap-2.5 text-xs text-gray-400 font-mono">
              <AlertCircle className="w-4 h-4 text-distort-red-text flex-shrink-0" />
              {quickBuy ? <span>Foto de referencia</span> : <span>
                Foto de referencia. Tu {garmentConfig.name} se confeccionará en <strong>{selectedColor.toUpperCase()}</strong> en nuestro taller.
              </span>}
            </div>
          )}

          {/* Lema de Autor */}
          {!quickBuy && <div className="bg-[#141414] border border-[#262626] rounded-xl p-4 space-y-1">
            <span className="text-micro font-mono text-gray-500 uppercase tracking-wider block">
              Lema de Autor:
            </span>
            <p className="text-sm font-black text-distort-red-text tracking-wider uppercase font-mono">
              &ldquo;{product.phrase}&rdquo;
            </p>
          </div>}
        </div>

        {/* Columna Derecha: Configuración de Prenda y Precios Oficiales */}
        <div className={quickBuy ? "product-detail__panel" : "product-detail__panel space-y-8 bg-[#121212] border border-[#262626] rounded-2xl p-6 sm:p-8"}>
          
          <div className="space-y-2 border-b border-[#222222] pb-6">
            <span className="text-xs font-mono uppercase tracking-widest text-distort-red-text font-bold">
              {quickBuy ? garmentConfig.name : product.subtitle}
            </span>
            <h1 className="text-2xl sm:text-3xl font-black text-white uppercase tracking-tight">
              {product.title}
            </h1>
            <p className="text-sm text-gray-400 leading-relaxed pt-1">
              {product.description}
            </p>
          </div>

          {/* 1. SELECCIÓN DE PRENDA (PRECIO CAMBIA AUTOMÁTICAMENTE) */}
          {!quickBuy && <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold uppercase tracking-wider text-gray-200 flex items-center gap-2">
                <Layers className="w-4 h-4 text-distort-red-text" />
                <span>1. Tipo de Prenda:</span>
              </label>
              <span className="text-xs font-mono text-distort-red-text font-black">
                ${unitPrice.toFixed(2)} USD
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {availableGarments.map((gKey) => {
                const g = GARMENTS[gKey];
                const opt = getDesignGarmentOption(product, gKey);
                const gPrice = opt ? opt.price : g.price;
                const isSelected = selectedGarment === gKey;
                return (
                  <button
                    key={gKey}
                    type="button"
                    onClick={() => handleGarmentChange(gKey)}
                    aria-pressed={isSelected}
                    className={`p-3.5 rounded-xl border text-left transition-all ${
                      isSelected
                        ? 'border-distort-red bg-[#1f0b0b] text-white ring-1 ring-distort-red'
                        : 'border-[#262626] bg-[#161616] text-gray-400 hover:border-gray-500 hover:text-white'
                    }`}
                  >
                    <div className="flex justify-between items-center mb-1">
                      <span className="text-xs font-black uppercase">
                        {g.name}
                      </span>
                    </div>
                    <span className="text-xs font-mono text-distort-red-text font-bold block">
                      ${gPrice.toFixed(2)} USD
                    </span>
                  </button>
                );
              })}
            </div>
          </div>}

          {/* 2. COLOR DISPONIBLE SEGÚN PRENDA */}
          <div className="pt-2 border-t border-[#222222]">
            <ColorSelector
              colors={availableColors}
              selectedColor={selectedColor}
              onChange={handleColorChange}
            />
          </div>

          {/* 3. TALLA DISPONIBLE SEGÚN PRENDA Y COLOR */}
          <div ref={sizesRef} className="size-field pt-2 border-t border-[#222222]">
            <SizeSelector
              sizes={availableSizes}
              selectedSize={selectedSize}
              onChange={setSelectedSize}
            />
          </div>

          {/* 4. CANTIDAD */}
          <div className="flex items-center justify-between border-t border-[#222222] pt-4">
            <label className="text-xs font-bold uppercase tracking-wider text-gray-300">
              Cantidad
            </label>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setQuantity(Math.max(1, quantity - 1))}
                disabled={quantity <= 1}
                aria-label="Disminuir cantidad"
                className="w-11 h-11 flex items-center justify-center bg-[#1c1c1c] border border-[#333333] rounded hover:border-distort-red text-white text-base font-bold transition-colors"
              >
                -
              </button>
              <span className="w-8 text-center font-mono font-bold text-sm text-white">
                {quantity}
              </span>
              <button
                type="button"
                onClick={() => setQuantity(Math.min(10, quantity + 1))}
                disabled={quantity >= 10}
                aria-label="Aumentar cantidad"
                className="w-11 h-11 flex items-center justify-center bg-[#1c1c1c] border border-[#333333] rounded hover:border-distort-red text-white text-base font-bold transition-colors"
              >
                +
              </button>
            </div>
          </div>

          {/* LIQUIDACIÓN OFICIAL */}
          {!quickBuy && <div className="bg-[#181818] p-5 rounded-xl border border-[#2b2b2b] space-y-2">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-micro text-gray-400 font-mono uppercase block">Subtotal</span>
                <span className="text-xs text-gray-200 font-mono">
                  {quantity}x {garmentConfig.name} (${unitPrice.toFixed(2)})
                </span>
              </div>
              <span className="text-2xl font-black text-white">
                ${subtotal.toFixed(2)} <span className="text-xs text-gray-400 font-normal">USD</span>
              </span>
            </div>
            <div className="detail-order-facts pt-2 border-t border-[#262626] flex items-center justify-between text-caption text-gray-400">
              <span>Producción: 7 días hábiles</span>
              <span className="detail-payment">Pago por transferencia bancaria</span>
            </div>
          </div>}

          {/* BOTÓN AGREGAR AL CARRITO Y CHECKOUT */}
          <div className="purchase-actions space-y-3">
            <button
              type="button"
              onClick={() => {
                if (!selectedColor) return;
                if (!selectedSize) {
                  sizesRef.current?.scrollIntoView({ block: 'center' });
                  sizesRef.current?.querySelector('button')?.focus({ preventScroll: true });
                  return;
                }
                quickBuy?.close();
                addItem({
                  designSlug: product.slug,
                  designTitle: product.title,
                  garment: selectedGarment,
                  size: selectedSize,
                  color: selectedColor,
                  quantity,
                  unitPriceDisplay: unitPrice,
                  image: activeImage,
                });
                if (quickBuy) return;
                setAddedFeedback(true);
                setTimeout(() => setAddedFeedback(false), 2500);
              }}
              disabled={!availableSizes.length || !selectedColor}
              className="w-full py-4 bg-distort-red hover:bg-distort-red-hover disabled:bg-gray-800 disabled:cursor-not-allowed text-white font-bold text-sm uppercase tracking-wider rounded-lg transition-all shadow-lg shadow-red-950/40 hover:shadow-red-900/70 inline-flex items-center justify-center gap-2"
            >
              <ShoppingBag className="w-4 h-4" />
              <span aria-live="polite">
                {!availableSizes.length ? 'Sin tallas disponibles' : !selectedSize ? 'Elegir talla' : addedFeedback ? 'Agregado al carrito' : 'Agregar al carrito'}
                {quickBuy && availableSizes.length > 0 && ` · ${subtotal.toFixed(2)}`}
              </span>
            </button>

            {!quickBuy && <>
            <Link
              href="/checkout"
              className="w-full py-3 bg-[#1a1a1a] hover:bg-[#242424] border border-[#2f2f2f] text-gray-200 hover:text-white font-bold text-xs uppercase tracking-wider rounded-lg transition-colors inline-flex items-center justify-center gap-2"
            >
              <span>Finalizar compra</span>
              <ArrowRight className="w-3.5 h-3.5 text-distort-red-text" />
            </Link>

            <div className="flex items-center justify-center gap-4 text-caption text-gray-400 font-mono">
              <span className="flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5 text-distort-red-text" />
                Envíos a todo Ecuador
              </span>
              <span>·</span>
              <span>Producción Bajo Pedido</span>
            </div>
            </>}
          </div>

        </div>

      </div>

    </div>
  );
}

