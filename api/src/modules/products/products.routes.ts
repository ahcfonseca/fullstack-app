import { Router } from 'express';
import type { Pool } from 'pg';
import { authenticate, requireAdmin } from '../../middleware/authenticate.js';
import { createProductsController } from './products.controller.js';

export function createProductsRouter(db: Pool) {
  const router = Router();
  const controller = createProductsController(db);

  router.get('/products', controller.list);

  router.post(
    '/products',
    authenticate(db),
    requireAdmin,
    controller.create,
  );

  router.patch(
    '/products/:id/stock',
    authenticate(db),
    requireAdmin,
    controller.adjustStock,
  );

  return router;
}
