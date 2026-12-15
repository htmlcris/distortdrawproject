/**
 * MODELO DE DATOS OFICIAL - DISTORTDRAW STUDIO
 * Prendas, Diseños Originales, Precios Oficiales y Variantes Reales
 */

export type GarmentType = 
  | 'camiseta-clasica'
  | 'camiseta-oversize'
  | 'hoodie-clasico'
  | 'hoodie-oversize';

export type MainCategory = 'camisetas' | 'hoodies';

export type ProductColor = 'negro' | 'blanco' | 'beige';

export interface GarmentConfig {
  id: GarmentType;
  mainCategory: MainCategory;
  name: string;
  fullName: string;
  price: number;
  availableSizes: string[];
  availableColors: ProductColor[];
  description: string;
}

export const GARMENTS: Record<GarmentType, GarmentConfig> = {
  'camiseta-clasica': {
    id: 'camiseta-clasica',
    mainCategory: 'camisetas',
    name: 'Camiseta Clásica',
    fullName: 'DISTORTD CLASSIC TEE',
    price: 25.00,
    availableSizes: ['XS', 'S', 'M', 'L', 'XL'],
    availableColors: ['negro', 'blanco', 'beige'],
    description: '100% Algodón peinado de alto gramaje. Corte estándar streetwear.'
  },
  'camiseta-oversize': {
    id: 'camiseta-oversize',
    mainCategory: 'camisetas',
    name: 'Camiseta Oversize',
    fullName: 'DISTORTD OVERSIZE TEE',
    price: 35.00,
    availableSizes: ['S', 'M', 'L', 'XL'],
    availableColors: ['negro', 'blanco', 'beige'],
    description: 'Algodón pesado 220g. Hombros caídos y silueta boxy holgada.'
  },
  'hoodie-clasico': {
    id: 'hoodie-clasico',
    mainCategory: 'hoodies',
    name: 'Hoodie Clásico',
    fullName: 'DISTORTD HOODIE',
    price: 44.99,
    availableSizes: ['S', 'M', 'L', 'XL'],
    availableColors: ['negro', 'blanco', 'beige'],
    description: 'Capucha forrada, bolsillo canguro y felpa abrigada 300g.'
  },
  'hoodie-oversize': {
    id: 'hoodie-oversize',
    mainCategory: 'hoodies',
    name: 'Hoodie Oversize',
    fullName: 'DISTORTD OVERSIZE HOODIE',
    price: 49.99,
    availableSizes: ['S', 'M', 'L', 'XL'],
    availableColors: ['negro', 'blanco', 'beige'],
    description: 'Silueta monumental oversize 360g. Máximo confort térmico y presencia urbana.'
  }
};

export interface GarmentVariantOption {
  garment: GarmentType;
  price: number; // Precio unitario de la variante para esta prenda (desde Supabase)
  availableColors: ProductColor[];
  sizesByColor: Partial<Record<ProductColor, string[]>>;
}

export interface DesignProduct {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  phrase: string;
  // Imágenes limpias de producto
  frontBackMockup: string; // Mockup principal de frente y espalda
  colorVariants?: Partial<Record<ProductColor, string>>; // Mockups según color
  garmentColorVariants?: Partial<Record<MainCategory, Partial<Record<ProductColor, string>>>>; // Mockups por categoría + color
  drawingArt?: string; // Dibujo puro de autor
  defaultGarment: GarmentType;
  availableGarments: GarmentType[];
  garmentOptions?: Partial<Record<GarmentType, GarmentVariantOption>>;
  mainCategory: MainCategory;
  isFeatured?: boolean;
  hasCleanPhoto: boolean; // Indica si la foto original viene sin collage de fichas abajo
}

