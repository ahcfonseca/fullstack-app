import type { RequestHandler } from 'express';
import type { Pool } from 'pg';
import { paymentEventSchema } from './payments.schema.js';
import { processPaymentEvent } from './payments.service.js';
import { PaymentEventConflict } from './payments.errors.js';

export function createPaymentsController(db: Pool) {
  const simulate: RequestHandler = async (request, response) => {
    const parsed = paymentEventSchema.safeParse(request.body);

    if (!parsed.success) {
      response.status(400).json({ error: 'Invalid payment event data.' });
      return;
    }

    try {
      await processPaymentEvent(db, parsed.data.eventId, parsed.data.orderId);
    } catch (error) {
      if (error instanceof PaymentEventConflict) {
        response.status(409).json({ error: error.message });
        return;
      }

      if (
        error instanceof Error && 'code' in error && error.code === '23503' &&
        'constraint' in error && error.constraint === 'payment_events_order_id_fkey'
      ) {
        response.status(404).json({ error: 'Order not found.' });
        return;
      }

      throw error;
    }

    response.status(204).end();
  };

  return { simulate };
}
