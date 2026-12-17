import { Container } from '@/components/layout/container';
import { Pagination } from '@/components/ui/pagination';
import { getCustomerOrders } from '@/lib/api/orders';
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import styles from './page.module.css';

type OrdersPageProps = {
    searchParams: Promise<{ page?: string }>;
};

export const metadata: Metadata = {
    title: 'My orders — Techstore',
    robots: { index: false, follow: false },
};

const currencyFormatter = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
});

const dateFormatter = new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeZone: 'UTC',
});

export default async function OrdersPage({
    searchParams,
}: OrdersPageProps) {
    const { page: pageText } = await searchParams;
    const parsedPage = Number(pageText ?? '1');
    const limit = 20;
    const maxOffset = 2147483647;
    const maxPage = Math.floor(maxOffset / limit) + 1;

    const page =
        Number.isSafeInteger(parsedPage) &&
            parsedPage >= 1 &&
            parsedPage <= maxPage
            ? parsedPage
            : 1;

    const offset = (page - 1) * limit;

    const cookieStore = await cookies();
    const token = cookieStore.get('session')?.value;

    if (!token) {
        redirect('/login');
    }

    const result = await getCustomerOrders(token, limit, offset);

    if (result.status === 'unauthenticated') {
        redirect('/login');
    }

    return (
        <main id="main-content" className={styles.main}>
            <Container>
                <Link href="/" className={styles.back}>Continue shopping</Link>
                <h1 className={styles.title}>My orders</h1>

                {result.items.length === 0 ? (
                    <p>You have no orders yet.</p>
                ) : (
                    <ul className={styles.list}>
                        {result.items.map((order) => (
                            <li key={order.id} className={styles.order}>
                                <h2>Order #{order.id}</h2>
                                <p className={styles.badge} data-status={order.orderStatus}>Order status: {order.orderStatus === 'cancelled' ? 'Cancelled' : order.orderStatus === 'expired' ? 'Expired' : 'Placed'}</p>
                                <p>
                                    Placed on{' '}
                                    <time dateTime={order.createdAt}>
                                        {dateFormatter.format(new Date(order.createdAt))}
                                    </time>
                                </p>
                                <p className={styles.amount}>{currencyFormatter.format(order.totalCents / 100)}</p>
                                <p>
                                    Payment:{' '}
                                    {order.paymentStatus === 'paid' ? 'Paid' : 'Pending'}
                                </p>
                                <Link
                                    href={`/orders/${order.id}`}
                                    className={styles.back}
                                >
                                    View order ↗
                                </Link>
                            </li>
                        ))}
                    </ul>
                )}
                <Pagination currentPage={page} label="Order history pagination"
                    previousHref={page > 1 ? `/orders?page=${page - 1}` : undefined}
                    nextHref={result.hasMore && page < maxPage ? `/orders?page=${page + 1}` : undefined} />
            </Container>
        </main>
    );
}
