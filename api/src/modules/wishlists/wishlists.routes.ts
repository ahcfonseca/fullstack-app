import { Router } from 'express';
import type { Pool } from 'pg';
import { authenticate } from '../../middleware/authenticate.js';
import { createWishlistsController } from './wishlists.controller.js';
export function createWishlistsRouter(db: Pool) {
    const router = Router();
    const controller = createWishlistsController(db);
    router.use('/wishlists', authenticate(db));
    router.get('/wishlists', controller.list);
    router.post('/wishlists', controller.create);
    router.get('/wishlists/:id', controller.get);
    router.delete('/wishlists/:id', controller.remove);
    for (const method of ['put', 'delete'] as const) {
        router[method]('/wishlists/:id/items/:productId', controller.item(method));
    }
    return router;
}
