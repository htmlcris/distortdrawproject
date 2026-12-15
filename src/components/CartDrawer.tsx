'use client';

import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { X, Trash2, ShoppingBag, ArrowRight, Plus, Minus } from 'lucide-react';
import { useCart } from './CartContext';

export default function CartDrawer() {
  const { items, subtotalDisplay, drawerOpen, closeDrawer, updateQuantity, removeItem } = useCart();
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!drawerOpen) return;

    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const appShell = document.getElementById('app-shell');
    const wasInert = appShell?.inert ?? false;
    const previousOverflow = document.body.style.overflow;

    if (appShell) appShell.inert = true;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeDrawer();
        return;
      }

      if (event.key !== 'Tab' || !dialogRef.current) return;
      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      );
      if (focusable.length === 0) {
        event.preventDefault();
        dialogRef.current.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (appShell) appShell.inert = wasInert;
      document.body.style.overflow = previousOverflow;
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, [drawerOpen, closeDrawer]);

  if (!drawerOpen) return null;

  return (
    <div
      className="cart-overlay fixed inset-0 z-50 flex justify-end bg-black/75"
      onClick={(event) => {
        if (event.target === event.currentTarget) closeDrawer();
      }}
    >
      <div
        ref={dialogRef}
        className="cart-dialog w-full max-w-md bg-[#0e0e0e] border-l border-[#262626] h-full flex flex-col shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cart-dialog-title"
        tabIndex={-1}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-[#222222]">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-distort-red-text" />
            <h2 id="cart-dialog-title" className="text-sm font-black uppercase tracking-widest text-white">
              Tu Carrito
            </h2>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={closeDrawer}
            aria-label="Cerrar carrito"
            className="cart-icon-button text-gray-400 hover:text-white rounded transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Items */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {items.length === 0 ? (
            <div className="py-16 text-center space-y-4">
              <ShoppingBag className="w-10 h-10 text-gray-700 mx-auto" />
              <p className="text-sm text-gray-400">Tu carrito está vacío.</p>
              <Link
                href="/catalogo"
                onClick={closeDrawer}
                className="min-h-11 inline-flex items-center gap-2 px-5 py-2.5 bg-distort-red hover:bg-distort-red-hover text-white text-xs font-bold uppercase tracking-wider rounded transition-colors"
              >
                Ver catálogo
              </Link>
            </div>
          ) : (
            items.map((item) => (
              <div
                key={item.key}
                className="cart-line flex gap-4 bg-[#141414] border border-[#242424] rounded-xl p-3"
              >
                <div className="relative w-20 h-20 flex-shrink-0 bg-background rounded-lg overflow-hidden border border-[#262626]">
                  <Image
                    src={item.image}
                    alt={item.designTitle}
                    fill
                    sizes="80px"
                    className="object-contain p-1"
                  />
                </div>
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-bold text-white break-words">{item.designTitle}</h3>
                    <button
                      type="button"
                      onClick={() => removeItem(item.key)}
                      aria-label={`Eliminar ${item.designTitle}`}
                      className="cart-icon-button text-gray-500 hover:text-distort-red-text transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-caption font-mono text-gray-400">
                    {item.garmentName} · Talla {item.size} · <span className="capitalize">{item.color}</span>
                  </p>
                  <div className="cart-line-controls flex flex-wrap gap-2 items-center justify-between pt-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => updateQuantity(item.key, item.quantity - 1)}
                        className="cart-quantity-button w-11 h-11 flex items-center justify-center rounded bg-[#1e1e1e] border border-[#333] text-white hover:border-distort-red"
                        aria-label={`Disminuir cantidad de ${item.designTitle}`}
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="text-xs font-mono font-bold text-white min-w-8 text-center" aria-live="polite">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        disabled={item.quantity >= 20}
                        onClick={() => updateQuantity(item.key, item.quantity + 1)}
                        className="cart-quantity-button w-11 h-11 flex items-center justify-center rounded bg-[#1e1e1e] border border-[#333] text-white hover:border-distort-red"
                        aria-label={`Aumentar cantidad de ${item.designTitle}`}
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                    <span className="text-xs font-mono font-bold text-white">
                      ${(item.unitPriceDisplay * item.quantity).toFixed(2)} USD
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        {items.length > 0 && (
          <div className="border-t border-[#222222] px-6 py-5 space-y-4 bg-background">
            <div className="space-y-1">
              <div className="flex items-center justify-between text-sm">
                <span className="text-gray-400 font-mono text-xs uppercase">Subtotal prendas</span>
                <span className="text-lg font-black text-white font-mono">
                  ${subtotalDisplay.toFixed(2)} USD
                </span>
              </div>
              <p className="text-caption text-gray-500 font-mono">
                Calcula el envío según tu destino en el siguiente paso.
              </p>
              <p className="cart-payment-note">Pago por transferencia bancaria.</p>
            </div>
            <Link
              href="/checkout"
              onClick={closeDrawer}
              className="w-full inline-flex items-center justify-center gap-2 py-3.5 bg-distort-red hover:bg-distort-red-hover text-white text-xs font-black uppercase tracking-widest rounded-lg transition-colors"
            >
              <span>Continuar con la compra</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
