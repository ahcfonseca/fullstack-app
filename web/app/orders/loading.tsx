import { Container } from '@/components/layout/container';
import { LoadingState } from '@/components/ui/skeleton';
import styles from './page.module.css';

export default function OrdersLoading() {
    return (
        <main id="main-content" className={styles.main}>
            <Container>
                <h1 className={styles.title}>My orders</h1>
                <LoadingState label="Loading your orders..." />
            </Container>
        </main>
    );
}
