import { Router } from 'express';
import type { Pool } from 'pg';
import { authenticate } from '../../middleware/authenticate.js';
import { createUsersController } from './users.controller.js';

export function createUsersRouter(db: Pool) {
  const router = Router();
  const controller = createUsersController(db);

  router.get('/me', authenticate(db), controller.me);

  return router;
}
