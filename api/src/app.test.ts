import assert from 'node:assert/strict';
import test, { before, describe } from 'node:test';
import request from 'supertest';
import { buildApp } from './app.js';
import { resetTestDatabase } from './test/setup.js';
import { login } from './test/helpers.js';

describe('HTTP infrastructure', { concurrency: false }, () => {
  before(resetTestDatabase);

  test('returns a safe JSON error for malformed JSON', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const response = await request(app)
          .post('/login')
          .set('Content-Type', 'application/json')
          .send('{"email":');

      assert.equal(response.status, 400);
      assert.deepEqual(response.body, {
          error: 'Invalid JSON body.',
      });
  });

  test('rejects oversized JSON bodies', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const response = await request(app)
          .post('/login')
          .send({
              email: 'customer@example.com',
              password: 'x'.repeat(20 * 1024),
          });

      assert.equal(response.status, 413);
      assert.deepEqual(response.body, {
          error: 'Request body is too large.',
      });
  });

  test('sets security headers on API responses', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const response = await request(app).get('/health');

      assert.equal(response.status, 200);
      assert.equal(response.headers['x-content-type-options'], 'nosniff');
      assert.equal(response.headers['x-powered-by'], undefined);
      assert.ok(response.headers['content-security-policy']);
  });

  test('rejects an idempotency key reused with different quantities', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const adminToken = await login(app, 'admin@example.com');
      const customerToken = await login(app);

      const product = await request(app)
          .post('/products')
          .set('Authorization', `Bearer ${adminToken}`)
          .send({
              sku: 'IDEMPOTENCY-CONFLICT-001',
              name: 'Idempotency conflict product',
              priceCents: 1000,
              stock: 5,
          });

      assert.equal(product.status, 201);

      const key = 'f8024121-d12b-40a3-8380-533ca782fd98';

      const first = await request(app)
          .post('/orders')
          .set('Authorization', `Bearer ${customerToken}`)
          .set('Idempotency-Key', key)
          .send({
              items: [{ productId: product.body.id, quantity: 1 }],
          });

      assert.equal(first.status, 201);

      const repeated = await request(app)
          .post('/orders')
          .set('Authorization', `Bearer ${customerToken}`)
          .set('Idempotency-Key', key)
          .send({
              items: [{ productId: product.body.id, quantity: 2 }],
          });

      assert.equal(repeated.status, 409);
      assert.deepEqual(repeated.body, {
          code: 'IDEMPOTENCY_CONFLICT',
          error: 'Idempotency key was already used for a different order.',
      });

      const catalog = await request(app)
          .get('/products')
          .query({ q: 'Idempotency conflict product' });

      assert.equal(catalog.status, 200);
      assert.equal(catalog.body.items[0].stock, 4);
  });

  test('isolates idempotency keys between customers', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const adminToken = await login(app, 'admin@example.com');
      const firstToken = await login(app);
      const secondToken = await login(app, 'other@example.com');

      const product = await request(app)
          .post('/products')
          .set('Authorization', `Bearer ${adminToken}`)
          .send({
              sku: 'IDEMPOTENCY-CUSTOMERS-001',
              name: 'Customer isolation product',
              priceCents: 1000,
              stock: 5,
          });

      assert.equal(product.status, 201);

      const key = '89150520-2679-48e5-b872-c28c8ea80772';
      const payload = {
          items: [{ productId: product.body.id, quantity: 1 }],
      };

      const first = await request(app)
          .post('/orders')
          .set('Authorization', `Bearer ${firstToken}`)
          .set('Idempotency-Key', key)
          .send(payload);

      const second = await request(app)
          .post('/orders')
          .set('Authorization', `Bearer ${secondToken}`)
          .set('Idempotency-Key', key)
          .send(payload);

      assert.equal(first.status, 201);
      assert.equal(second.status, 201);
      assert.notEqual(first.body.id, second.body.id);

      const denied = await request(app)
          .get(`/orders/${first.body.id}`)
          .set('Authorization', `Bearer ${secondToken}`);

      assert.equal(denied.status, 404);

      const catalog = await request(app)
          .get('/products')
          .query({ q: 'Customer isolation product' });

      assert.equal(catalog.status, 200);
      assert.equal(catalog.body.items[0].stock, 3);
  });

  test('reports unavailability when the database cannot be accessed', async (t) => {
      const databaseUrl = new URL(process.env.DATABASE_URL!);
      databaseUrl.pathname = `/b2b_missing_readiness_${process.pid}`;

      const { app, close } = buildApp(databaseUrl.toString());
      t.after(close);

      const log = t.mock.method(console, 'error', () => {});
      const readiness = await request(app).get('/ready');

      assert.equal(readiness.status, 503);
      assert.deepEqual(readiness.body, { status: 'not_ready' });
      assert.equal(log.mock.calls.length, 1);

      const message = log.mock.calls[0].arguments[0];
      const entry = JSON.parse(message);

      assert.equal(entry.event, 'database_not_ready');
      assert.equal(entry.level, 'error');
      assert.equal(entry.service, 'api');
      assert.equal(entry.environment, process.env.NODE_ENV ?? 'development');
      assert.equal(entry.requestId, readiness.headers['x-request-id']);
      assert.equal(typeof entry.errorCode, 'string');
      assert.ok(!message.includes(databaseUrl.toString()));
      assert.ok(!message.includes(databaseUrl.pathname.slice(1)));

      const health = await request(app).get('/health');

      assert.equal(health.status, 200);
      assert.deepEqual(health.body, { status: 'ok' });
  });

  test('rejects API requests without the configured internal key', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!, {
          internalApiKey: 'a'.repeat(64),
      });
      t.after(close);

      const response = await request(app).get('/products');

      assert.equal(response.status, 401);
      assert.deepEqual(response.body, {
          error: 'Internal API authentication required.',
      });
  });

  test('accepts API requests with the configured internal key', async (t) => {
      const internalApiKey = 'a'.repeat(64);
      const { app, close } = buildApp(process.env.DATABASE_URL!, {
          internalApiKey,
      });
      t.after(close);

      const log = t.mock.method(console, 'info', () => {});
      const response = await request(app)
          .get('/products')
          .set('X-Internal-Api-Key', internalApiKey);

      assert.equal(response.status, 200);
      assert.ok(Array.isArray(response.body.items));
      assert.equal(log.mock.calls.length, 1);

      const message = log.mock.calls[0].arguments[0];
      assert.equal(typeof message, 'string');
      assert.ok(!message.includes(internalApiKey));
  });

  test('rejects incorrect internal keys regardless of their length', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!, {
          internalApiKey: 'a'.repeat(64),
      });
      t.after(close);

      for (const suppliedKey of ['b'.repeat(64), 'short', 'c'.repeat(128)]) {
          const response = await request(app)
              .get('/products')
              .set('X-Internal-Api-Key', suppliedKey);

          assert.equal(response.status, 401);
          assert.deepEqual(response.body, {
              error: 'Internal API authentication required.',
          });
      }
  });

  test('assigns a unique request ID to each response', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const first = await request(app).get('/health');
      const second = await request(app).get('/health');

      assert.equal(first.status, 200);
      assert.equal(second.status, 200);

      const firstId = first.headers['x-request-id'];
      const secondId = second.headers['x-request-id'];
      const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

      assert.equal(typeof firstId, 'string');
      assert.equal(typeof secondId, 'string');
      assert.match(firstId, uuidPattern);
      assert.match(secondId, uuidPattern);
      assert.notEqual(firstId, secondId);
  });

  test('assigns a server-generated request ID to malformed requests', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const suppliedId = 'client-supplied-request-id';
      const response = await request(app)
          .post('/login')
          .set('X-Request-Id', suppliedId)
          .set('Content-Type', 'application/json')
          .send('{"email":');

      assert.equal(response.status, 400);
      assert.equal(response.body.error, 'Invalid JSON body.');

      const requestId = response.headers['x-request-id'];

      assert.equal(typeof requestId, 'string');
      assert.match(
          requestId,
          /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
      );
      assert.notEqual(requestId, suppliedId);
  });

  test('logs completed requests without exposing credentials or query values', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const log = t.mock.method(console, 'info', () => {});
      const response = await request(app)
          .get('/health?token=sensitive-query-token')
          .set('Authorization', 'Bearer sensitive-access-token');

      assert.equal(response.status, 200);
      assert.equal(log.mock.calls.length, 1);

      const message = log.mock.calls[0].arguments[0];
      assert.equal(typeof message, 'string');

      const entry = JSON.parse(message);

      assert.equal(entry.level, 'info');
      assert.equal(entry.event, 'request_completed');
      assert.equal(entry.requestId, response.headers['x-request-id']);
      assert.equal(entry.method, 'GET');
      assert.equal(entry.route, '/health');
      assert.equal(entry.status, 200);
      assert.equal(typeof entry.timestamp, 'string');
      assert.ok(Number.isFinite(Date.parse(entry.timestamp)));
      assert.equal(typeof entry.durationMs, 'number');
      assert.ok(Number.isFinite(entry.durationMs));
      assert.ok(entry.durationMs >= 0);
      assert.ok(!message.includes('sensitive-query-token'));
      assert.ok(!message.includes('sensitive-access-token'));
  });

  test('identifies the service and environment in request logs', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const log = t.mock.method(console, 'info', () => {});
      const response = await request(app).get('/health');

      assert.equal(response.status, 200);
      assert.equal(log.mock.calls.length, 1);

      const entry = JSON.parse(log.mock.calls[0].arguments[0]);

      assert.equal(entry.service, 'api');
      assert.equal(entry.environment, process.env.NODE_ENV ?? 'development');
      assert.equal(entry.requestId, response.headers['x-request-id']);
  });

  test('logs route patterns instead of resource IDs', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const log = t.mock.method(console, 'info', () => {});
      const response = await request(app).get('/orders/987654321');

      assert.equal(response.status, 401);
      assert.equal(log.mock.calls.length, 1);

      const message = log.mock.calls[0].arguments[0];
      assert.equal(typeof message, 'string');

      const entry = JSON.parse(message);

      assert.equal(entry.route, '/orders/:id');
      assert.equal(entry.status, 401);
      assert.equal(entry.requestId, response.headers['x-request-id']);
      assert.ok(!message.includes('987654321'));
  });

  test('correlates unexpected error logs with the response request ID', async (t) => {
      const databaseUrl = new URL(process.env.DATABASE_URL!);
      databaseUrl.pathname = `/b2b_missing_error_${process.pid}`;

      const { app, close } = buildApp(databaseUrl.toString());
      t.after(close);

      const log = t.mock.method(console, 'error', () => {});
      t.mock.method(console, 'info', () => {});

      const response = await request(app)
          .get('/products?q=sensitive-search-value')
          .set('Authorization', 'Bearer sensitive-access-token');

      assert.equal(response.status, 500);
      assert.deepEqual(response.body, { error: 'Internal server error.' });
      assert.equal(log.mock.calls.length, 1);

      const message = log.mock.calls[0].arguments[0];
      assert.equal(typeof message, 'string');

      const entry = JSON.parse(message);

      assert.equal(entry.level, 'error');
      assert.equal(entry.event, 'request_failed');
      assert.equal(entry.service, 'api');
      assert.equal(entry.environment, process.env.NODE_ENV ?? 'development');
      assert.equal(entry.requestId, response.headers['x-request-id']);
      assert.equal(entry.method, 'GET');
      assert.equal(entry.route, '/products');
      assert.equal(entry.status, 500);
      assert.equal(typeof entry.timestamp, 'string');
      assert.ok(Number.isFinite(Date.parse(entry.timestamp)));
      assert.ok(!message.includes('sensitive-search-value'));
      assert.ok(!message.includes('sensitive-access-token'));
      assert.ok(!message.includes(databaseUrl.toString()));
      assert.ok(!message.includes(databaseUrl.pathname.slice(1)));
  });

  test('exposes a request counter with method, route, and status labels locally', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const health = await request(app).get('/health');
      assert.equal(health.status, 200);

      const response = await request(app).get('/metrics');

      assert.equal(response.status, 200);
      assert.match(response.headers['content-type'], /text\/plain|application\/openmetrics-text/);

      const counter = response.text.split('\n').find((line) =>
          line.startsWith('http_requests_total{') &&
          line.includes('method="GET"') &&
          line.includes('route="/health"') &&
          line.includes('status="200"'),
      );

      assert.ok(counter, 'The health request must appear in the request counter.');
      assert.match(counter, /\s1$/);
  });

  test('records completed request durations in a histogram measured in seconds', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      assert.equal((await request(app).get('/health')).status, 200);
      const response = await request(app).get('/metrics');
      assert.equal(response.status, 200);

      const lines = response.text.split('\n');
      const matchesHealth = (line: string) =>
          line.includes('method="GET"') &&
          line.includes('route="/health"') &&
          line.includes('status="200"');
      const count = lines.find((line) =>
          line.startsWith('http_request_duration_seconds_count{') && matchesHealth(line),
      );
      const sum = lines.find((line) =>
          line.startsWith('http_request_duration_seconds_sum{') && matchesHealth(line),
      );
      const infiniteBucket = lines.find((line) =>
          line.startsWith('http_request_duration_seconds_bucket{') &&
          matchesHealth(line) && line.includes('le="+Inf"'),
      );

      assert.ok(count, 'The histogram must count the completed request.');
      assert.ok(sum, 'The histogram must expose its total duration.');
      assert.ok(infiniteBucket, 'The infinite bucket must include every observation.');
      assert.match(count, /\s1$/);
      assert.match(infiniteBucket, /\s1$/);

      const duration = Number(sum.slice(sum.lastIndexOf(' ') + 1));
      assert.ok(Number.isFinite(duration));
      assert.ok(duration >= 0);
  });

  test('uses route patterns without credentials or query values in metrics', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const response = await request(app)
          .get('/orders/987654321?token=sensitive-metrics-query')
          .set('Authorization', 'Bearer sensitive-metrics-token');
      assert.equal(response.status, 401);

      const metrics = await request(app).get('/metrics');
      assert.equal(metrics.status, 200);
      assert.ok(metrics.text.includes('route="/orders/:id"'));
      assert.ok(metrics.text.includes('status="401"'));
      assert.ok(!metrics.text.includes('987654321'));
      assert.ok(!metrics.text.includes('sensitive-metrics-query'));
      assert.ok(!metrics.text.includes('sensitive-metrics-token'));
  });

  test('does not count metrics collection as application traffic', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      assert.equal((await request(app).get('/health')).status, 200);
      assert.equal((await request(app).get('/metrics')).status, 200);
      const response = await request(app).get('/metrics');

      assert.equal(response.status, 200);
      assert.ok(!response.text.includes('route="/metrics"'));

      const counter = response.text.split('\n').find((line) =>
          line.startsWith('http_requests_total{') && line.includes('route="/health"'),
      );
      const count = response.text.split('\n').find((line) =>
          line.startsWith('http_request_duration_seconds_count{') && line.includes('route="/health"'),
      );

      assert.ok(counter);
      assert.ok(count);
      assert.match(counter, /\s1$/);
      assert.match(count, /\s1$/);
  });

  test('exposes database pool connections and waiting requests', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      assert.equal((await request(app).get('/ready')).status, 200);
      const response = await request(app).get('/metrics');
      assert.equal(response.status, 200);

      const lines = response.text.split('\n');
      const idle = lines.find((line) =>
          line.startsWith('database_pool_connections{') && line.includes('state="idle"'),
      );
      const active = lines.find((line) =>
          line.startsWith('database_pool_connections{') && line.includes('state="active"'),
      );
      const waiting = lines.find((line) => line.startsWith('database_pool_waiting_requests '));

      assert.ok(idle, 'Pool metrics must expose idle connections.');
      assert.ok(active, 'Pool metrics must expose active connections.');
      assert.ok(waiting, 'Pool metrics must expose requests waiting for a connection.');
      assert.match(idle, /\s1$/);
      assert.match(active, /\s0$/);
      assert.match(waiting, /\s0$/);
  });

  test('isolates request counters between app instances', async (t) => {
      const first = buildApp(process.env.DATABASE_URL!);
      t.after(first.close);
      const second = buildApp(process.env.DATABASE_URL!);
      t.after(second.close);

      assert.equal((await request(first.app).get('/health')).status, 200);
      assert.equal((await request(first.app).get('/health')).status, 200);
      assert.equal((await request(second.app).get('/health')).status, 200);

      for (const [app, expectedCount] of [[first.app, 2], [second.app, 1]] as const) {
          const response = await request(app).get('/metrics');
          assert.equal(response.status, 200);
          const counter = response.text.split('\n').find((line) =>
              line.startsWith('http_requests_total{') &&
              line.includes('method="GET"') &&
              line.includes('route="/health"') &&
              line.includes('status="200"'),
          );
          assert.ok(counter);
          assert.equal(Number(counter.slice(counter.lastIndexOf(' ') + 1)), expectedCount);
      }
  });

  test('does not expose metrics in production', async (t) => {
      const previousNodeEnv = process.env.NODE_ENV;
      const { app, close } = (() => {
          try {
              process.env.NODE_ENV = 'production';
              return buildApp(process.env.DATABASE_URL!);
          } finally {
              if (previousNodeEnv === undefined) {
                  delete process.env.NODE_ENV;
              } else {
                  process.env.NODE_ENV = previousNodeEnv;
              }
          }
      })();
      t.after(close);

      const response = await request(app).get('/metrics');

      assert.equal(response.status, 404);
      assert.ok(!response.text.includes('http_requests_total'));
  });

  test('reports readiness when the database is available', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const response = await request(app).get('/ready');

      assert.equal(response.status, 200);
      assert.deepEqual(response.body, { status: 'ready' });
  });
});
