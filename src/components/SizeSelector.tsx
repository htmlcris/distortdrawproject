'use client';

import React from 'react';

interface SizeSelectorProps {
  sizes: string[];
  selectedSize: string | null;
  onChange: (size: string) => void;
}

export default function SizeSelector({ sizes, selectedSize, onChange }: SizeSelectorProps) {
  return (
    <div className="space-y-3">
      <p className="text-sm font-bold uppercase tracking-wider text-gray-300">Talla</p>
      <div role="group" aria-label="Talla" className="flex flex-wrap gap-2">
        {sizes.map((size) => {
          const isSelected = selectedSize === size;
          return (
            <button
              key={size}
              type="button"
              onClick={() => onChange(size)}
              aria-pressed={isSelected}
              className={`min-w-[48px] h-12 px-4 flex items-center justify-center text-sm font-bold rounded border transition-all ${
                isSelected
                  ? 'bg-distort-red border-distort-red text-white shadow-lg shadow-red-950/40'
                  : 'bg-[#141414] border-[#262626] text-gray-300 hover:border-gray-500 hover:text-white'
              }`}
            >
              {size}
            </button>
          );
        })}
      </div>
    </div>
  );
}
