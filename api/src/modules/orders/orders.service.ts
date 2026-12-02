import type { Pool } from 'pg';
import { hashOrderItems } from './order-fingerprint.js';
import {
    claimIdempotencyKey,
    deductProductStock,
    findOrderByIdempotencyKey,
    insertOrder,
    insertOrderItem,
    linkIdempotencyKeyToOrder,
} from './orders.repository.js';

export type OrderItem = {
    productId: number;
    quantity: number;
};

export class StockUnavailable extends Error { }

export class IdempotencyConflict extends Error { }

export async function createOrder(
    db: Pool,
    customerId: number,
    items: OrderItem[],
    idempotencyKey?: string,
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

        const orderItems: {
            productId: number;
            quantity: number;
            unitPriceCents: number;
        }[] = [];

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

        const order = await insertOrder(client, customerId, totalCents);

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

        await client.query('COMMIT');

        return order;
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}
