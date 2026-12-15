import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import { Compass, Layers, ShieldCheck, Clock, ArrowRight } from 'lucide-react';
import SupportedBy from '@/components/SupportedBy';

export const metadata: Metadata = {
  title: '¿Qué Somos? | DISTORTDRAW STUDIO',
  description:
    'Identidad, misión, visión, filosofía y modelo de producción bajo pedido de DISTORTDRAW STUDIO. En la distorsión también hay belleza.',
};

export default function NosotrosPage() {
  return (
    <div className="space-y-20 py-12">
      {/* Encabezado */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-6">
        <div className="relative w-28 h-28 mx-auto">
          <Image
            src="/brand/logo-distortdraw.png"
            alt="DISTORTDRAW Studio Logo"
            fill
            sizes="112px"
            className="object-contain"
            priority
          />
        </div>
        <p className="text-xs font-mono uppercase tracking-[0.25em] text-distort-red-text font-bold">
          ¿QUÉ SOMOS? · DISTORTDRAW STUDIO
        </p>
        <h1 className="text-3xl sm:text-5xl font-black uppercase tracking-tight text-white leading-tight">
          En la distorsión también hay belleza
        </h1>
        <p className="text-sm sm:text-base text-gray-400 max-w-3xl mx-auto leading-relaxed font-light">
          DISTORTDRAW STUDIO es una marca ecuatoriana independiente de streetwear de autor.
          Cada prenda nace de ilustraciones originales creadas a partir del trazo crudo, el
          contraste en negro, blanco y rojo, y la expresión visual sin filtros.
        </p>
      </section>

      {/* Identidad, Misión, Visión y Filosofía */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <article className="bg-[#121212] border border-[#242424] rounded-2xl p-6 sm:p-8 space-y-3">
            <span className="text-caption font-mono uppercase tracking-widest text-distort-red-text font-bold">
              01 · Misión
            </span>
            <h2 className="text-lg font-black text-white uppercase">
              Vestir ilustración original
            </h2>
            <p className="text-xs sm:text-sm text-gray-400 leading-relaxed">
              Transformar obras gráficas originales en prendas urbanas duraderas y cómodas,
              cuidando la fidelidad de cada trazo y ofreciendo una experiencia de compra
              transparente en todo Ecuador.
            </p>
          </article>

          <article className="bg-[#121212] border border-[#242424] rounded-2xl p-6 sm:p-8 space-y-3">
            <span className="text-caption font-mono uppercase tracking-widest text-distort-red-text font-bold">
              02 · Visión
            </span>
            <h2 className="text-lg font-black text-white uppercase">
              Comunidad de arte urbano
            </h2>
            <p className="text-xs sm:text-sm text-gray-400 leading-relaxed">
              Consolidar un estudio creativo independiente donde el dibujo expresionista y el
              diseño textil convivan en colecciones auténticas, producidas con responsabilidad y
              sin sobreproducción.
            </p>
          </article>

          <article className="bg-[#121212] border border-[#242424] rounded-2xl p-6 sm:p-8 space-y-3">
            <span className="text-caption font-mono uppercase tracking-widest text-distort-red-text font-bold">
              03 · Filosofía
            </span>
            <h2 className="text-lg font-black text-white uppercase">
              Estética sin perfección artificial
            </h2>
            <p className="text-xs sm:text-sm text-gray-400 leading-relaxed">
              Creemos que lo imperfecto, lo roto y lo intenso también comunica. Por eso nuestras
              ilustraciones conservan su trazo original y nunca se alteran para encajar en moldes
              genéricos.
            </p>
          </article>
        </div>
      </section>

      {/* Modelo de producción bajo pedido */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-surface border border-[#242424] rounded-2xl p-8 sm:p-12 space-y-8">
          <div className="max-w-2xl space-y-2">
            <span className="text-caption font-mono uppercase tracking-[0.2em] text-distort-red-text font-bold">
              MODELO DE PRODUCCIÓN
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-white uppercase">
              Confección y estampado bajo pedido
            </h2>
            <p className="text-xs sm:text-sm text-gray-400 leading-relaxed">
              Trabajamos bajo demanda para evitar desperdicio textil y asegurar que cada prenda
              pase por control de calidad antes de salir a despacho.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-[#161616] border border-[#282828] rounded-xl p-5 space-y-2">
              <Layers className="w-5 h-5 text-distort-red-text" />
              <h3 className="text-sm font-bold text-white uppercase">4 siluetas independientes</h3>
              <p className="text-xs text-gray-400 leading-relaxed">
                Camiseta clásica ($25.00), Camiseta oversize ($35.00), Hoodie clásico ($44.99) y
                Hoodie oversize ($49.99), cada una con sus tallas y colores disponibles.
              </p>
            </div>

            <div className="bg-[#161616] border border-[#282828] rounded-xl p-5 space-y-2">
              <Clock className="w-5 h-5 text-distort-red-text" />
              <h3 className="text-sm font-bold text-white uppercase">Plazo estimado de 7 días hábiles</h3>
              <p className="text-xs text-gray-400 leading-relaxed">
                El tiempo de producción es una estimación inicial que comienza una vez que el pago
                por transferencia ha sido verificado manualmente.
              </p>
            </div>

            <div className="bg-[#161616] border border-[#282828] rounded-xl p-5 space-y-2">
              <ShieldCheck className="w-5 h-5 text-distort-red-text" />
              <h3 className="text-sm font-bold text-white uppercase">Privacidad y trazabilidad</h3>
              <p className="text-xs text-gray-400 leading-relaxed">
                Puedes comprar como invitado y rastrear tu pedido mediante un token privado, sin
                exponer tu cédula ni datos innecesarios.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-4 pt-2">
            <Link
              href="/catalogo"
              className="inline-flex items-center gap-2 px-6 py-3 bg-distort-red hover:bg-distort-red-hover text-white text-xs font-bold uppercase tracking-wider rounded-lg transition-colors"
            >
              <Compass className="w-4 h-4" />
              <span>Ver catálogo</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      <SupportedBy />
    </div>
  );
}
