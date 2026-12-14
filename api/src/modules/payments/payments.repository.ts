import type { PoolClient } from 'pg';
import { PaymentEventConflict } from './payments.errors.js';

export async function insertPaymentEvent(
  client: PoolClient,
  eventId: string,
  orderId: number,
): Promise<boolean> {
  const result = await client.query(
    `INSERT INTO payment_events (event_id, order_id)
     VALUES ($1, $2)
     ON CONFLICT (event_id) DO NOTHING
     RETURNING event_id`,
    [eventId, orderId],
  );

  return result.rows.length > 0;
}

export async function findPaymentEventById(
  client: PoolClient,
  eventId: string,
): Promise<{ order_id: number } | undefined> {
  const result = await client.query<{ order_id: number }>(
    'SELECT order_id FROM payment_events WHERE event_id = $1',
    [eventId],
  );

  return result.rows[0];
}

export async function markOrderAsPaid(
  client: PoolClient,
  orderId: number,
): Promise<void> {
  const result = await client.query(
    `UPDATE orders
     SET payment_status = 'paid'
     WHERE id = $1 AND order_status = 'placed'
       AND (reservation_expires_at IS NULL OR reservation_expires_at > clock_timestamp())
     RETURNING id`,
    [orderId],
  );
  if (result.rows.length === 0) {
    throw new PaymentEventConflict('Cancelled or expired orders cannot be paid.');
  }
}
