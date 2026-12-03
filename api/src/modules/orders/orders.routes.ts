import { Router } from 'express';
import type { Pool } from 'pg';
import { authenticate } from '../../middleware/authenticate.js';
import { createOrdersController } from './orders.controller.js';

export function createOrdersRouter(db: Pool) {
  const router = Router();
  const controller = createOrdersController(db);

  router.post('/orders', authenticate(db), controller.create);
  router.get('/orders', authenticate(db), controller.list);
  router.get('/orders/:id', authenticate(db), controller.getById);

  return router;
}
