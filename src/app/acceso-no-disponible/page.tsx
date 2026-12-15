import Link from 'next/link';

export const metadata = { title: 'Acceso no disponible', robots: { index: false } };

export default function AccessUnavailable() {
  return (
    <section className="mx-auto max-w-xl px-5 py-24 space-y-6">
      <h1 className="text-4xl font-bold">El acceso a cuentas no está disponible</h1>
      <p className="text-[var(--text-secondary)]">
        Inténtalo más tarde. Puedes seguir explorando el catálogo sin iniciar sesión.
      </p>
      <Link href="/catalogo" className="button button--primary">Volver al catálogo</Link>
    </section>
  );
}
