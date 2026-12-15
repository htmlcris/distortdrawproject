import type { ReactNode } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import styles from './AccountFrame.module.css';

export default function AccountFrame({ title, intro, back, children }: {
  title: string;
  intro: string;
  back?: 'store' | 'login';
  children: ReactNode;
}) {
  return (
    <section className={styles.stage} aria-labelledby="account-title">
      <div className={styles.panel}>
        {back && (
          <Link className={styles.back} href={back === 'login' ? '/cuenta/login' : '/'}>
            <ArrowLeft size={16} aria-hidden="true" />
            {back === 'login' ? 'Volver a iniciar sesión' : 'Volver a la tienda'}
          </Link>
        )}
        <h1 id="account-title">
          {title}<span aria-hidden="true">.</span>
        </h1>
        <p className={styles.intro}>{intro}</p>
        {children}
      </div>
    </section>
  );
}
