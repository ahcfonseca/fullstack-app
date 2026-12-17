import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { getCurrentUser } from '@/lib/api/user';
import { Suspense } from 'react';
import { Container } from '@/components/layout/container';
import { AccountStatus } from '@/features/auth/account-status';
import { CartContent } from '@/features/cart/cart-content';
import { CheckoutForm } from '@/features/checkout/checkout-form';
import styles from './page.module.css';

export const metadata: Metadata = {
  title: 'Checkout — Techstore',
  robots: { index: false, follow: false },
};

async function CheckoutSignIn() {
  await connection();
  const user = await getCurrentUser().catch(() => undefined);
  if (user !== null) return null;

  return <Link href="/login" className={styles.signIn}>Sign in to your account</Link>;
}

export default function CheckoutPage() {
  return (
    <>
      <header className={styles.header}>
        <Container className={styles.headerContent}>
          <Link href="/" className={styles.brand} aria-label="Techstore home">
            <strong>tech</strong><span>store</span>
          </Link>
          <Suspense fallback={<span role="status">Loading account...</span>}>
            <AccountStatus />
          </Suspense>
        </Container>
      </header>
      <main className={styles.main}>
        <Container>
          <Link href="/#products" className={styles.back}>Continue shopping</Link>
          <p className={styles.eyebrow}>YOUR NEXT EVERYDAY</p>
          <h1 className={styles.title}>Checkout.</h1>
          <p className={styles.description}>Review your bag and confirm your order.</p>
          <div className={styles.columns}>
            <section className={styles.panel} aria-labelledby="bag-title">
              <h2 id="bag-title" className={styles.panelTitle}>Your bag</h2>
              <CartContent />
            </section>
            <section className={styles.confirmPanel} aria-labelledby="confirm-title">
              <h2 id="confirm-title" className={styles.panelTitle}>Place your order</h2>
              <p className={styles.note}>
                Prices and availability are confirmed when your order is placed.
              </p>
              <CheckoutForm />
              <Suspense fallback={null}>
                <CheckoutSignIn />
              </Suspense>
            </section>
          </div>
        </Container>
      </main>
    </>
  );
}
