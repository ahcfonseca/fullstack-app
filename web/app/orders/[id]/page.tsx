import Image from 'next/image';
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
        <main id="main-content" className={styles.main}>
            <Container>
                <Link href="/orders" className={styles.back}>
                    Back to my orders
                </Link>

                <h1 className={styles.title}>Order #{order.id}</h1>
                <div className={styles.columns}>
                    <section aria-labelledby="items-title" className={styles.panel}>
                        <h2 id="items-title">Order items</h2>
                        <ul className={styles.list}>
                            {order.items.map(item => (
                                <li key={item.productId} className={styles.item}>
                                    {item.imageUrl && (
                                        <Image src={item.imageUrl} alt="" width={112} height={112} className={styles.thumbnail} />
                                    )}
                                    <div className={styles.itemInfo}>
                                        <h3>{item.name}</h3>
                                        {item.colorName && <p>{item.colorName} &middot; {item.sku}</p>}
                                        <div className={styles.pricing}>
                                            <p>Quantity: {item.quantity}</p>
                                            <p>Unit price: {currencyFormatter.format(item.unitPriceCents / 100)}</p>
                                        </div>
                                    </div>
                                    <p className={styles.amount}>Subtotal: {currencyFormatter.format(item.unitPriceCents * item.quantity / 100)}</p>
                                </li>
                            ))}
                        </ul>
                    </section>

                    <section aria-labelledby="summary-title" className={styles.panel}>
                        <h2 id="summary-title">Order summary</h2>
                        <div className={styles.summary}>
                            <p>Placed on <time dateTime={order.createdAt}>
                                {new Date(order.createdAt).toLocaleDateString('en-US', { dateStyle: 'medium', timeZone: 'UTC' })}
                            </time></p>
                            <p className={styles.badge} data-status={order.orderStatus}
                                role={order.orderStatus !== 'placed' ? 'status' : undefined}>
                                Order status: {order.orderStatus === 'cancelled' ? 'Cancelled' : order.orderStatus === 'expired' ? 'Expired' : 'Placed'}
                            </p>
                            <p>Payment: {order.paymentStatus === 'paid' ? 'Paid' : 'Pending'}</p>
                            {order.orderStatus === 'placed' && order.paymentStatus === 'pending' && order.reservationExpiresAt && (
                                <p className={styles.note}>Stock reserved until{' '}
                                    <time dateTime={order.reservationExpiresAt}>
                                        {new Date(order.reservationExpiresAt).toLocaleString('en-US', { timeZone: 'UTC' })} UTC
                                    </time>.
                                </p>
                            )}
                            {order.orderStatus === 'expired' && <p className={styles.note}>The reservation expired. Its items have been returned to stock.</p>}
                        </div>
                        <p className={styles.total}>Total: {currencyFormatter.format(order.totalCents / 100)}</p>
                        {order.orderStatus === 'placed' && order.paymentStatus === 'pending' && (
                            <CancelOrderForm orderId={order.id} />
                        )}
                    </section>
                </div>
            </Container>
        </main>
    );
}
