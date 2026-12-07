import { Router } from 'express';
import type { Pool } from 'pg';
import { authenticate } from '../../middleware/authenticate.js';
import { createUsersController } from './users.controller.js';

type UsersRouterOptions = {
  requireRegistrationOrigin: boolean;
};

export function createUsersRouter(
  db: Pool,
  options: UsersRouterOptions,
) {
  const router = Router();
  const controller = createUsersController(db, options);

  router.get('/me', authenticate(db), controller.me);

  router.post('/users', controller.register);

  return router;
}