export function buildReferenceGarmentOptions(
  garments: GarmentType[]
): Partial<Record<GarmentType, GarmentVariantOption>> {
  const options: Partial<Record<GarmentType, GarmentVariantOption>> = {};
  for (const g of garments) {
    const cfg = GARMENTS[g];
    if (!cfg) continue;
    const sizesByColor: Partial<Record<ProductColor, string[]>> = {};
    for (const color of cfg.availableColors) {
      sizesByColor[color] = [...cfg.availableSizes];
    }
    options[g] = {
      garment: g,
      price: cfg.price,
      availableColors: [...cfg.availableColors],
      sizesByColor,
    };
  }
  return options;
}

export function getDesignGarmentOption(
  product: DesignProduct,
  garment: GarmentType
): GarmentVariantOption | null {
  if (product.garmentOptions && product.garmentOptions[garment]) {
    return product.garmentOptions[garment]!;
  }
  if (!product.availableGarments.includes(garment)) {
    return null;
  }
  const cfg = GARMENTS[garment];
  if (!cfg) return null;
  const sizesByColor: Partial<Record<ProductColor, string[]>> = {};
  for (const c of cfg.availableColors) {
    sizesByColor[c] = [...cfg.availableSizes];
  }
  return {
    garment,
    price: cfg.price,
    availableColors: [...cfg.availableColors],
    sizesByColor,
  };
}

export function getDesignMinPrice(product: DesignProduct): number {
  const prices: number[] = [];
  for (const g of product.availableGarments) {
    const opt = getDesignGarmentOption(product, g);
    if (opt && Number.isFinite(opt.price)) {
      prices.push(opt.price);
    }
  }
  return prices.length > 0 ? Math.min(...prices) : GARMENTS['camiseta-clasica'].price;
}

