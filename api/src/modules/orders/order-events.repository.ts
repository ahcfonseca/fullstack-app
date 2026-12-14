import type { PoolClient } from 'pg';

export type OrderEventType = 'placed' | 'paid' | 'cancelled' | 'expired';

export async function enqueueOrderEvent(client: PoolClient, orderId: number, eventType: OrderEventType) {
    await client.query(
        `INSERT INTO order_outbox (order_id, event_type) VALUES ($1, $2)
         ON CONFLICT (order_id, event_type) DO NOTHING`,
        [orderId, eventType],
    );
}
