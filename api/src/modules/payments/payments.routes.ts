import { Router } from 'express';
import type { Pool } from 'pg';
import { authenticate, requireAdmin } from '../../middleware/authenticate.js';
import { createPaymentsController } from './payments.controller.js';

export function createPaymentsRouter(db: Pool) {
  const router = Router();
  const controller = createPaymentsController(db);

  router.post('/payments/simulate', authenticate(db), requireAdmin, controller.simulate);

  return router;
}
