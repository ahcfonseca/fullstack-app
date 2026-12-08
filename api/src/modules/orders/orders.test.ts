import assert from 'node:assert/strict';
import test, { before, describe } from 'node:test';
import { Pool } from 'pg';
import request from 'supertest';
import { buildApp } from '../../app.js';
import { resetTestDatabase } from '../../test/setup.js';
import { login } from '../../test/helpers.js';

describe('Orders', { concurrency: false }, () => {
  before(resetTestDatabase);

  test('lists only the authenticated customer orders', async (t) => {
      const databaseUrl = process.env.DATABASE_URL!;
      const { app, close } = buildApp(databaseUrl);
      const db = new Pool({ connectionString: databaseUrl });

      t.after(close);
      t.after(() => db.end());

      const token = await login(app);
      const result = await db.query<{ id: number }>(
          `INSERT INTO orders (customer_id, total_cents, created_at)
           VALUES (1, 1500, '2026-01-01T10:00:00Z'),
                  (2, 9000, '2026-01-02T10:00:00Z'),
                  (1, 3000, '2026-01-03T10:00:00Z')
           RETURNING id`,
      );

      const response = await request(app)
          .get('/orders')
          .set('Authorization', `Bearer ${token}`);

      assert.equal(response.status, 200);
      assert.deepEqual(response.body.items, [
          {
              id: result.rows[2].id,
              totalCents: 3000,
              createdAt: '2026-01-03T10:00:00.000Z',
              paymentStatus: 'pending',
          },
          {
              id: result.rows[0].id,
              totalCents: 1500,
              createdAt: '2026-01-01T10:00:00.000Z',
              paymentStatus: 'pending',
          },
      ]);
  });

  test('reports no more orders when the last page is full', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const token = await login(app);
      const response = await request(app)
          .get('/orders?limit=2')
          .set('Authorization', `Bearer ${token}`);

      assert.equal(response.status, 200);
      assert.equal(response.body.items.length, 2);
      assert.equal(response.body.hasMore, false);
  });

  test('applies limit and offset to customer orders', async (t) => {
      const databaseUrl = process.env.DATABASE_URL!;
      const { app, close } = buildApp(databaseUrl);
      const db = new Pool({ connectionString: databaseUrl });

      t.after(close);
      t.after(() => db.end());

      const token = await login(app, 'other@example.com');
      const result = await db.query<{ id: number }>(
          `INSERT INTO orders (customer_id, total_cents, created_at)
           VALUES (2, 1000, '2026-02-01T10:00:00Z'),
                  (2, 2000, '2026-02-02T10:00:00Z'),
                  (1, 9000, '2026-02-03T10:00:00Z'),
                  (2, 3000, '2026-02-04T10:00:00Z')
           RETURNING id`,
      );

      const response = await request(app)
          .get('/orders?limit=1&offset=1')
          .set('Authorization', `Bearer ${token}`);

      assert.equal(response.status, 200);
      assert.deepEqual(response.body.items, [
          {
              id: result.rows[1].id,
              totalCents: 2000,
              createdAt: '2026-02-02T10:00:00.000Z',
              paymentStatus: 'pending',
          },
      ]);
      assert.equal(response.body.hasMore, true);
  });

  test('rejects a zero limit when listing orders', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const token = await login(app);

      const response = await request(app)
          .get('/orders?limit=0')
          .set('Authorization', `Bearer ${token}`);

      assert.equal(response.status, 400);
      assert.equal(response.body.error, 'Invalid order query parameters.');
  });

  test('rejects a negative offset when listing orders', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const token = await login(app);

      const response = await request(app)
          .get('/orders?offset=-1')
          .set('Authorization', `Bearer ${token}`);

      assert.equal(response.status, 400);
      assert.equal(response.body.error, 'Invalid order query parameters.');
  });

  test('rejects listing orders without authentication', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const response = await request(app).get('/orders');

      assert.equal(response.status, 401);
      assert.deepEqual(response.body, {
          error: 'Authentication required.',
      });
  });

  test('creates an order and reduces stock', async (t) => {
      const databaseUrl = process.env.DATABASE_URL!;
      const { app, close } = buildApp(databaseUrl);
      const db = new Pool({ connectionString: databaseUrl });

      const token = await login(app);

      t.after(close);

      const adminToken = await login(app, 'admin@example.com');
      t.after(() => db.end());

      const productResponse = await request(app)
          .post('/products').set('Authorization', `Bearer ${adminToken}`)
          .send({
              sku: 'ORDER-TEST-001',
              name: 'Order test product',
              priceCents: 2500,
              stock: 3,
          });

      assert.equal(productResponse.status, 201);
      const productId = productResponse.body.id;

      const response = await request(app)
          .post('/orders')
          .set('Authorization', `Bearer ${token}`)
          .send({
              items: [{ productId, quantity: 2 }],
          });

      assert.equal(response.status, 201);
      assert.ok(Number.isInteger(response.body.id));
      assert.equal(response.body.totalCents, 5000);

      const result = await db.query(
          'SELECT stock FROM products WHERE id = $1',
          [productId],
      );

      assert.equal(result.rows[0].stock, 1);
  });

  test('allows only one order for the last unit', async (t) => {
      const databaseUrl = process.env.DATABASE_URL!;
      const { app, close } = buildApp(databaseUrl);
      const db = new Pool({ connectionString: databaseUrl });

      t.after(close);

      const adminToken = await login(app, 'admin@example.com');
      t.after(() => db.end());

      const token = await login(app);

      const productResponse = await request(app)
          .post('/products').set('Authorization', `Bearer ${adminToken}`)
          .send({
              sku: 'CONCURRENT-001',
              name: 'Last unit product',
              priceCents: 2500,
              stock: 1,
          });

      assert.equal(productResponse.status, 201);
      const productId = productResponse.body.id;

      const payload = {
          items: [{ productId, quantity: 1 }],
      };

      const responses = await Promise.all([
          request(app).post('/orders')
              .set('Authorization', `Bearer ${token}`).send(payload),
          request(app).post('/orders')
              .set('Authorization', `Bearer ${token}`).send(payload),
      ]);

      assert.deepEqual(
          responses.map((response) => response.status).sort(),
          [201, 409],
      );

      const stockResult = await db.query(
          'SELECT stock FROM products WHERE id = $1',
          [productId],
      );

      assert.equal(stockResult.rows[0].stock, 0);

      const orderResult = await db.query(
          `SELECT order_id
       FROM order_items
       WHERE product_id = $1`,
          [productId],
      );

      assert.equal(orderResult.rows.length, 1);
  });

  test('rolls back the order when an item is unavailable', async (t) => {
      const databaseUrl = process.env.DATABASE_URL!;
      const { app, close } = buildApp(databaseUrl);
      const db = new Pool({ connectionString: databaseUrl });

      t.after(close);

      const adminToken = await login(app, 'admin@example.com');
      t.after(() => db.end());

      const token = await login(app);

      const available = await request(app).post('/products').set('Authorization', `Bearer ${adminToken}`).send({
          sku: 'ROLLBACK-001',
          name: 'Available product',
          priceCents: 1000,
          stock: 3,
      });

      const unavailable = await request(app).post('/products').set('Authorization', `Bearer ${adminToken}`).send({
          sku: 'ROLLBACK-002',
          name: 'Unavailable product',
          priceCents: 2000,
          stock: 0,
      });

      assert.equal(available.status, 201);
      assert.equal(unavailable.status, 201);

      const availableId = available.body.id;
      const unavailableId = unavailable.body.id;

      const response = await request(app).post('/orders')
          .set('Authorization', `Bearer ${token}`).send({
              items: [
                  { productId: availableId, quantity: 1 },
                  { productId: unavailableId, quantity: 1 },
              ],
          });

      assert.equal(response.status, 409);

      const stockResult = await db.query(
          'SELECT stock FROM products WHERE id = $1',
          [availableId],
      );

      assert.equal(stockResult.rows[0].stock, 3);

      const itemsResult = await db.query(
          `SELECT order_id FROM order_items
       WHERE product_id IN ($1, $2)`,
          [availableId, unavailableId],
      );

      assert.equal(itemsResult.rows.length, 0);
  });

  test('logs stock conflicts as business events correlated with the response', async (t) => {
      const databaseUrl = process.env.DATABASE_URL!;
      const { app, close } = buildApp(databaseUrl);
      const db = new Pool({ connectionString: databaseUrl });
      t.after(close);
      t.after(() => db.end());

      const token = await login(app);
      const product = await db.query<{ id: number }>(
          `INSERT INTO products (sku, name, price_cents, stock)
           VALUES ($1, $2, 1000, 0) RETURNING id`,
          ['OBSERVABILITY-STOCK-001', 'Unavailable test product'],
      );
      const log = t.mock.method(console, 'info', () => {});
      const response = await request(app)
          .post('/orders')
          .set('Authorization', `Bearer ${token}`)
          .send({ items: [{ productId: product.rows[0].id, quantity: 1 }] });

      assert.equal(response.status, 409);
      assert.equal(response.body.code, 'STOCK_UNAVAILABLE');

      const entries = log.mock.calls.map((call) => JSON.parse(call.arguments[0]));
      const conflicts = entries.filter((entry) => entry.event === 'order_stock_unavailable');

      assert.equal(conflicts.length, 1);
      const entry = conflicts[0];
      assert.equal(entry.level, 'info');
      assert.equal(entry.service, 'api');
      assert.equal(entry.requestId, response.headers['x-request-id']);
      assert.equal(entry.method, 'POST');
      assert.equal(entry.route, '/orders');
      assert.equal(entry.status, 409);
      assert.ok(!JSON.stringify(entries).includes(token));
  });

  test('logs successful checkout and idempotent replay with their own request IDs', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const token = await login(app);
      const log = t.mock.method(console, 'info', () => {});
      const payload = { items: [{ productId: 2, quantity: 1 }] };

      const created = await request(app)
          .post('/orders')
          .set('Authorization', `Bearer ${token}`)
          .set('Idempotency-Key', 'observability-checkout-001')
          .send(payload);
      const replayed = await request(app)
          .post('/orders')
          .set('Authorization', `Bearer ${token}`)
          .set('Idempotency-Key', 'observability-checkout-001')
          .send(payload);

      assert.equal(created.status, 201);
      assert.equal(replayed.status, 201);
      assert.equal(replayed.body.id, created.body.id);
      assert.notEqual(created.headers['x-request-id'], replayed.headers['x-request-id']);

      const entries = log.mock.calls.map((call) => JSON.parse(call.arguments[0]));
      const completed = entries.filter((entry) => entry.event === 'order_checkout_completed');

      assert.equal(completed.length, 2);
      for (const [index, response] of [created, replayed].entries()) {
          const entry = completed[index];
          assert.equal(entry.level, 'info');
          assert.equal(entry.service, 'api');
          assert.equal(entry.orderId, created.body.id);
          assert.equal(entry.requestId, response.headers['x-request-id']);
          assert.equal(entry.method, 'POST');
          assert.equal(entry.route, '/orders');
          assert.equal(entry.status, 201);
      }

      assert.ok(!JSON.stringify(entries).includes(token));
      assert.ok(!JSON.stringify(entries).includes('observability-checkout-001'));
  });

  test('rejects duplicate product IDs in an order', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const token = await login(app);

      const response = await request(app)
          .post('/orders')
          .set('Authorization', `Bearer ${token}`)
          .send({
              items: [
                  { productId: 1, quantity: 1 },
                  { productId: 1, quantity: 2 },
              ],
          });

      assert.equal(response.status, 400);
      assert.equal(response.body.error, 'Invalid order data.');
  });

  test('rejects an order without authentication', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const response = await request(app)
          .post('/orders')
          .send({
              items: [{ productId: 1, quantity: 1 }],
          });

      assert.equal(response.status, 401);
      assert.deepEqual(response.body, {
          error: 'Authentication required.',
      });
  });

  test('allows a customer to read their own order', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const token = await login(app);

      const created = await request(app)
          .post('/orders')
          .set('Authorization', `Bearer ${token}`)
          .send({
              items: [{ productId: 1, quantity: 1 }],
          });

      assert.equal(created.status, 201);

      const response = await request(app)
          .get(`/orders/${created.body.id}`)
          .set('Authorization', `Bearer ${token}`);

      assert.equal(response.status, 200);
      assert.equal(response.body.id, created.body.id);
      assert.equal(response.body.totalCents, created.body.totalCents);
  });

  test('shows a new order as pending in history and details', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const token = await login(app);
      const created = await request(app)
          .post('/orders')
          .set('Authorization', `Bearer ${token}`)
          .send({ items: [{ productId: 2, quantity: 1 }] });

      assert.equal(created.status, 201);

      const details = await request(app)
          .get(`/orders/${created.body.id}`)
          .set('Authorization', `Bearer ${token}`);
      const history = await request(app)
          .get('/orders')
          .set('Authorization', `Bearer ${token}`);

      assert.equal(details.status, 200);
      assert.equal(history.status, 200);
      assert.equal(details.body.paymentStatus, 'pending');

      const order = history.body.items.find(
          (item: { id: number }) => item.id === created.body.id,
      );

      assert.ok(order, 'The new order must appear in the customer history.');
      assert.equal(order.paymentStatus, 'pending');
  });

  test('shows an order as paid in history and details after payment confirmation', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const token = await login(app);
      const adminToken = await login(app, 'admin@example.com');
      const created = await request(app)
          .post('/orders')
          .set('Authorization', `Bearer ${token}`)
          .send({ items: [{ productId: 2, quantity: 1 }] });

      assert.equal(created.status, 201);

      const payment = await request(app)
          .post('/payments/simulate')
          .set('Authorization', `Bearer ${adminToken}`)
          .send({
              eventId: `order-history-paid-${created.body.id}`,
              orderId: created.body.id,
          });

      assert.equal(payment.status, 204);

      const details = await request(app)
          .get(`/orders/${created.body.id}`)
          .set('Authorization', `Bearer ${token}`);
      const history = await request(app)
          .get('/orders')
          .set('Authorization', `Bearer ${token}`);

      assert.equal(details.status, 200);
      assert.equal(history.status, 200);
      assert.equal(details.body.paymentStatus, 'paid');

      const order = history.body.items.find(
          (item: { id: number }) => item.id === created.body.id,
      );

      assert.ok(order, 'The paid order must appear in the customer history.');
      assert.equal(order.paymentStatus, 'paid');
  });

  test('returns order items with the unit price recorded at purchase', async (t) => {
      const databaseUrl = process.env.DATABASE_URL!;
      const { app, close } = buildApp(databaseUrl);
      const db = new Pool({ connectionString: databaseUrl });

      t.after(close);
      t.after(() => db.end());

      const token = await login(app);
      const productResult = await db.query<{ id: number }>(
          `INSERT INTO products (sku, name, price_cents, stock)
           VALUES ($1, $2, $3, $4)
           RETURNING id`,
          ['ORDER-DETAILS-001', 'Studio Headphones', 2500, 5],
      );
      const productId = productResult.rows[0].id;

      const created = await request(app)
          .post('/orders')
          .set('Authorization', `Bearer ${token}`)
          .send({ items: [{ productId, quantity: 2 }] });

      assert.equal(created.status, 201);

      await db.query(
          'UPDATE products SET price_cents = $2 WHERE id = $1',
          [productId, 4000],
      );

      const response = await request(app)
          .get(`/orders/${created.body.id}`)
          .set('Authorization', `Bearer ${token}`);

      assert.equal(response.status, 200);
      assert.equal(response.body.id, created.body.id);
      assert.equal(response.body.totalCents, 5000);
      assert.deepEqual(response.body.items, [
          {
              productId,
              name: 'Studio Headphones',
              quantity: 2,
              unitPriceCents: 2500,
          },
      ]);
  });

  test('prevents a customer from reading another customer’s order', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const ownerToken = await login(app);
      const otherToken = await login(app, 'other@example.com');

      const created = await request(app)
          .post('/orders')
          .set('Authorization', `Bearer ${ownerToken}`)
          .send({
              items: [{ productId: 1, quantity: 1 }],
          });

      assert.equal(created.status, 201);

      const response = await request(app)
          .get(`/orders/${created.body.id}`)
          .set('Authorization', `Bearer ${otherToken}`);

      assert.equal(response.status, 404);
      assert.deepEqual(response.body, {
          error: 'Order not found.',
      });
  });

  test('creates only one order for concurrent requests with the same key', async (t) => {
      const databaseUrl = process.env.DATABASE_URL!;
      const { app, close } = buildApp(databaseUrl);
      const db = new Pool({ connectionString: databaseUrl });

      t.after(close);
      t.after(() => db.end());

      const adminToken = await login(app, 'admin@example.com');
      const customerToken = await login(app);

      const product = await request(app)
          .post('/products')
          .set('Authorization', `Bearer ${adminToken}`)
          .send({
              sku: 'IDEMPOTENCY-001',
              name: 'Idempotency test product',
              priceCents: 2500,
              stock: 3,
          });

      assert.equal(product.status, 201);

      const payload = {
          items: [{ productId: product.body.id, quantity: 1 }],
      };

      const key = 'e4a011b5-4d7e-4f31-8ea5-1791caf54087';

      const responses = await Promise.all([
          request(app)
              .post('/orders')
              .set('Authorization', `Bearer ${customerToken}`)
              .set('Idempotency-Key', key)
              .send(payload),

          request(app)
              .post('/orders')
              .set('Authorization', `Bearer ${customerToken}`)
              .set('Idempotency-Key', key)
              .send(payload),
      ]);

      assert.equal(responses[0].status, 201);
      assert.equal(responses[1].status, 201);
      assert.deepEqual(responses[0].body, responses[1].body);

      const result = await db.query(
          'SELECT stock FROM products WHERE id = $1',
          [product.body.id],
      );

      assert.equal(result.rows[0].stock, 2);
  });

  test('creates an order with pending payment', async (t) => {
      const databaseUrl = process.env.DATABASE_URL!;
      const { app, close } = buildApp(databaseUrl);
      const db = new Pool({ connectionString: databaseUrl });

      t.after(close);
      t.after(() => db.end());

      const token = await login(app);

      const productResult = await db.query<{ id: number }>(
          `INSERT INTO products (sku, name, price_cents, stock)
           VALUES ($1, $2, $3, $4)
           RETURNING id`,
          ['PAYMENT-PENDING-001', 'Payment test product', 2500, 1],
      );

      const response = await request(app)
          .post('/orders')
          .set('Authorization', `Bearer ${token}`)
          .send({
              items: [{
                  productId: productResult.rows[0].id,
                  quantity: 1,
              }],
          });

      assert.equal(response.status, 201);

      const result = await db.query<{ payment_status: string }>(
          'SELECT payment_status FROM orders WHERE id = $1',
          [response.body.id],
      );

      assert.equal(result.rows[0].payment_status, 'pending');
  });
});
