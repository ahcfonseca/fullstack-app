import type { Pool } from 'pg';
import { enqueueOrderEvent } from './order-events.repository.js';
import { hashOrderItems } from './order-fingerprint.js';
import type { OrderItem, PricedOrderItem } from './orders.types.js';
import { IdempotencyConflict, StockUnavailable } from './orders.errors.js';
import {
    claimIdempotencyKey,
    clearPurchasedCart,
    deductProductStock,
    findOrderByIdempotencyKey,
    insertOrder,
    insertOrderItem,
    linkIdempotencyKeyToOrder,
    lockCustomerOrder,
    listOrderStockItems,
    restoreProductStock,
    markOrderCancelled,
} from './orders.repository.js';

export async function cancelOrder(
    db: Pool,
    customerId: number,
    orderId: number,
): Promise<'cancelled' | 'not-found' | 'conflict' | 'expired'> {
    const client = await db.connect();
    try {
        await client.query('BEGIN');
        const order = await lockCustomerOrder(client, orderId, customerId);
        if (!order) {
            await client.query('ROLLBACK');
            return 'not-found';
        }
        if (order.orderStatus === 'cancelled') {
            await client.query('COMMIT');
            return 'cancelled';
        }
        if (order.orderStatus === 'expired') {
            await client.query('COMMIT');
            return 'expired';
        }
        if (order.paymentStatus !== 'pending') {
            await client.query('ROLLBACK');
            return 'conflict';
        }
        const items = await listOrderStockItems(client, orderId);
        for (const item of items) {
            await restoreProductStock(client, item.productId, item.quantity);
        }
        await markOrderCancelled(client, orderId);
        await enqueueOrderEvent(client, orderId, 'cancelled');
        await client.query('COMMIT');
        return 'cancelled';
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}

export async function createOrder(
    db: Pool,
    customerId: number,
    items: OrderItem[],
    idempotencyKey?: string,
    reserveStock = false,
) {

    const payloadHash = idempotencyKey
        ? hashOrderItems(items)
        : undefined;

    const client = await db.connect();

    try {
        await client.query('BEGIN');

        if (idempotencyKey && payloadHash) {
            const claimed = await claimIdempotencyKey(
                client,
                customerId,
                idempotencyKey,
                payloadHash,
            );

            if (!claimed) {
                const existing = await findOrderByIdempotencyKey(
                    client,
                    customerId,
                    idempotencyKey,
                );

                if (!existing) {
                    throw new Error('Idempotency record has no completed order.');
                }

                if (existing.payload_hash !== payloadHash) {
                    throw new IdempotencyConflict(
                        'Idempotency key was already used for a different order.',
                    );
                }

                await client.query('COMMIT');

                return {
                    id: existing.id,
                    totalCents: existing.totalCents,
                };
            }
        }

        const sortedItems = [...items].sort(
            (a, b) => a.productId - b.productId,
        );

        const orderItems: PricedOrderItem[] = [];

        let totalCents = 0;

        for (const item of sortedItems) {
            const product = await deductProductStock(
                client,
                item.productId,
                item.quantity,
            );

            if (!product) {
                throw new StockUnavailable('Product unavailable or insufficient stock.');
            }

            const unitPriceCents = product.price_cents;

            totalCents += unitPriceCents * item.quantity;

            if (!Number.isSafeInteger(totalCents) || totalCents > 2147483647) {
                throw new Error('Order total exceeds the supported limit.');
            }

            orderItems.push({
                productId: item.productId,
                quantity: item.quantity,
                unitPriceCents,
            });
        }

        const order = await insertOrder(client, customerId, totalCents, reserveStock);

        for (const item of orderItems) {
            await insertOrderItem(client, order.id, item);
        }

        if (idempotencyKey) {
            await linkIdempotencyKeyToOrder(
                client,
                customerId,
                idempotencyKey,
                order.id,
            );
        }

        await clearPurchasedCart(client, customerId);
        await enqueueOrderEvent(client, order.id, 'placed');
        await client.query('COMMIT');

        return order;
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}
