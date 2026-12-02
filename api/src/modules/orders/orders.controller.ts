import type { RequestHandler } from 'express';
import type { Pool } from 'pg';
import { z } from 'zod';
import { findCustomerOrderById } from './orders.repository.js';
import { orderSchema } from './orders.schema.js';
import { createOrder, IdempotencyConflict, StockUnavailable } from './orders.service.js';

export function createOrdersController(db: Pool) {
  const create: RequestHandler = async (request, response) => {
    const parsed = orderSchema.safeParse(request.body);

    if (!parsed.success) {
      response.status(400).json({
        error: 'Invalid order data.',
        issues: parsed.error.issues,
      });
      return;
    }

    const parsedKey = z.string()
      .min(1)
      .max(128)
      .regex(/^[A-Za-z0-9_-]+$/)
      .optional()
      .safeParse(request.get('Idempotency-Key'));

    if (!parsedKey.success) {
      response.status(400).json({ error: 'Invalid idempotency key.' });
      return;
    }

    try {
      const order = await createOrder(
        db,
        response.locals.user.id,
        parsed.data.items,
        parsedKey.data,
      );

      response.status(201).json(order);
    } catch (error) {
      if (error instanceof StockUnavailable) {
        response.status(409).json({
          code: 'STOCK_UNAVAILABLE',
          error: error.message,
        });
        return;
      }

      if (error instanceof IdempotencyConflict) {
        response.status(409).json({
          code: 'IDEMPOTENCY_CONFLICT',
          error: error.message,
        });
        return;
      }

      throw error;
    }
  };

  const getById: RequestHandler = async (request, response) => {
    const parsed = z.coerce.number()
      .int()
      .min(1)
      .max(2147483647)
      .safeParse(request.params.id);

    if (!parsed.success) {
      response.status(400).json({ error: 'Invalid order ID.' });
      return;
    }

    const order = await findCustomerOrderById(
      db,
      parsed.data,
      response.locals.user.id,
    );

    if (!order) {
      response.status(404).json({ error: 'Order not found.' });
      return;
    }

    response.json(order);
  };

  return { create, getById };
}
