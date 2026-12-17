'use client';

import { Container } from '@/components/layout/container';
import { Button } from '@/components/ui/button';
import styles from './page.module.css';

export default function OrdersError({
    retry,
}: {
    error: Error & { digest?: string };
    retry: () => void;
}) {
    return (
        <main id="main-content" className={styles.main}>
            <Container>
                <h1 className={styles.title}>
                    Unable to load your orders.
                </h1>
                <p>Please try again in a moment.</p>
                <div className={styles.pagination}>
                    <Button type="button" onClick={() => retry()}>
                        Try again
                    </Button>
                </div>
            </Container>
        </main>
    );
}