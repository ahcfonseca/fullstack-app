import { Container } from '@/components/layout/container';
import { LoginForm } from '@/features/auth/login-form';
import type { Metadata } from 'next';
import Link from 'next/link';
import styles from './page.module.css';

export const metadata: Metadata = {
    title: 'Sign in — Techstore',
};

export default function LoginPage() {
    return (
        <main className={styles.main}>
            <Container>
                <div className={styles.panel}>
                    <Link href="/" className={styles.back}>
                        Back to store
                    </Link>

                    <h1 className={styles.title}>Welcome back.</h1>
                    <p className={styles.description}>
                        Sign in to your Techstore account.
                    </p>

                    <LoginForm />
                    <p className={styles.description}>
                        Don&apos;t have an account?{' '}
                        <Link href="/register">Create account ↗</Link>
                    </p>
                </div>
            </Container>
        </main>
    );
}
