import { Container } from '@/components/layout/container';
import styles from './page.module.css';

export default function OrdersLoading() {
    return (
        <main className={styles.main}>
            <Container>
                <h1 className={styles.title}>My orders</h1>
                <p role="status">Loading your orders...</p>
            </Container>
        </main>
    );
}