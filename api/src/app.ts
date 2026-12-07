import express from 'express';
import { createDatabasePool } from './database/pool.js';
import { errorHandler } from './middleware/error-handler.js';
import { requireInternalApiKey } from './middleware/internal-api.js';
import { requestLogger } from './middleware/request-logger.js';
import { createSecurityHeaders } from './middleware/security-headers.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { createHealthRouter } from './modules/health/health.routes.js';
import { createOrdersRouter } from './modules/orders/orders.routes.js';
import { createPaymentsRouter } from './modules/payments/payments.routes.js';
import { createProductsRouter } from './modules/products/products.routes.js';
import { createUsersRouter } from './modules/users/users.routes.js';

type AppOptions = {
  internalApiKey?: string;
  databaseCa?: string;
};

export function buildApp(databaseUrl: string, options: AppOptions = {}) {
  const app = express();
  app.use(requestLogger);

  const db = createDatabasePool(databaseUrl, options.databaseCa);
  const isProduction = process.env.NODE_ENV === 'production';

  app.use(createSecurityHeaders(isProduction));
  app.use(express.json({ limit: '16kb' }));

  if (options.internalApiKey) {
    app.use(requireInternalApiKey(options.internalApiKey));
  }

  app.use(createHealthRouter(db));
  app.use(createProductsRouter(db));
  app.use(createOrdersRouter(db));
  app.use(createAuthRouter(db, {
    requireLoginOrigin: Boolean(options.internalApiKey),
  }));

  app.use(createUsersRouter(db, {
    requireRegistrationOrigin: Boolean(options.internalApiKey),
  }));

  if (!isProduction) {
    app.use(createPaymentsRouter(db));
  }

  app.use(errorHandler);
  return { app, close: () => db.end() };
}
