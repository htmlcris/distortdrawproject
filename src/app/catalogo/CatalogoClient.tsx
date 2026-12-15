'use client';

import { useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { GARMENTS, DesignProduct, MainCategory, ProductColor, getDesignGarmentOption } from '@/lib/mock-data';
import ProductCard from '@/components/ProductCard';
import SupportedBy from '@/components/SupportedBy';

const PAGE_SIZE = 12;
const categories = [
  ['', 'Todo'], ['camisetas', 'Camisetas'], ['hoodies', 'Hoodies'],
] as const;

const normalize = (text: string) => text.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

interface CatalogoClientProps {
  designs: DesignProduct[];
  liveSource: boolean;
  statusNotice?: string;
}

export default function CatalogoClient({ designs, liveSource, statusNotice }: CatalogoClientProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<MainCategory | ''>('');
  const [fit, setFit] = useState('');
  const [color, setColor] = useState<ProductColor | ''>('');
  const [limit, setLimit] = useState(PAGE_SIZE);
  const grid = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const term = normalize(query);
  const results = designs.flatMap(product => {
    if (term && !normalize([product.title, product.subtitle, product.phrase, product.description].join(' ')).includes(term)) return [];
    const matches = product.availableGarments.filter(id => {
      if (category && GARMENTS[id].mainCategory !== category) return false;
      if (fit && (id.endsWith('oversize') !== (fit === 'oversize'))) return false;
      const option = getDesignGarmentOption(product, id);
      return option && (!color || option.availableColors.includes(color));
    });
    const hasPhoto = (id: typeof product.defaultGarment) => {
      const type = GARMENTS[id].mainCategory;
      const photos = product.garmentColorVariants?.[type];
      const originals = type === product.mainCategory ? product.colorVariants : undefined;
      return color ? Boolean(photos?.[color] || originals?.[color])
        : Boolean(Object.keys({ ...photos, ...originals }).length);
    };
    const preferred = matches.find(id => id === product.defaultGarment);
    const garment = preferred && hasPhoto(preferred)
      ? preferred : matches.find(hasPhoto) ?? preferred ?? matches[0];
    return garment ? [{ product, garment, photographed: hasPhoto(garment) }] : [];
  });
  if (category || fit || color) {
    results.sort((a, b) => Number(b.photographed) - Number(a.photographed));
  }

  function clearFilters() {
    search.current?.focus({ preventScroll: true });
    setQuery('');
    setCategory('');
    setFit('');
    setColor('');
    setLimit(PAGE_SIZE);
  }

  return (
    <div className="storefront-listing">
      <div className="catalog-wrap">
        <header className="catalog-heading">
          <h1>Catálogo</h1>
        </header>
        {!liveSource && statusNotice && <p className="catalog-notice" role="status">{statusNotice}</p>}
        <div className="shop-tools">
          <div className="shop-categories" role="group" aria-label="Tipo de prenda">
            {categories.map(([id, label]) => (
              <button key={id} type="button" aria-pressed={category === id}
                onClick={() => { setCategory(id); setLimit(PAGE_SIZE); }}>{label}</button>
            ))}
          </div>
          <label className="shop-search">
            <Search size={18} aria-hidden />
            <span className="sr-only">Buscar diseños por nombre, frase o tema</span>
            <input ref={search} type="search" placeholder="Buscar diseños" value={query}
              onChange={event => { setQuery(event.target.value); setLimit(PAGE_SIZE); }} />
          </label>
          <label><span className="sr-only">Corte</span>
            <select value={fit} onChange={event => { setFit(event.target.value); setLimit(PAGE_SIZE); }}>
              <option value="">Todos los cortes</option>
              <option value="classic">Clásico</option>
              <option value="oversize">Oversize</option>
            </select>
          </label>
          <label><span className="sr-only">Color</span>
            <select value={color} onChange={event => { setColor(event.target.value as ProductColor | ''); setLimit(PAGE_SIZE); }}>
              <option value="">Todos los colores</option>
              <option value="negro">Negro</option>
              <option value="blanco">Blanco</option>
              <option value="beige">Beige</option>
            </select>
          </label>
        </div>
        <p className="sr-only" role="status">{results.length === 1 ? '1 diseño' : `${results.length} diseños`}</p>
        {(query || category || fit || color) && (
          <button className="shop-clear" onClick={clearFilters}><X size={15} aria-hidden /> Limpiar filtros</button>
        )}
        {!results.length && <p>No encontramos diseños con esos filtros. Prueba otro nombre, corte o color.</p>}
        <div ref={grid} className="catalog-results">
          {results.slice(0, limit).map(({ product, garment }) => (
            <ProductCard key={`${product.id}-${garment}-${color}`} product={product}
              forcedGarment={garment} initialColor={color || undefined} />
          ))}
        </div>
        {results.length > limit && (
          <div className="mt-10 text-center">
            <button className="button button--primary" onClick={() => {
              setLimit(value => value + PAGE_SIZE);
              requestAnimationFrame(() => grid.current?.children[limit]?.querySelector('a')?.focus());
            }}>
              Ver más diseños
            </button>
          </div>
        )}
      </div>
      <SupportedBy />
    </div>
  );
}
