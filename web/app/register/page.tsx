import { Container } from '@/components/layout/container';
import { RegisterForm } from '@/features/auth/register-form';
import type { Metadata } from 'next';
import Link from 'next/link';
import styles from '../login/page.module.css';

export const metadata: Metadata = {
    title: 'Create account — Techstore',
};

export default function RegisterPage() {
    return (
        <main className={styles.main}>
            <Container>
                <div className={styles.panel}>
                    <Link href="/" className={styles.back}>
                        Back to store
                    </Link>

                    <h1 className={styles.title}>Create your account.</h1>
                    <p className={styles.description}>
                        Register to shop and track your orders.
                    </p>

                    <RegisterForm />

                    <p className={styles.description}>
                        Already have an account?{' '}
                        <Link href="/login">Sign in ↗</Link>
                    </p>
                </div>
            </Container>
        </main>
    );
}