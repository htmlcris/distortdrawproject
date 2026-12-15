'use client';

import { useEffect, useRef, useState } from 'react';
import Link from './NavigationLink';
import { usePathname } from 'next/navigation';
import { Menu, X, ShoppingBag, User, ArrowUpRight, Sun, Moon } from 'lucide-react';
import { useCart } from './CartContext';

const links = [
  ['/catalogo', 'Catálogo'],
  ['/nosotros', 'El estudio'], ['/rastreo', 'Rastreo'], ['/cuenta', 'Mi cuenta'],
];

function systemTheme() {
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

function applyTheme(preference: string | null) {
  const override = preference === 'light' || preference === 'dark' ? preference : null;
  const theme = override ?? systemTheme();
  document.documentElement.dataset.theme = theme;
  const scheme = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  const color = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (scheme) scheme.content = override ?? 'light dark';
  if (color) color.content = theme === 'light' ? '#f6f5f1' : '#0a0a0a';
}

export default function Navbar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const { totalItems, openDrawer, drawerOpen } = useCart();
  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: light)');
    const onSystemChange = () => {
      if (document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')?.content === 'light dark') {
        applyTheme(null);
      }
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === 'dd-theme' || event.key === null) applyTheme(event.newValue);
    };
    try { applyTheme(localStorage.getItem('dd-theme')); } catch { onSystemChange(); }
    media.addEventListener('change', onSystemChange);
    window.addEventListener('storage', onStorage);
    return () => {
      media.removeEventListener('change', onSystemChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  function switchTheme() {
    const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    const override = next === systemTheme() ? null : next;
    applyTheme(override);
    try {
      if (override) localStorage.setItem('dd-theme', override);
      else localStorage.removeItem('dd-theme');
    } catch { /* Solo esta visita */ }
  }

  function navigation(mobile: boolean) {
    return links.map(([href, label]) => !mobile && href === '/cuenta' ? null : (
      <Link key={href} href={href} className={mobile ? undefined : 'desktop-nav__link'}
        aria-current={pathname === href ? 'page' : undefined}
        onClick={() => { if (pathname === href) setOpen(false); }}>
        {label}{mobile && <ArrowUpRight aria-hidden size={20} />}
      </Link>
    ));
  }

  return (
    <header className="site-header" onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }} onKeyDown={event => {
      if (open && event.key === 'Escape') { setOpen(false); toggle.current?.focus(); }
    }}>
      <div className="site-header__inner">
        <Link href="/" className="brand-lockup" aria-label="DISTORTDRAW Studio, inicio" onClick={() => setOpen(false)}>
          DISTORTDRAW<span aria-hidden>.</span>
        </Link>
        <nav className="desktop-nav" aria-label="Navegación principal">{navigation(false)}</nav>
        <div className="site-header__actions">
          <Link href="/cuenta" className="header-icon-link" aria-label="Mi cuenta"><User aria-hidden size={20} /></Link>
          <button type="button" className="header-cart" onClick={() => { setOpen(false); openDrawer(); }}
            aria-haspopup="dialog" aria-expanded={drawerOpen}
            aria-label={`Abrir carrito, ${totalItems} ${totalItems === 1 ? 'prenda' : 'prendas'}`}>
            <ShoppingBag aria-hidden size={19} /><span>Carrito</span>
            {totalItems > 0 && <span className="header-cart__count">{totalItems}</span>}
          </button>
          <button className="theme-toggle" type="button" onClick={switchTheme}>
            <span className="to-light"><Sun aria-hidden size={20} /><span className="sr-only">Activar modo claro</span></span>
            <span className="to-dark"><Moon aria-hidden size={19} /><span className="sr-only">Activar modo oscuro</span></span>
          </button>
          <button ref={toggle} type="button" onClick={() => setOpen(!open)} className="mobile-menu-toggle"
            aria-label={open ? 'Cerrar menú' : 'Abrir menú'} aria-expanded={open} aria-controls={open ? 'mobile-navigation' : undefined}>
            {open ? <X aria-hidden /> : <Menu aria-hidden />}
          </button>
        </div>
      </div>
      {open && <nav className="mobile-nav" id="mobile-navigation" aria-label="Navegación móvil">{navigation(true)}</nav>}
    </header>
  );
}

