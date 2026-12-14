import type { RequestHandler } from 'express';
import type { Pool } from 'pg';
import { writeLog } from '../../observability/logger.js';
import { IdempotencyConflict, StockUnavailable } from './orders.errors.js';
import {
  findCustomerOrderById,
  listCustomerOrderItems,
  listCustomerOrders
} from './orders.repository.js';
import { idempotencyKeySchema, listOrdersQuerySchema, orderIdSchema, orderSchema } from './orders.schema.js';
import { cancelOrder, createOrder } from './orders.service.js';

export function createOrdersController(db: Pool, options: { reserveStock?: boolean } = {}) {
  const list: RequestHandler = async (request, response) => {
    const parsed = listOrdersQuerySchema.safeParse(request.query);

    if (!parsed.success) {
      response.status(400).json({
        error: 'Invalid order query parameters.',
      });
      return;
    }

    const orders = await listCustomerOrders(
      db,
      response.locals.user.id,
      parsed.data.limit + 1,
      parsed.data.offset,
    );

    const hasMore = orders.length > parsed.data.limit;
    const items = orders.slice(0, parsed.data.limit);

    response.json({ items, hasMore });
  };

  const create: RequestHandler = async (request, response) => {
    const parsed = orderSchema.safeParse(request.body);

    if (!parsed.success) {
      response.status(400).json({
        error: 'Invalid order data.',
        issues: parsed.error.issues,
      });
      return;
    }

    const parsedKey = idempotencyKeySchema.safeParse(request.get('Idempotency-Key'));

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
        options.reserveStock,
      );

      writeLog('info', 'order_checkout_completed', {
        requestId: response.locals.requestId,
        orderId: order.id,
        method: request.method,
        route: request.route?.path ?? 'unmatched',
        status: 201,
      });

      response.status(201).json(order);
    } catch (error) {
      if (error instanceof StockUnavailable) {
        writeLog('info', 'order_stock_unavailable', {
          requestId: response.locals.requestId,
          method: request.method,
          route: request.route?.path ?? 'unmatched',
          status: 409,
        });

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
    const parsed = orderIdSchema.safeParse(request.params.id);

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

    const items = await listCustomerOrderItems(
      db,
      parsed.data,
      response.locals.user.id,
    );

    response.json({ ...order, items });
  };

  const cancel: RequestHandler = async (request, response) => {
    const parsed = orderIdSchema.safeParse(request.params.id);

    if (!parsed.success) {
      response.status(400).json({
        error: 'Invalid order ID.',
      });
      return;
    }

    const result = await cancelOrder(db, response.locals.user.id, parsed.data);
    if (result === 'not-found') {
      response.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (result === 'conflict') {
      response.status(409).json({ error: 'Paid orders cannot be cancelled.' });
      return;
    }
    if (result === 'expired') {
      response.status(409).json({ error: 'Expired orders cannot be cancelled.' });
      return;
    }
    writeLog('info', 'order_cancelled', {
      requestId: response.locals.requestId,
      orderId: parsed.data,
      method: request.method,
      route: request.route?.path ?? 'unmatched',
      status: 204,
    });
    response.status(204).send();
  };

  return { create, getById, list, cancel };
}
