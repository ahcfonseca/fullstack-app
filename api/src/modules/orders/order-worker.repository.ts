import type { Pool, PoolClient } from 'pg';
import type { OrderEventType } from './order-events.repository.js';

export type OutboxEvent = {
    id: string;
    order_id: number;
    event_type: OrderEventType;
    created_at: Date;
    attempts: number;
};

export async function claimExpiredReservation(client: PoolClient) {
    const result = await client.query<{ id: number }>(
        `SELECT id FROM orders
         WHERE order_status = 'placed' AND payment_status = 'pending'
           AND reservation_expires_at <= clock_timestamp()
         ORDER BY reservation_expires_at, id LIMIT 1 FOR UPDATE SKIP LOCKED`,
    );
    return result.rows[0];
}

export async function markOrderExpired(client: PoolClient, orderId: number) {
    await client.query("UPDATE orders SET order_status = 'expired' WHERE id = $1", [orderId]);
}

export async function claimOutboxEvent(client: PoolClient) {
    const result = await client.query<OutboxEvent>(
        `SELECT id, order_id, event_type, created_at, attempts FROM order_outbox
         WHERE processed_at IS NULL AND dead_at IS NULL AND available_at <= clock_timestamp()
         ORDER BY available_at, id LIMIT 1 FOR UPDATE SKIP LOCKED`,
    );
    return result.rows[0];
}

export async function recordOrderAuditEvent(client: PoolClient, event: OutboxEvent) {
    await client.query(
        `INSERT INTO order_audit_events (event_id, order_id, event_type, occurred_at)
         VALUES ($1, $2, $3, $4) ON CONFLICT (event_id) DO NOTHING`,
        [event.id, event.order_id, event.event_type, event.created_at],
    );
}

export async function markOutboxProcessed(client: PoolClient, eventId: string) {
    await client.query(
        `UPDATE order_outbox SET processed_at = CURRENT_TIMESTAMP,
           attempts = attempts + 1, last_error_code = NULL WHERE id = $1`, [eventId],
    );
}

export async function recordOutboxFailure(
    client: PoolClient, eventId: string, attempts: number, delaySeconds: number, dead: boolean,
) {
    await client.query(
        `UPDATE order_outbox SET attempts = $2, last_error_code = 'TASK_FAILED',
           available_at = CURRENT_TIMESTAMP + ($3 * INTERVAL '1 second'),
           dead_at = CASE WHEN $4 THEN CURRENT_TIMESTAMP ELSE NULL END WHERE id = $1`,
        [eventId, attempts, delaySeconds, dead],
    );
}

export async function retryDeadOutboxEvent(db: Pool, eventId: string): Promise<boolean> {
    if (!/^[1-9][0-9]{0,18}$/.test(eventId) || BigInt(eventId) > 9223372036854775807n) {
        throw new Error('Invalid outbox event ID.');
    }
    const result = await db.query(
        `UPDATE order_outbox SET attempts = 0, dead_at = NULL,
           last_error_code = NULL, available_at = CURRENT_TIMESTAMP
         WHERE id = $1 AND dead_at IS NOT NULL AND processed_at IS NULL RETURNING id`,
        [eventId],
    );
    return result.rows.length === 1;
}
