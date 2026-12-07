import { Container } from '@/components/layout/container';
import { getCurrentUser } from '@/lib/api/user';
import Link from 'next/link';
import { getAdminProducts } from '@/lib/api/admin-products';
import { ProductForm, StockForm } from '@/features/admin/product-form';
import styles from '@/features/account/account.module.css';
import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';

export const metadata: Metadata = {
    title: 'Product administration — Techstore',
    robots: { index: false, follow: false },
};

export default async function AdminProductsPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
    const user = await getCurrentUser();

    if (!user) {
        redirect('/login');
    }

    if (user.role !== 'admin') {
        notFound();
    }

    const parsedPage = Number((await searchParams).page ?? '1');
    const page = Number.isSafeInteger(parsedPage) && parsedPage > 0 && parsedPage <= 1000000 ? parsedPage : 1;
    const result = await getAdminProducts((page - 1) * 20);
    return (
        <main className={styles.main}>
            <Container>
                <Link href="/" className={styles.link}>Back to store</Link>
                <h1 className={styles.heading}>Product administration</h1>
                <section aria-labelledby="create-product-title"><h2 id="create-product-title">New product</h2><ProductForm /></section>
                {!result.items.length && <p>No products found.</p>}
                <ul className={styles.list}>{result.items.map((product) => <li key={product.id} className={styles.card}>
                    <h2>{product.name}</h2><p>{product.sku} · Stock: {product.stock} · {product.active ? 'Active' : 'Inactive'}</p>
                    <details><summary>Edit product</summary><ProductForm product={product} /></details>
                    <details><summary>Adjust stock</summary><StockForm productId={product.id} /></details>
                </li>)}</ul>
                <nav className={styles.actions} aria-label="Product pagination">
                    {page > 1 && <Link href={`/admin/products?page=${page - 1}`}>Previous page</Link>}
                    <span>Page {page}</span>
                    {result.hasMore && page < 1000000 && <Link href={`/admin/products?page=${page + 1}`}>Next page</Link>}
                </nav>
            </Container>
        </main>
    );
}
