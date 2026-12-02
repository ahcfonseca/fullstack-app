import { attachDatabasePool } from '@vercel/functions';
import express from 'express';
import helmet from 'helmet';
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { Pool } from 'pg';
import { authenticate, requireAdmin } from './middleware/authenticate.js';
import { errorHandler } from './error-handler.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { createOrdersRouter } from './modules/orders/orders.routes.js';
import { createProductsRouter } from './modules/products/products.routes.js';
import { createUsersRouter } from './modules/users/users.routes.js';
import { paymentEventSchema } from './payment.schema.js';
import {
  PaymentEventConflict,
  processPaymentEvent,
} from './payments.js';


type AppOptions = {
  internalApiKey?: string;
  databaseCa?: string;
};

export function buildApp(
  databaseUrl: string,
  options: AppOptions = {},
) {
  const app = express();

  app.use((request, response, next) => {
    const requestId = randomUUID();
    const startedAt = performance.now();

    response.locals.requestId = requestId;
    response.setHeader('X-Request-Id', requestId);

    response.once('finish', () => {
      console.info(JSON.stringify({
        timestamp: new Date().toISOString(),
        level: 'info',
        event: 'request_completed',
        requestId,
        method: request.method,
        route: request.route?.path ?? 'unmatched',
        status: response.statusCode,
        durationMs: Number(
          (performance.now() - startedAt).toFixed(2),
        ),
      }));
    });

    next();
  });

  const db = new Pool({
    connectionString: databaseUrl,
    ssl: options.databaseCa
      ? { ca: options.databaseCa, rejectUnauthorized: true }
      : undefined,
    connectionTimeoutMillis: 3000,
    statement_timeout: 5000,
    max: 5,
    idleTimeoutMillis: 5000,
  });

  if (process.env.VERCEL === '1') {
    attachDatabasePool(db);
  }

  const isProduction = process.env.NODE_ENV === 'production';

  app.use(
    helmet({
      strictTransportSecurity: isProduction
        ? { maxAge: 31536000, includeSubDomains: false }
        : false,
      contentSecurityPolicy: {
        directives: {
          upgradeInsecureRequests: isProduction ? [] : null,
        },
      },
    }),
  );

  app.use(express.json({ limit: '16kb' }));
  if (options.internalApiKey) {
    const expectedKeyHash = createHash('sha256')
      .update(options.internalApiKey)
      .digest();

    app.use((request, response, next) => {
      const suppliedKey = request.get('X-Internal-Api-Key');

      const suppliedKeyHash = createHash('sha256')
        .update(suppliedKey ?? '')
        .digest();

      const matches = timingSafeEqual(expectedKeyHash, suppliedKeyHash);

      if (!suppliedKey || !matches) {
        response.status(401).json({
          error: 'Internal API authentication required.',
        });
        return;
      }

      next();
    });
  }

  app.get('/health', (_request, response) => {
    response.json({ status: 'ok' });
  });

  app.get('/ready', async (_request, response) => {
    try {
      await db.query('SELECT 1');

      response.status(200).json({
        status: 'ready',
      });
    } catch (error) {
      const errorCode =
        error instanceof Error &&
        'code' in error &&
        typeof error.code === 'string' &&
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

      response.status(503).json({
        status: 'not_ready',
      });
    }
  });

  app.use(createProductsRouter(db));

  app.use(createOrdersRouter(db));

  app.use(createAuthRouter(db, {
    requireLoginOrigin: Boolean(options.internalApiKey),
  }));

  app.use(createUsersRouter(db));

  if (process.env.NODE_ENV !== 'production') {
    app.post(
      '/payments/simulate',
      authenticate(db),
      requireAdmin,
      async (request, response) => {
        const parsed = paymentEventSchema.safeParse(request.body);

        if (!parsed.success) {
          response.status(400).json({
            error: 'Invalid payment event data.',
          });
          return;
        }

        try {
          await processPaymentEvent(
            db,
            parsed.data.eventId,
            parsed.data.orderId,
          );
        } catch (error) {
          if (error instanceof PaymentEventConflict) {
            response.status(409).json({
              error: error.message,
            });
            return;
          }

          if (
            error instanceof Error &&
            'code' in error &&
            error.code === '23503' &&
            'constraint' in error &&
            error.constraint === 'payment_events_order_id_fkey'
          ) {
            response.status(404).json({
              error: 'Order not found.',
            });
            return;
          }

          throw error;
        }

        response.status(204).end();
      },
    );
  }

  app.use(errorHandler);

  return { app, close: () => db.end() };
}
