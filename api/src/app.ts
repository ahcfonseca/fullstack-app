import express from 'express';
import { createDatabasePool } from './database/pool.js';
import { errorHandler } from './middleware/error-handler.js';
import { requireInternalApiKey } from './middleware/internal-api.js';
import { requestLogger } from './middleware/request-logger.js';
import { createRequestMetrics } from './middleware/request-metrics.js';
import { createSecurityHeaders } from './middleware/security-headers.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { createCartsRouter } from './modules/carts/carts.routes.js';
import { createHealthRouter } from './modules/health/health.routes.js';
import { createOrdersRouter } from './modules/orders/orders.routes.js';
import { createPaymentsRouter } from './modules/payments/payments.routes.js';
import { createAdminProductsRouter } from './modules/products/admin-products.routes.js';
import { createProductsRouter } from './modules/products/products.routes.js';
import { createProfileRouter } from './modules/users/profile.routes.js';
import { createUsersRouter } from './modules/users/users.routes.js';
import { createWishlistsRouter } from './modules/wishlists/wishlists.routes.js';
import { createMetrics } from './observability/metrics.js';

type AppOptions = {
  internalApiKey?: string;
  databaseCa?: string;
  reserveStock?: boolean;
};

export function buildApp(databaseUrl: string, options: AppOptions = {}) {
  const app = express();
  app.use(requestLogger);

  const db = createDatabasePool(databaseUrl, options.databaseCa);
  const metrics = createMetrics(db);
  app.use(createRequestMetrics(metrics));

  const isProduction = process.env.NODE_ENV === 'production';

  app.use(createSecurityHeaders(isProduction));
  app.use(express.json({ limit: '16kb' }));

  if (options.internalApiKey) {
    app.use(requireInternalApiKey(options.internalApiKey));
  }

  if (!isProduction) {
    app.get('/metrics', async (_request, response) => {
      response.set('Content-Type', metrics.registry.contentType);
      response.send(await metrics.registry.metrics());
    });
  }

  app.use(createHealthRouter(db));
  app.use(createProductsRouter(db));
  app.use(createAdminProductsRouter(db));
  app.use(createProfileRouter(db));
  app.use(createWishlistsRouter(db));
  app.use(createCartsRouter(db));
  app.use(createOrdersRouter(db, { reserveStock: options.reserveStock }));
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
