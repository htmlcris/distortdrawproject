'use client';

import React from 'react';
import { ProductColor } from '@/lib/mock-data';

interface ColorSelectorProps {
  colors: ProductColor[];
  selectedColor: ProductColor | null;
  onChange: (color: ProductColor) => void;
}

const COLOR_MAP: Record<ProductColor, { label: string; bgClass: string; hex: string; border: string }> = {
  negro: {
    label: 'Negro Profundo',
    bgClass: 'bg-[#121212]',
    hex: '#121212',
    border: 'border-[#404040]'
  },
  blanco: {
    label: 'Blanco Puro',
    bgClass: 'bg-[#f5f5f5]',
    hex: '#f5f5f5',
    border: 'border-white'
  },
  beige: {
    label: 'Beige Tierra',
    bgClass: 'bg-[#d2b48c]',
    hex: '#d2b48c',
    border: 'border-[#e0c9a6]'
  }
};

export default function ColorSelector({ colors, selectedColor, onChange }: ColorSelectorProps) {
  return (
    <div className="space-y-3">
      <p className="text-sm font-bold uppercase tracking-wider text-gray-300">Color</p>
      <div role="group" aria-label="Color" className="flex flex-wrap items-center gap-3">
        {colors.map((color) => {
          const config = COLOR_MAP[color];
          const isSelected = selectedColor === color;

          return (
            <button
              key={color}
              type="button"
              onClick={() => onChange(color)}
              aria-label={`Seleccionar color ${config.label}`}
              aria-pressed={isSelected}
              className={`relative flex min-h-11 items-center gap-2 px-3 py-2 rounded-md border text-xs font-medium transition-all ${
                isSelected
                  ? 'border-distort-red bg-[#1a0a0a] text-white ring-1 ring-distort-red'
                  : 'border-[#262626] bg-[#141414] text-gray-400 hover:border-gray-500 hover:text-white'
              }`}
            >
              <span
                className={`w-4 h-4 rounded-full border ${config.border} shadow-sm`}
                style={{ backgroundColor: config.hex }}
              />
              <span className="capitalize">{color}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
