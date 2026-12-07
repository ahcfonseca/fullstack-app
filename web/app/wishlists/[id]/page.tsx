import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AccountLayout } from '@/features/account/account-layout';
import { WishlistForm } from '@/features/wishlists/wishlist-form';
import { getWishlist } from '@/lib/api/wishlists';
import { getProducts } from '@/lib/api/product';
import styles from '@/features/account/account.module.css';
export default async function WishlistPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ q?: string }> }) {
    const id = Number((await params).id);
    if (!Number.isInteger(id) || id < 1 || id > 2147483647) notFound();
    const list = await getWishlist(id);
    if (!list) notFound();
    const query = (await searchParams).q ?? '';
    const products = await getProducts(query);
    return <AccountLayout title={list.name}>
        <Link className={styles.link} href="/wishlists">Back to wishlists</Link>
        <form className={styles.form} method="get"><label>Find products<input type="search" name="q" defaultValue={query} /></label><button type="submit">Search products</button></form>
        <WishlistForm operation="add" id={id} products={products.items} />
        {!list.items.length && <p>This wishlist is empty.</p>}
        <ul className={styles.list}>{list.items.map((product) => <li className={styles.card} key={product.id}>
            <h2>{product.name}</h2>
            <p>{new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(product.priceCents / 100)}</p>
            {!product.active && <p>Currently unavailable.</p>}
            <WishlistForm operation="remove" id={id} productId={product.id} />
        </li>)}</ul>
    </AccountLayout>;
}
