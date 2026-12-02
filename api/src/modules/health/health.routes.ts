import { Router } from 'express';
import type { Pool } from 'pg';

export function createHealthRouter(db: Pool) {
  const router = Router();

  router.get('/health', (_request, response) => {
    response.json({ status: 'ok' });
  });

  router.get('/ready', async (_request, response) => {
    try {
      await db.query('SELECT 1');
      response.status(200).json({ status: 'ready' });
    } catch (error) {
      const errorCode = error instanceof Error &&
        'code' in error && typeof error.code === 'string' &&
        /^[A-Z0-9_]+$/.test(error.code)
          ? error.code
          : 'UNKNOWN';

      console.error(JSON.stringify({
        timestamp: new Date().toISOString(),
        level: 'error',
        event: 'database_not_ready',
        requestId: response.locals.requestId,
        errorCode,
      }));

      response.status(503).json({ status: 'not_ready' });
    }
  });

  return router;
}
