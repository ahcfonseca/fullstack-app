import { Container } from '@/components/layout/container';
import { getCustomerOrder } from '@/lib/api/orders';
import { CancelOrderForm } from '@/features/orders/cancel-order-form';
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import styles from '../page.module.css';

export const metadata: Metadata = {
    title: 'Order details — Techstore',
    robots: { index: false, follow: false },
};

type OrderPageProps = {
    params: Promise<{ id: string }>;
};

const currencyFormatter = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
});

export default async function OrderPage({ params }: OrderPageProps) {
    const { id } = await params;
    const orderId = Number(id);

    if (
        !Number.isInteger(orderId) ||
        orderId < 1 ||
        orderId > 2147483647
    ) {
        notFound();
    }

    const cookieStore = await cookies();
    const token = cookieStore.get('session')?.value;

    if (!token) {
        redirect('/login');
    }

    const result = await getCustomerOrder(token, orderId);

    if (result.status === 'unauthenticated') {
        redirect('/login');
    }

    if (result.status === 'not-found') {
        notFound();
    }

    const { order } = result;

    return (
        <main className={styles.main}>
            <Container>
                <Link href="/orders" className={styles.back}>
                    Back to my orders
                </Link>

                <h1 className={styles.title}>Order #{order.id}</h1>
                <p role={order.orderStatus !== 'placed' ? 'status' : undefined}>
                    Order status: {order.orderStatus === 'cancelled' ? 'Cancelled' : order.orderStatus === 'expired' ? 'Expired' : 'Placed'}
                </p>
                {order.orderStatus === 'placed' && order.paymentStatus === 'pending' && order.reservationExpiresAt && (
                    <p>Stock reserved until{' '}
                        <time dateTime={order.reservationExpiresAt}>
                            {new Date(order.reservationExpiresAt).toLocaleString('en-US', { timeZone: 'UTC' })} UTC
                        </time>.
                    </p>
                )}
                {order.orderStatus === 'expired' && <p>The reservation expired. Its items have been returned to stock.</p>}

                <p>
                    Payment:{' '}
                    {order.paymentStatus === 'paid' ? 'Paid' : 'Pending'}
                </p>

                <ul className={styles.list}>
                    {order.items.map((item) => (
                        <li key={item.productId} className={styles.order}>
                            <h2>{item.name}</h2>
                            {item.colorName && <p>{item.colorName} ? {item.sku}</p>}

                            <p>Quantity: {item.quantity}</p>
                            <p>
                                Unit price:{' '}
                                {currencyFormatter.format(item.unitPriceCents / 100)}
                            </p>
                            <p>
                                Subtotal:{' '}
                                {currencyFormatter.format(
                                    item.unitPriceCents * item.quantity / 100,
                                )}
                            </p>
                        </li>
                    ))}
                </ul>

                <p>
                    Total: {currencyFormatter.format(order.totalCents / 100)}
                </p>
                {order.orderStatus === 'placed' && order.paymentStatus === 'pending' && (
                    <CancelOrderForm orderId={order.id} />
                )}
            </Container>
        </main>
    );
}
