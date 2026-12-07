import type { Metadata } from 'next';
import Link from 'next/link';
import { AccountLayout } from '@/features/account/account-layout';
import { WishlistForm } from '@/features/wishlists/wishlist-form';
import { getWishlists } from '@/lib/api/wishlists';
import styles from '@/features/account/account.module.css';
export const metadata: Metadata = { title: 'Wishlists — Techstore', robots: { index: false, follow: false } };
export default async function WishlistsPage() {
    const lists = await getWishlists();
    return <AccountLayout title="Wishlists">
        <WishlistForm operation="create" />
        {!lists.length && <p>You have no wishlists yet.</p>}
        <ul className={styles.list}>{lists.map((list) => <li className={styles.card} key={list.id}>
            <h2><Link className={styles.link} href={`/wishlists/${list.id}`}>{list.name} ↗</Link></h2>
            <WishlistForm operation="delete" id={list.id} />
        </li>)}</ul>
    </AccountLayout>;
}
