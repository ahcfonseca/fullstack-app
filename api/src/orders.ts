import type { Pool } from 'pg';
import { hashOrderItems } from './order-fingerprint.js';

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
            const claim = await client.query(
                `INSERT INTO idempotency_keys (customer_id, key, payload_hash)
     VALUES ($1, $2, $3)
     ON CONFLICT (customer_id, key) DO NOTHING
     RETURNING key`,
                [customerId, idempotencyKey, payloadHash],
            );

            if (claim.rows.length === 0) {
                const existingResult = await client.query<{
                    payload_hash: string;
                    id: number;
                    totalCents: number;
                }>(
                    `SELECT k.payload_hash, o.id,
              o.total_cents AS "totalCents"
       FROM idempotency_keys k
       JOIN orders o
         ON o.id = k.order_id
        AND o.customer_id = k.customer_id
       WHERE k.customer_id = $1 AND k.key = $2`,
                    [customerId, idempotencyKey],
                );

                const existing = existingResult.rows[0];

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
            const result = await client.query<{ price_cents: number }>(
                `UPDATE products
     SET stock = stock - $2
     WHERE id = $1 AND stock >= $2
     RETURNING price_cents`,
                [item.productId, item.quantity],
            );

            if (result.rows.length === 0) {
                throw new StockUnavailable('Product unavailable or insufficient stock.');
            }

            const unitPriceCents = result.rows[0].price_cents;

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

        const orderResult = await client.query<{
            id: number;
            totalCents: number;
        }>(
            `INSERT INTO orders (customer_id, total_cents)
   VALUES ($1, $2)
   RETURNING id, total_cents AS "totalCents"`,
            [customerId, totalCents],
        );

        const order = orderResult.rows[0];

        for (const item of orderItems) {
            await client.query(
                `INSERT INTO order_items
       (order_id, product_id, quantity, unit_price_cents)
     VALUES ($1, $2, $3, $4)`,
                [order.id, item.productId, item.quantity, item.unitPriceCents],
            );
        }

        if (idempotencyKey) {
            await client.query(
                `UPDATE idempotency_keys
     SET order_id = $3
     WHERE customer_id = $1 AND key = $2`,
                [customerId, idempotencyKey, order.id],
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
