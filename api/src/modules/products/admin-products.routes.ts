import { Router } from 'express';
import type { Pool } from 'pg';
import { authenticate, requireAdmin } from '../../middleware/authenticate.js';
import { createAdminProductsController } from './admin-products.controller.js';
export function createAdminProductsRouter(db: Pool) {
    const router = Router();
    const controller = createAdminProductsController(db);
    router.use('/admin/products', authenticate(db), requireAdmin);
    router.get('/admin/products', controller.list);
    router.patch('/admin/products/:id', controller.update);
    return router;
}
