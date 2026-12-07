import { Router } from 'express';
import type { Pool } from 'pg';
import { authenticate } from '../../middleware/authenticate.js';
import { createCartsController } from './carts.controller.js';
export function createCartsRouter(db: Pool) {
    const router = Router();
    const controller = createCartsController(db);
    router.use('/cart', authenticate(db));
    router.get('/cart', controller.get);
    router.put('/cart', controller.replace);
    return router;
}
