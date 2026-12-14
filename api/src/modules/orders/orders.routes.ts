import { Router } from 'express';
import type { Pool } from 'pg';
import { authenticate } from '../../middleware/authenticate.js';
import { createOrdersController } from './orders.controller.js';

export function createOrdersRouter(db: Pool, options: { reserveStock?: boolean } = {}) {
  const router = Router();
  const controller = createOrdersController(db, options);

  router.post('/orders', authenticate(db), controller.create);
  router.get('/orders', authenticate(db), controller.list);
  router.get('/orders/:id', authenticate(db), controller.getById);

  router.post('/orders/:id/cancel', authenticate(db), controller.cancel);

  return router;
}
