import type { Metadata } from 'next';
import './globals.css';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import RouteChrome from '@/components/RouteChrome';
import { CartProvider } from '@/components/CartContext';
import CartDrawer from '@/components/CartDrawer';

export const metadata: Metadata = {
  title: 'DISTORTDRAW STUDIO | Streetwear Ecuatoriano de Autor',
  description: 'EN LA DISTORSIÓN TAMBIÉN HAY BELLEZA. Marca ecuatoriana de streetwear basada en ilustraciones originales. Camisetas y hoodies confeccionados bajo pedido.',
  keywords: ['streetwear', 'ecuador', 'distortdraw', 'camisetas', 'hoodies', 'diseño original', 'quito'],
  authors: [{ name: 'DISTORTDRAW' }],
  robots: {
    index: true,
    follow: true
  }
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es" suppressHydrationWarning data-type="product">
      <head>
        <link rel="preload" href="/fonts/anton-latin.ttf" as="font" type="font/ttf" crossOrigin="anonymous" />
        <meta name="referrer" content="no-referrer" />
        <meta name="page-type" content="product" />
        <meta name="site-kind" content="other" />
        <meta name="theme-color" content="#0a0a0a" suppressHydrationWarning />
        <meta name="color-scheme" content="light dark" suppressHydrationWarning />
        <script dangerouslySetInnerHTML={{ __html: `
          (() => {
            const admin = /^\\/admin(?:\\/|$)/.test(location.pathname);
            let saved;
            try { saved = localStorage.getItem('dd-theme'); } catch {}
            const scheme = admin ? 'dark' : saved === 'light' || saved === 'dark' ? saved : 'light dark';
            const light = scheme === 'light' || (scheme === 'light dark' && matchMedia('(prefers-color-scheme: light)').matches);
            document.documentElement.dataset.theme = light ? 'light' : 'dark';
            document.querySelector('meta[name="color-scheme"]').content = scheme;
            document.querySelector('meta[name="theme-color"]').content = light ? '#f6f5f1' : '#0a0a0a';
          })();
        ` }} />
      </head>
      <body className="min-h-screen flex flex-col bg-background text-foreground selection:bg-distort-red selection:text-white">
        <CartProvider>
          <RouteChrome header={<Navbar />} footer={<Footer />}>
            {children}
          </RouteChrome>
          <CartDrawer />
        </CartProvider>
      </body>
    </html>
  );
}

