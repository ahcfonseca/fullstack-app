import type { Pool } from 'pg';

export class PaymentEventConflict extends Error { }

export async function processPaymentEvent(
    db: Pool,
    eventId: string,
    orderId: number,
): Promise<void> {
    const client = await db.connect();

    try {
        await client.query('BEGIN');

        const eventResult = await client.query(
            `INSERT INTO payment_events (event_id, order_id)
     VALUES ($1, $2)
     ON CONFLICT (event_id) DO NOTHING
     RETURNING event_id`,
            [eventId, orderId],
        );

        if (eventResult.rows.length === 0) {
            const existingEvent = await client.query<{ order_id: number }>(
                'SELECT order_id FROM payment_events WHERE event_id = $1',
                [eventId],
            );

            if (existingEvent.rows[0]?.order_id !== orderId) {
                throw new PaymentEventConflict(
                    'Payment event belongs to a different order.',
                );
            }

            await client.query('COMMIT');
            return;
        }

        await client.query(
            `UPDATE orders
             SET payment_status = 'paid'
             WHERE id = $1`,
            [orderId],
        );

        await client.query('COMMIT');
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}