'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { GARMENTS, type GarmentType, type ProductColor } from '@/lib/mock-data';

export interface CartItem {
  key: string; // `${designSlug}:${garment}:${size}:${color}`
  designSlug: string;
  designTitle: string;
  garment: GarmentType;
  garmentName: string;
  size: string;
  color: ProductColor;
  quantity: number;
  unitPriceDisplay: number; // Solo referencial en UI; el servidor siempre recalcula desde Supabase
  image: string;
}

interface CartContextValue {
  items: CartItem[];
  totalItems: number;
  subtotalDisplay: number;
  hydrated: boolean;
  drawerOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  addItem: (
    item: Omit<CartItem, 'key' | 'garmentName' | 'unitPriceDisplay'> & {
      unitPriceDisplay?: number;
    }
  ) => void;
  updateQuantity: (key: string, quantity: number) => void;
  removeItem: (key: string) => void;
  clearCart: () => void;
}

const STORAGE_KEY = 'distortdraw_cart_v1';

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as CartItem[];
        if (Array.isArray(parsed)) {
          setItems(parsed.filter((i) =>
            i && typeof i.key === 'string' && Number.isInteger(i.quantity) && i.quantity > 0 && i.quantity <= 20 &&
            Number.isFinite(i.unitPriceDisplay) && i.unitPriceDisplay >= 0 &&
            typeof i.image === 'string' && (/^\/(?!\/)/.test(i.image) || /^https:\/\/[\w-]+\.supabase\.co\//.test(i.image)) &&
            Object.prototype.hasOwnProperty.call(GARMENTS, i.garment) &&
            [i.designSlug, i.designTitle, i.size, i.color, i.garmentName].every(value => typeof value === 'string')
          ));
        }
      }
    } catch {
      // Ignorar storage corrupto
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignorar quota exceeded
    }
  }, [items, hydrated]);

  const addItem = useCallback(
    (
      incoming: Omit<CartItem, 'key' | 'garmentName' | 'unitPriceDisplay'> & {
        unitPriceDisplay?: number;
      }
    ) => {
      const config = GARMENTS[incoming.garment];
      if (!config) return;
      const key = `${incoming.designSlug}:${incoming.garment}:${incoming.size}:${incoming.color}`;
      const unitPrice =
        typeof incoming.unitPriceDisplay === 'number' && Number.isFinite(incoming.unitPriceDisplay)
          ? incoming.unitPriceDisplay
          : config.price;

      setItems((prev) => {
        const existing = prev.find((i) => i.key === key);
        if (existing) {
          return prev.map((i) =>
            i.key === key
              ? { ...i, quantity: Math.min(20, i.quantity + incoming.quantity), unitPriceDisplay: unitPrice }
              : i
          );
        }
        return [
          ...prev,
          {
            ...incoming,
            key,
            garmentName: config.name,
            unitPriceDisplay: unitPrice,
          },
        ];
      });
      setDrawerOpen(true);
    },
    []
  );

  const updateQuantity = useCallback((key: string, quantity: number) => {
    if (quantity <= 0) {
      setItems((prev) => prev.filter((i) => i.key !== key));
      return;
    }
    setItems((prev) =>
      prev.map((i) => (i.key === key ? { ...i, quantity: Math.min(20, quantity) } : i))
    );
  }, []);

  const removeItem = useCallback((key: string) => {
    setItems((prev) => prev.filter((i) => i.key !== key));
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
  }, []);

  const openDrawer = useCallback(() => setDrawerOpen(true), []);
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);

  const totalItems = items.reduce((sum, i) => sum + i.quantity, 0);
  const subtotalDisplay =
    Math.round(items.reduce((sum, i) => sum + i.unitPriceDisplay * i.quantity, 0) * 100) / 100;

  return (
    <CartContext.Provider
      value={{
        items,
        totalItems,
        subtotalDisplay,
        hydrated,
        drawerOpen,
        openDrawer,
        closeDrawer,
        addItem,
        updateQuantity,
        removeItem,
        clearCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart debe utilizarse dentro de CartProvider.');
  }
  return ctx;
}
