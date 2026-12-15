import React from 'react';
import Link from 'next/link';
import Image from 'next/image';

interface SponsorItem {
  name: string;
  subname: string;
  logoUrl?: string;
  hasLogo: boolean;
}

const SPONSORS: SponsorItem[] = [
  {
    name: 'PUCESI',
    subname: 'Pontificia Universidad Católica del Ecuador Sede Ibarra',
    logoUrl: '/alliances/puce.png',
    hasLogo: true
  },
  {
    name: 'COCREARI',
    subname: 'Centro de Innovación y Emprendimiento',
    logoUrl: '/alliances/co-creari.svg',
    hasLogo: true
  },
  {
    name: 'Gastrobar El Campin',
    subname: 'Gastronomía y Cultura Urbana',
    logoUrl: '/alliances/el-campin.svg',
    hasLogo: true
  }
];

export default function SupportedBy({ showDesigns = false }: { showDesigns?: boolean }) {
  return (
    <section className="studio-partners bg-surface-inset border-t border-[#1a1a1a] py-14">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        
        {/* Header */}
        <div className="text-center space-y-2">
          <h2 className="text-xl sm:text-2xl font-bold text-foreground uppercase tracking-tight">
            Quienes apoyan al estudio
          </h2>
          <div className="w-12 h-0.5 bg-distort-red mx-auto mt-2" />
        </div>

        {/* Sponsor Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-4">
          {SPONSORS.map((item, idx) => (
            <div
              key={idx}
              className="p-6 flex flex-col items-center justify-center text-center space-y-4 group"
            >
              {/* Logo Container */}
              <div className="w-full h-20 relative flex items-center justify-center p-2 ">
                {item.logoUrl ? (
                  <Image
                    src={item.logoUrl}
                    unoptimized
                    alt={item.name}
                    width={180}
                    height={70}
                    className="max-h-16 w-auto object-contain "
                  />
                ) : (
                  <div className="w-32 h-12 border border-dashed border-[#333] rounded flex items-center justify-center text-gray-500 font-mono text-xs">
                    Logo Oficial
                  </div>
                )}
              </div>

              {/* Text Info */}
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-foreground tracking-wider uppercase group-hover:text-distort-red-text transition-colors">
                  {item.name}
                </h3>
                <p className="text-sm text-[var(--text-muted)] max-w-xs leading-snug">
                  {item.subname}
                </p>
              </div>
            </div>
          ))}
        </div>

        {showDesigns && <div className="text-center">
          <Link href="/catalogo" className="button button--primary">Ver diseños</Link>
        </div>}
      </div>
    </section>
  );
}
