import type { Pool } from 'pg';
import { enqueueOrderEvent } from '../orders/order-events.repository.js';
import { PaymentEventConflict } from './payments.errors.js';
import {
    findPaymentEventById,
    insertPaymentEvent,
    markOrderAsPaid,
} from './payments.repository.js';

export async function processPaymentEvent(
    db: Pool,
    eventId: string,
    orderId: number,
): Promise<void> {
    const client = await db.connect();

    try {
        await client.query('BEGIN');

        const inserted = await insertPaymentEvent(client, eventId, orderId);

        if (!inserted) {
            const existingEvent = await findPaymentEventById(client, eventId);

            if (existingEvent?.order_id !== orderId) {
                throw new PaymentEventConflict(
                    'Payment event belongs to a different order.',
                );
            }

            await client.query('COMMIT');
            return;
        }

        await markOrderAsPaid(client, orderId);
        await enqueueOrderEvent(client, orderId, 'paid');

        await client.query('COMMIT');
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}
