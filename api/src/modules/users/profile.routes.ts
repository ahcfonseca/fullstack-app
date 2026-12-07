import { Router } from 'express';
import type { Pool } from 'pg';
import { authenticate } from '../../middleware/authenticate.js';
import { createProfileController } from './profile.controller.js';
export function createProfileRouter(db: Pool) {
    const router = Router();
    const controller = createProfileController(db);
    router.use('/profile', authenticate(db));
    router.get('/profile', controller.get);
    router.patch('/profile', controller.update);
    return router;
}
