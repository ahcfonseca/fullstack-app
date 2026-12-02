import { Router } from 'express';
import type { Pool } from 'pg';
import { authenticate } from '../../middleware/authenticate.js';
import { createAuthController } from './auth.controller.js';

type AuthRouterOptions = {
  requireLoginOrigin: boolean;
};

export function createAuthRouter(db: Pool, options: AuthRouterOptions) {
  const router = Router();
  const controller = createAuthController(db, options);

  router.post('/login', controller.login);
  router.post('/logout', authenticate(db), controller.logout);

  return router;
}
