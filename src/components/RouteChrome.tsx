'use client';

import { usePathname } from 'next/navigation';
import { useState, type ReactNode } from 'react';

interface RouteChromeProps {
  children: ReactNode;
  header: ReactNode;
  footer: ReactNode;
}

export default function RouteChrome({ children, header, footer }: RouteChromeProps) {
  const pathname = usePathname();
  const isAdminRoute = pathname === '/admin' || pathname.startsWith('/admin/');
  // Full intro on document entry, brief print accent on internal returns home.
  const [entryPath, setEntryPath] = useState<string | null>(pathname);
  if (entryPath && entryPath !== pathname) setEntryPath(null);

  return (
    <div id="app-shell" className="flex flex-1 flex-col">
      <a className="skip-link" href="#main-content">Saltar al contenido</a>
      {(pathname === '/' || entryPath === pathname) && (
        <div key={pathname} className={entryPath ? 'studio-intro' : 'studio-return'} aria-hidden="true">
          <div className="studio-intro__print">
            <div className="studio-intro__mask">
              <span>DISTORTDRAW<b>.</b></span>
            </div>
            <div className="studio-intro__label">STUDIO</div>
          </div>
        </div>
      )}
      {!isAdminRoute && header}
      <main id="main-content" tabIndex={-1} className="flex-1">{children}</main>
      {!isAdminRoute && footer}
    </div>
  );
}
