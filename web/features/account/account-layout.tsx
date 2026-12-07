import type { ReactNode } from 'react';
import Link from 'next/link';
import { Container } from '@/components/layout/container';
import styles from './account.module.css';
export function AccountLayout({ title, children }: { title: string; children: ReactNode }) {
    return <main className={styles.main}><Container>
        <nav className={styles.navigation} aria-label="Account navigation">
            <Link href="/">Store</Link><Link href="/account">My profile</Link>
            <Link href="/orders">My orders</Link><Link href="/wishlists">Wishlists</Link>
        </nav>
        <h1 className={styles.heading}>{title}</h1>{children}
    </Container></main>;
}
