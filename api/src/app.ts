import { attachDatabasePool } from '@vercel/functions';
import express from 'express';
import helmet from 'helmet';
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import { Pool } from 'pg';
import { z } from 'zod';
import { authenticate, requireAdmin } from './auth.js';
import { errorHandler } from './error-handler.js';
import { consumeLoginAttempt } from './login-attempts.js';
import { consumeLoginOriginAttempt } from './login-origin-attempts.js';
import { createOrder, IdempotencyConflict, StockUnavailable } from './orders.js';
import { verifyPassword } from './password.js';
import { paymentEventSchema } from './payment.schema.js';
import {
  PaymentEventConflict,
  processPaymentEvent,
} from './payments.js';


const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1).max(128),
});

const orderSchema = z.object({
  items: z.array(
    z.object({
      productId: z.number().int().min(1).max(2147483647),
      quantity: z.number().int().min(1).max(100),
    }),
  ).min(1).max(20),
}).refine(
  ({ items }) =>
    new Set(items.map((item) => item.productId)).size === items.length,
  {
    message: 'Duplicate product IDs are not allowed.',
    path: ['items'],
  },
);

const stockAdjustmentSchema = z.object({
  adjustment: z.number()
    .int()
    .min(-2147483647)
    .max(2147483647)
    .refine((value) => value !== 0, {
      message: 'Adjustment must not be zero.',
    }),
});

