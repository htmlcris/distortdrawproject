import React from 'react';
import Link from '@/components/NavigationLink';
import Image from 'next/image';
import SupportedBy from '@/components/SupportedBy';
import { ArrowDownRight, ArrowRight, Truck } from 'lucide-react';

export default function HomePage() {
  return (
    <>
      <section className="home-hero" aria-labelledby="home-title" data-enter>
        <div className="home-hero__inner wrap">
          <div className="home-hero__copy">
            <h1 id="home-title">Streetwear <span>ilustrado.</span></h1>
            <p className="home-hero__lead">
              Elige una ilustración original y la estampamos en tu camiseta o hoodie. Hecho bajo pedido en Ecuador.
            </p>
            <div className="home-hero__actions">
              <Link href="/catalogo" className="button button--primary">
                Ver catálogo <ArrowRight aria-hidden="true" size={18} />
              </Link>
              <Link href="#proceso" className="button button--text">
                Cómo comprar <ArrowDownRight aria-hidden="true" size={17} />
              </Link>
            </div>
            <div className="home-hero__details" aria-label="Detalles de compra">
              <span><Truck aria-hidden="true" /> Envíos a todo Ecuador</span>
            </div>
          </div>

          <Link href="/catalogo" className="home-hero__art" aria-label="Explorar los diseños de DISTORTDRAW">
            <Image src="/brand/logo-distortdraw.png" alt="Distortdraw" fill priority
              sizes="(max-width: 760px) 90vw, 48vw" className="object-contain" />
            <ArrowDownRight aria-hidden size={30} />
          </Link>
        </div>
      </section>

      <section id="proceso" className="home-process wrap" aria-labelledby="process-title">
        <div className="home-process__intro">
          <h2 id="process-title">De la ilustración<br />a tu puerta.</h2>
          <p>Puedes comprar sin crear una cuenta y consultar el estado de tu pedido después de la compra.</p>
          <Link href="/rastreo" className="section-heading__link">Rastrear un pedido <ArrowRight aria-hidden="true" size={16} /></Link>
        </div>
        <ol className="process-list">
          <li><span className="process-list__number">01</span><div><h3>Combina diseño y prenda</h3><p>Elige la ilustración y prueba los colores disponibles antes de seleccionar tu talla.</p></div></li>
          <li><span className="process-list__number">02</span><div><h3>La preparamos</h3><p>Confeccionamos y estampamos tu prenda en unos 7 días laborables.</p></div></li>
          <li><span className="process-list__number">03</span><div><h3>Recíbela en Ecuador</h3><p>Confirmamos el despacho y podrás consultar el avance con los datos de rastreo.</p></div></li>
        </ol>
      </section>

      <SupportedBy showDesigns />
    </>
  );
}