export const DESIGNS: DesignProduct[] = [
  {
    id: 'des-01',
    slug: 'ojo-del-tiempo',
    title: 'Ojo del Tiempo',
    subtitle: 'Reloj analógico distorsionado',
    description: 'Ilustración icónica del ojo enrojecido con un reloj analógico interno marcando horas caóticas. Estampado de alta definición con detalles en rojo carmesí.',
    phrase: 'EN LA DIRTORSION TAMBIEN HAY HERMOSURA',
    frontBackMockup: '/images/cata_ia/ojo-tee-negro.png',
    colorVariants: {
      negro: '/images/cata_ia/ojo-tee-negro.png',
      beige: '/images/cata_ia/ojo-tee-beige.jpeg'
    },
    drawingArt: '/images/drawings/image41.png',
    defaultGarment: 'camiseta-oversize',
    availableGarments: ['camiseta-clasica', 'camiseta-oversize', 'hoodie-clasico', 'hoodie-oversize'],
    mainCategory: 'camisetas',
    isFeatured: true,
    hasCleanPhoto: true
  },
  {
    id: 'des-02',
    slug: 'el-cuervo',
    title: 'El Cuervo Sangrante',
    subtitle: 'Pájaro espectral sobre alambre de púas',
    description: 'Silueta de cuervo en blanco y negro posado sobre alambre de espinas con goteo carmesí. Estrella frontal y firma de autor en la espalda.',
    phrase: 'EN LA DIRTORSION TAMBIEN HAY HERMOSURA',
    frontBackMockup: '/images/cata_ia/cuervo-hoodie-negro.png',
    colorVariants: {
      negro: '/images/cata_ia/cuervo-hoodie-negro.png',
      beige: '/images/cata_ia/cuervo-tee-beige.jpeg'
    },
    garmentColorVariants: {
      camisetas: {
        negro: '/images/cata_ia/cuervo-tee-negro.png',
        beige: '/images/cata_ia/cuervo-tee-beige.jpeg'
      },
      hoodies: {
        negro: '/images/cata_ia/cuervo-hoodie-negro.png'
      }
    },
    drawingArt: '/images/catalog/image8.png',
    defaultGarment: 'hoodie-clasico',
    availableGarments: ['camiseta-clasica', 'camiseta-oversize', 'hoodie-clasico', 'hoodie-oversize'],
    mainCategory: 'hoodies',
    isFeatured: true,
    hasCleanPhoto: true
  },
  {
    id: 'des-03',
    slug: 'bufon-diabolico',
    title: 'Bufón Diabólico',
    subtitle: 'Sonrisa coronada',
    description: 'Máscara expresionista de bufón con corona quebrada, ojo botón en rojo y fauces sangrantes con trazos viscerales.',
    phrase: 'EN LA DIRTORSION TAMBIEN HAY HERMOSURA',
    frontBackMockup: '/images/cata_ia/bufon-tee-negro.png',
    colorVariants: {
      negro: '/images/cata_ia/bufon-tee-negro.png',
      beige: '/images/cata_ia/bufon-tee-beige.jpeg'
    },
    defaultGarment: 'camiseta-clasica',
    availableGarments: ['camiseta-clasica', 'camiseta-oversize', 'hoodie-clasico', 'hoodie-oversize'],
    mainCategory: 'camisetas',
    isFeatured: true,
    hasCleanPhoto: true
  },
  {
    id: 'des-04',
    slug: 'arbol-de-la-muerte',
    title: 'Árbol de la Muerte',
    subtitle: 'Ramas góticas y tumba R.I.P.',
    description: 'Árbol colosal de ramaje espinoso rojo y blanco que brota de un tronco funerario con una lápida en su corteza.',
    phrase: 'EN LA DIRTORSION TAMBIEN HAY HERMOSURA',
    frontBackMockup: '/images/cata_ia/arbol-tee-negro.png',
    colorVariants: {
      negro: '/images/cata_ia/arbol-tee-negro.png'
    },
    defaultGarment: 'camiseta-clasica',
    availableGarments: ['camiseta-clasica', 'camiseta-oversize', 'hoodie-clasico', 'hoodie-oversize'],
    mainCategory: 'camisetas',
    hasCleanPhoto: true
  },
  {
    id: 'des-05',
    slug: 'ciudad-nocturna',
    title: 'Ciudad Nocturna',
    subtitle: 'Lluvia carmesí bajo la luna',
    description: 'Perspectiva arquitectónica urbana con edificios solitarios, luna menguante y lluvia enmarcada en una ventana distorsionada.',
    phrase: 'EN LA DIRTORSION TAMBIEN HAY HERMOSURA',
    frontBackMockup: '/images/cata_ia/ciudad-hoodie-negro.png',
    colorVariants: {
      negro: '/images/cata_ia/ciudad-hoodie-negro.png',
      blanco: '/images/cata_ia/ciudad-tee-blanco.png'
    },
    garmentColorVariants: {
      hoodies: {
        negro: '/images/cata_ia/ciudad-hoodie-negro.png'
      },
      camisetas: {
        blanco: '/images/cata_ia/ciudad-tee-blanco.png'
      }
    },
    defaultGarment: 'hoodie-clasico',
    availableGarments: ['camiseta-clasica', 'camiseta-oversize', 'hoodie-clasico', 'hoodie-oversize'],
    mainCategory: 'hoodies',
    isFeatured: true,
    hasCleanPhoto: true
  },
  {
    id: 'des-06',
    slug: 'alas-caidas',
    title: 'Alas Caídas',
    subtitle: 'Alas de gárgola con crucifijo',
    description: 'Dorsal impactante con dos alas demoníacas emplumadas de piedra y cruces rojas incrustadas.',
    phrase: 'EN LA DIRTORSION TAMBIEN HAY HERMOSURA',
    frontBackMockup: '/images/cata_ia/alas-hoodie-negro.png',
    colorVariants: {
      negro: '/images/cata_ia/alas-hoodie-negro.png',
      beige: '/images/cata_ia/alas-hoodie-beige.jpeg'
    },
    defaultGarment: 'hoodie-clasico',
    availableGarments: ['camiseta-clasica', 'camiseta-oversize', 'hoodie-clasico', 'hoodie-oversize'],
    mainCategory: 'hoodies',
    hasCleanPhoto: true
  },
  {
    id: 'des-07',
    slug: 'corazones-rotos',
    title: 'Corazones Rotos',
    subtitle: 'Siluetas de soledad colectiva',
    description: 'Corazón despedazado y remendado con hilo quirúrgico suspendido sobre un grupo de figuras humanas con cicatrices.',
    phrase: 'EN LA DIRTORSION TAMBIEN HAY HERMOSURA',
    frontBackMockup: '/images/cata_ia/corazones-hoodie-negro.png',
    colorVariants: {
      negro: '/images/cata_ia/corazones-hoodie-negro.png'
    },
    defaultGarment: 'hoodie-oversize',
    availableGarments: ['camiseta-clasica', 'camiseta-oversize', 'hoodie-clasico', 'hoodie-oversize'],
    mainCategory: 'hoodies',
    hasCleanPhoto: true
  },
  {
    id: 'des-08',
    slug: 'unicornio-distorsionado',
    title: 'Dark Unicorn',
    subtitle: 'Unicornio maldito y manzana roja',
    description: 'Cabeza de unicornio tétrico con cuerno afilado sangrante, manzana mordida y doble contorno expresivo.',
    phrase: 'EN LA DIRTORSION TAMBIEN HAY HERMOSURA',
    frontBackMockup: '/images/cata_ia/unicornio-hoodie-negro.png',
    colorVariants: {
      negro: '/images/cata_ia/unicornio-hoodie-negro.png'
    },
    defaultGarment: 'hoodie-oversize',
    availableGarments: ['camiseta-clasica', 'camiseta-oversize', 'hoodie-clasico', 'hoodie-oversize'],
    mainCategory: 'hoodies',
    hasCleanPhoto: true
  },
  {
    id: 'des-09',
    slug: 'gato-distorsionado',
    title: 'Gato Cicatriz',
    subtitle: 'Mirada asimétrica y cascabel',
    description: 'Felino con ojos de trazo dispar, cola sangrante y collar de cascabel en estilo garabato expresionista callejero.',
    phrase: 'EN LA DIRTORSION TAMBIEN HAY HERMOSURA',
    frontBackMockup: '/images/cata_ia/gato-tee-negro.png',
    colorVariants: {
      negro: '/images/cata_ia/gato-tee-negro.png',
      beige: '/images/cata_ia/gato-tee-beige.png'
    },
    defaultGarment: 'camiseta-clasica',
    availableGarments: ['camiseta-clasica', 'camiseta-oversize', 'hoodie-clasico', 'hoodie-oversize'],
    mainCategory: 'camisetas',
    isFeatured: true,
    hasCleanPhoto: true
  },
  {
    id: 'des-10',
    slug: 'anzuelo-calavera',
    title: 'Anzuelo y Calavera',
    subtitle: 'Trampa mortal crucificada',
    description: 'Gran anzuelo metálico coronado con una cruz que ensarta un cráneo derramando un río de sangre carmesí.',
    phrase: 'EN LA DIRTORSION TAMBIEN HAY HERMOSURA',
    frontBackMockup: '/images/cata_ia/anzuelo-tee-negro.png',
    colorVariants: {
      negro: '/images/cata_ia/anzuelo-tee-negro.png'
    },
    defaultGarment: 'camiseta-oversize',
    availableGarments: ['camiseta-clasica', 'camiseta-oversize', 'hoodie-clasico', 'hoodie-oversize'],
    mainCategory: 'camisetas',
    hasCleanPhoto: true
  },
  {
    id: 'des-11',
    slug: 'ojos-en-el-muro',
    title: 'Ojos en el Muro',
    subtitle: 'Miradas tras la pared beige',
    description: 'Pared de ladrillos en tonos arena con una grieta que revela ojos rojos observando en silencio.',
    phrase: 'EN LA DIRTORSION TAMBIEN HAY HERMOSURA',
    frontBackMockup: '/images/cata_ia/ojos-muro-tee-beige.png',
    colorVariants: {
      beige: '/images/cata_ia/ojos-muro-tee-beige.png'
    },
    defaultGarment: 'camiseta-oversize',
    availableGarments: ['camiseta-clasica', 'camiseta-oversize', 'hoodie-clasico', 'hoodie-oversize'],
    mainCategory: 'camisetas',
    isFeatured: true,
    hasCleanPhoto: true
  },
  {
    id: 'des-12',
    slug: 'el-tormento',
    title: 'El Tormento',
    subtitle: 'El cepo medieval',
    description: 'Figura suspendida por cadenas en un cepo de madera con grito silenciado y sangre derramada sobre prenda arena.',
    phrase: 'EN LA DIRTORSION TAMBIEN HAY HERMOSURA',
    frontBackMockup: '/images/cata_ia/tormento-tee-beige.png',
    colorVariants: {
      beige: '/images/cata_ia/tormento-tee-beige.png'
    },
    defaultGarment: 'camiseta-oversize',
    availableGarments: ['camiseta-clasica', 'camiseta-oversize', 'hoodie-clasico', 'hoodie-oversize'],
    mainCategory: 'camisetas',
    hasCleanPhoto: true
  },
  {
    id: 'des-13',
    slug: 'manzana-apunalada',
    title: 'Manzana Apuñalada',
    subtitle: 'Cinco dagas en el fruto prohibido',
    description: 'Manzana atravesada por dagas sangrantes con trazos viscerales en rojo y negro sobre prenda arena.',
    phrase: 'EN LA DIRTORSION TAMBIEN HAY HERMOSURA',
    frontBackMockup: '/images/cata_ia/manzana-tee-beige.png',
    colorVariants: {
      beige: '/images/cata_ia/manzana-tee-beige.png'
    },
    defaultGarment: 'camiseta-oversize',
    availableGarments: ['camiseta-clasica', 'camiseta-oversize', 'hoodie-clasico', 'hoodie-oversize'],
    mainCategory: 'camisetas',
    hasCleanPhoto: true
  },
  {
    id: 'des-14',
    slug: 'guitarra-distorsionada',
    title: 'Guitarra Distorsionada',
    subtitle: 'Metal riff cyberpunk',
    description: 'Guitarra eléctrica de formas afiladas y pentagrama rojo estampada con maestría en prenda oversize.',
    phrase: 'EN LA DIRTORSION TAMBIEN HAY HERMOSURA',
    frontBackMockup: '/images/cata_ia/guitarra-hoodie-negro.png',
    colorVariants: {
      negro: '/images/cata_ia/guitarra-hoodie-negro.png',
      beige: '/images/cata_ia/guitarra-hoodie-beige.png'
    },
    defaultGarment: 'hoodie-oversize',
    availableGarments: ['camiseta-clasica', 'camiseta-oversize', 'hoodie-clasico', 'hoodie-oversize'],
    mainCategory: 'hoodies',
    hasCleanPhoto: true
  },
  {
    id: 'des-15',
    slug: 'la-habitacion',
    title: 'La Habitación Distorsionada',
    subtitle: 'El gabinete de enigmas',
    description: 'Composición surrealista con estanterías, pequeñas criaturas espectrales, corazones y una figura central.',
    phrase: 'EN LA DIRTORSION TAMBIEN HAY HERMOSURA',
    frontBackMockup: '/images/cata_ia/habitacion-hoodie-negro.png',
    colorVariants: {
      negro: '/images/cata_ia/habitacion-hoodie-negro.png',
      beige: '/images/cata_ia/habitacion-hoodie-beige.png'
    },
    defaultGarment: 'hoodie-clasico',
    availableGarments: ['camiseta-clasica', 'camiseta-oversize', 'hoodie-clasico', 'hoodie-oversize'],
    mainCategory: 'hoodies',
    hasCleanPhoto: true
  },
  {
    id: 'des-16',
    slug: 'mandibula-sangrante',
    title: 'Mandíbula de la Anomalía',
    subtitle: 'Fauces circulares de pesadilla',
    description: 'Boca circular voraz armada con colmillos triangulares afilados y goteo continuo de sangre.',
    phrase: 'EN LA DIRTORSION TAMBIEN HAY HERMOSURA',
    frontBackMockup: '/images/cata_ia/mandibula-hoodie-beige.png',
    colorVariants: {
      beige: '/images/cata_ia/mandibula-hoodie-beige.png'
    },
    defaultGarment: 'hoodie-oversize',
    availableGarments: ['camiseta-clasica', 'camiseta-oversize', 'hoodie-clasico', 'hoodie-oversize'],
    mainCategory: 'hoodies',
    hasCleanPhoto: true
  },
  {
    id: 'des-17',
    slug: 'el-prisionero',
    title: 'El Prisionero',
    subtitle: 'Doblando los barrotes',
    description: 'Entidad de color rojo intenso forzando las rejas de su celda con ojos hipnóticos. Mockup exclusivo sobre prenda blanca.',
    phrase: 'EN LA DIRTORSION TAMBIEN HAY HERMOSURA',
    frontBackMockup: '/images/cata_ia/prisionero-hoodie-blanco.png',
    colorVariants: {
      blanco: '/images/cata_ia/prisionero-hoodie-blanco.png'
    },
    defaultGarment: 'hoodie-clasico',
    availableGarments: ['camiseta-clasica', 'camiseta-oversize', 'hoodie-clasico', 'hoodie-oversize'],
    mainCategory: 'hoodies',
    hasCleanPhoto: true
  },
  {
    id: 'des-18',
    slug: 'espacio-roto',
    title: 'Todo lo Roto Brilla',
    subtitle: 'Astronautas y cohete cósmico',
    description: 'Nave espacial de aristas geométricas con luna crateriforme y dos astronautas en gravedad cero. Trazos blancos y morados.',
    phrase: 'TODO LO ROTO A SU MANERA BRILLA',
    frontBackMockup: '/images/cata_ia/espacio-tee-negro.png',
    colorVariants: {
      negro: '/images/cata_ia/espacio-tee-negro.png',
      beige: '/images/cata_ia/espacio-tee-beige.jpeg'
    },
    defaultGarment: 'camiseta-oversize',
    availableGarments: ['camiseta-clasica', 'camiseta-oversize', 'hoodie-clasico', 'hoodie-oversize'],
    mainCategory: 'camisetas',
    hasCleanPhoto: true
  },
  {
    id: 'des-19',
    slug: 'la-fabrica',
    title: 'La Fábrica de Arte',
    subtitle: 'Sueña, Crea, Distorsiona',
    description: 'Fábrica urbana con chimeneas humeantes, nubes etéreas y aves en vuelo. El lema creativo de DISTORTDRAW.',
    phrase: 'SUEÑA, CREA, DISTORSIONA',
    frontBackMockup: '/images/cata_ia/fabrica-tee-negro.png',
    colorVariants: {
      negro: '/images/cata_ia/fabrica-tee-negro.png'
    },
    defaultGarment: 'camiseta-oversize',
    availableGarments: ['camiseta-clasica', 'camiseta-oversize', 'hoodie-clasico', 'hoodie-oversize'],
    mainCategory: 'camisetas',
    hasCleanPhoto: true
  }
];

export function getAllDesigns(): DesignProduct[] {
  return DESIGNS;
}

export function getDesignBySlug(slug: string): DesignProduct | undefined {
  return DESIGNS.find((d) => d.slug === slug);
}

export function getFeaturedDesigns(): DesignProduct[] {
  return DESIGNS.filter((d) => d.isFeatured);
}

export function getDesignsByGarment(garment: GarmentType): DesignProduct[] {
  return DESIGNS.filter((d) => d.availableGarments.includes(garment));
}

export function getDesignsByMainCategory(category: MainCategory): DesignProduct[] {
  return DESIGNS.filter((d) => d.mainCategory === category);
}