const productDetailsSchema = z.object({
  description: z.string().trim().max(500).default(''),
  category: z.enum([
    'phones',
    'audio',
    'wearables',
    'other',
  ]).default('other'),
  imageUrl: z.string()
    .trim()
    .max(2048)
    .regex(
      /^\/images\/[^\s?#]+$/,
      'Image URL must be a local path under /images/.',
    )
    .nullable()
    .default(null),
});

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

  app.get('/products', async (request, response) => {
    const limitText = request.query.limit ?? '20';
    const offsetText = request.query.offset ?? '0';

    const limit = Number(limitText);
    const offset = Number(offsetText);

    const q = request.query.q ?? '';

    if (typeof q !== 'string') {
      response.status(400).json({
        error: 'q must be a single string.',
      });
      return;
    }

    if (typeof limitText !== 'string' || typeof offsetText !== 'string') {
      response.status(400).json({
        error: 'limit and offset must each be a single string.',
      });
      return;
    }

    if (!/^\d+$/.test(limitText) || !/^\d+$/.test(offsetText)) {
      response.status(400).json({
        error: 'limit and offset must contain only digits.',
      });
      return;
    }

    if (
      !Number.isSafeInteger(limit) ||
      limit < 1 ||
      limit > 50 ||
      !Number.isSafeInteger(offset) ||
      offset < 0
    ) {
      response.status(400).json({
        error: 'limit must be an integer between 1 and 50, and offset must be a non-negative safe integer.',
      });
      return;
    }

    const result = await db.query(
      `SELECT id, sku, name, description, category,
       price_cents AS "priceCents",
       image_url AS "imageUrl", stock
   FROM products
   WHERE name ILIKE $3
   ORDER BY id
   LIMIT $1 OFFSET $2`,
      [limit, offset, `%${q.trim()}%`],
    );

    response.json({ items: result.rows });


  });


  app.post(
    '/products',
    authenticate(db),
    requireAdmin,
    async (request, response) => {
      const { sku, name, priceCents, stock } = request.body ?? {};

      if (
        typeof sku !== 'string' ||
        sku.trim().length === 0 ||
        typeof name !== 'string' ||
        name.trim().length === 0
      ) {
        response.status(400).json({
          error: 'sku and name must be non-empty strings.',
        });
        return;
      }

      if (
        !Number.isInteger(priceCents) ||
        priceCents <= 0 ||
        priceCents > 2147483647 ||
        !Number.isInteger(stock) ||
        stock < 0 ||
        stock > 2147483647
      ) {
        response.status(400).json({
          error: 'priceCents must be a positive integer and stock a non-negative integer, both at most 2147483647.',
        });
        return;
      }

      const parsedDetails = productDetailsSchema.safeParse(request.body);

      if (!parsedDetails.success) {
        response.status(400).json({
          error: 'Invalid product details.',
          issues: parsedDetails.error.issues,
        });
        return;
      }

      const { description, category, imageUrl } = parsedDetails.data;

      try {
        const result = await db.query(
          `INSERT INTO products
     (sku, name, price_cents, stock, description, category, image_url)
   VALUES ($1, $2, $3, $4, $5, $6, $7)
   RETURNING id, sku, name, description, category,
             price_cents AS "priceCents",
             image_url AS "imageUrl", stock`,
          [
            sku.trim(),
            name.trim(),
            priceCents,
            stock,
            description,
            category,
            imageUrl,
          ],
        );

        response.status(201).json(result.rows[0]);
      } catch (error) {
        if (
          error instanceof Error &&
          'code' in error &&
          error.code === '23505'
        ) {
          response.status(409).json({
            error: 'A product with this SKU already exists.',
          });
          return;
        }

        throw error;
      }
    });

  app.post('/orders', authenticate(db), async (request, response) => {
    const parsed = orderSchema.safeParse(request.body);

    if (!parsed.success) {
      response.status(400).json({
        error: 'Invalid order data.',
        issues: parsed.error.issues,
      });
      return;
    }

    const parsedKey = z.string()
      .min(1)
      .max(128)
      .regex(/^[A-Za-z0-9_-]+$/)
      .optional()
      .safeParse(request.get('Idempotency-Key'));

    if (!parsedKey.success) {
      response.status(400).json({
        error: 'Invalid idempotency key.',
      });
      return;
    }

    try {
      const customerId = response.locals.user.id;
      const order = await createOrder(
        db,
        customerId,
        parsed.data.items,
        parsedKey.data,
      );

      response.status(201).json(order);
    } catch (error) {
      if (error instanceof StockUnavailable) {
        response.status(409).json({
          code: 'STOCK_UNAVAILABLE',
          error: error.message,
        });
        return;
      }

      if (error instanceof IdempotencyConflict) {
        response.status(409).json({
          code: 'IDEMPOTENCY_CONFLICT',
          error: error.message,
        });
        return;
      }

      throw error;
    }
  });

  app.post('/login', async (request, response) => {
    const loginOrigin = request.get('X-Login-Origin');

    if (options.internalApiKey) {
      if (!loginOrigin) {
        response.status(400).json({
          error: 'Login origin is required.',
        });
        return;
      }

      if (isIP(loginOrigin) === 0) {
        response.status(400).json({
          error: 'Invalid login origin.',
        });
        return;
      }
    }

    const parsed = loginSchema.safeParse(request.body);

    if (!parsed.success) {
      response.status(400).json({
        error: 'Invalid login data.',
      });
      return;
    }

    const { email, password } = parsed.data;

    if (options.internalApiKey && loginOrigin) {
      const originAttempt = await consumeLoginOriginAttempt(
        db,
        loginOrigin,
      );

      if (!originAttempt.allowed) {
        response.set('Retry-After', String(originAttempt.retryAfter));
        response.status(429).json({
          error: 'Too many login attempts. Please try again later.',
        });
        return;
      }
    }

    const attempt = await consumeLoginAttempt(db, email);

    if (!attempt.allowed) {
      response.set('Retry-After', String(attempt.retryAfter));
      response.status(429).json({
        error: 'Too many login attempts. Please try again later.',
      });
      return;
    }

    const result = await db.query<{
      id: number;
      password_hash: string;
    }>(
      `SELECT id, password_hash
     FROM users
     WHERE email = $1`,
      [email],
    );

    const user = result.rows[0];

    const passwordMatches = await verifyPassword(
      user?.password_hash,
      password,
    );

    if (!user || !passwordMatches) {
      response.status(401).json({
        error: 'Invalid email or password.',
      });
      return;
    }

    await db.query(
      `DELETE FROM login_attempts
   WHERE account_key = $1 AND expires_at = $2`,
      [attempt.accountKey, attempt.expiresAt],
    );

    const token = randomBytes(32).toString('hex');

    const tokenHash = createHash('sha256')
      .update(token)
      .digest('hex');

    const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

    await db.query(
      `INSERT INTO sessions (token_hash, user_id, expires_at)
   VALUES ($1, $2, $3)`,
      [tokenHash, user.id, expiresAt],
    );


    response.json({ token });
  });

  app.get('/orders/:id', authenticate(db), async (request, response) => {
    const parsed = z.coerce.number()
      .int()
      .min(1)
      .max(2147483647)
      .safeParse(request.params.id);

    if (!parsed.success) {
      response.status(400).json({
        error: 'Invalid order ID.',
      });
      return;
    }

    const result = await db.query<{
      id: number;
      totalCents: number;
      createdAt: Date;
    }>(
      `SELECT id, total_cents AS "totalCents", created_at AS "createdAt"
     FROM orders
     WHERE id = $1 AND customer_id = $2`,
      [parsed.data, response.locals.user.id],
    );

    const order = result.rows[0];

    if (!order) {
      response.status(404).json({
        error: 'Order not found.',
      });
      return;
    }

    response.json(order);
  });

  app.patch(
    '/products/:id/stock',
    authenticate(db),
    requireAdmin,
    async (request, response) => {
      const parsedId = z.coerce.number()
        .int()
        .min(1)
        .max(2147483647)
        .safeParse(request.params.id);

      const parsedBody = stockAdjustmentSchema.safeParse(request.body);

      if (!parsedId.success || !parsedBody.success) {
        response.status(400).json({
          error: 'Invalid product ID or stock adjustment.',
        });
        return;
      }

      const result = await db.query<{
        id: number;
        stock: number;
      }>(
        `UPDATE products
   SET stock = (stock::bigint + $2::bigint)::integer
   WHERE id = $1
     AND stock::bigint + $2::bigint BETWEEN 0 AND 2147483647
   RETURNING id, stock`,
        [parsedId.data, parsedBody.data.adjustment],
      );

      const product = result.rows[0];

      if (!product) {
        response.status(409).json({
          error: 'Product not found or stock adjustment exceeds allowed limits.',
        });
        return;
      }

      response.json(product);
    },
  );

  app.get('/me', authenticate(db), async (_request, response) => {
    const result = await db.query<{
      id: number;
      email: string;
      role: 'customer' | 'admin';
    }>(
      `SELECT id, email, role
     FROM users
     WHERE id = $1`,
      [response.locals.user.id],
    );

    const user = result.rows[0];

    if (!user) {
      response.status(401).json({
        error: 'Invalid or expired session.',
      });
      return;
    }

    response.json(user);
  });

  app.post('/logout', authenticate(db), async (request, response) => {
    const authorization = request.get('Authorization')!;
    const token = authorization.slice('Bearer '.length);

    const tokenHash = createHash('sha256')
      .update(token)
      .digest('hex');

    await db.query(
      'DELETE FROM sessions WHERE token_hash = $1',
      [tokenHash],
    );

    response.status(204).send();
  });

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
