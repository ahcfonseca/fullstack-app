import assert from 'node:assert/strict';
import test, { before, describe } from 'node:test';
import { Pool } from 'pg';
import request from 'supertest';
import { buildApp } from '../../app.js';
import { processPaymentEvent } from './payments.service.js';
import { resetTestDatabase } from '../../test/setup.js';
import { login } from '../../test/helpers.js';

describe('Payments', { concurrency: false }, () => {
  before(resetTestDatabase);

  test('marks an order as paid after a payment event', async (t) => {
      const db = new Pool({
          connectionString: process.env.DATABASE_URL!,
      });

      t.after(() => db.end());

      const orderResult = await db.query<{ id: number }>(
          `INSERT INTO orders (customer_id, total_cents)
           SELECT id, $1 FROM users WHERE email = $2
           RETURNING id`,
          [2500, 'customer@example.com'],
      );

      const orderId = orderResult.rows[0].id;

      await processPaymentEvent(db, 'payment-success-001', orderId);

      const result = await db.query<{ payment_status: string }>(
          'SELECT payment_status FROM orders WHERE id = $1',
          [orderId],
      );

      assert.equal(result.rows[0].payment_status, 'paid');
  });

  test('processes a repeated payment event only once', async (t) => {
      const db = new Pool({
          connectionString: process.env.DATABASE_URL!,
      });

      t.after(() => db.end());

      const orderResult = await db.query<{ id: number }>(
          `INSERT INTO orders (customer_id, total_cents)
           SELECT id, $1 FROM users WHERE email = $2
           RETURNING id`,
          [2500, 'customer@example.com'],
      );

      const orderId = orderResult.rows[0].id;
      const eventId = 'payment-repeated-001';

      await processPaymentEvent(db, eventId, orderId);
      await processPaymentEvent(db, eventId, orderId);

      const events = await db.query<{ count: number }>(
          `SELECT COUNT(*)::integer AS count
           FROM payment_events
           WHERE event_id = $1`,
          [eventId],
      );

      assert.equal(events.rows[0].count, 1);

      const order = await db.query<{ payment_status: string }>(
          'SELECT payment_status FROM orders WHERE id = $1',
          [orderId],
      );

      assert.equal(order.rows[0].payment_status, 'paid');
  });

  test('rejects a payment event reused for another order', async (t) => {
      const db = new Pool({
          connectionString: process.env.DATABASE_URL!,
      });

      t.after(() => db.end());

      const result = await db.query<{ id: number }>(
          `INSERT INTO orders (customer_id, total_cents)
           SELECT id, 2500
           FROM users
           WHERE email = $1
           UNION ALL
           SELECT id, 3500
           FROM users
           WHERE email = $1
           RETURNING id`,
          ['customer@example.com'],
      );

      const [firstOrder, secondOrder] = result.rows;
      const eventId = 'payment-conflict-001';

      await processPaymentEvent(db, eventId, firstOrder.id);

      await assert.rejects(
          () => processPaymentEvent(db, eventId, secondOrder.id),
          { message: 'Payment event belongs to a different order.' },
      );

      const secondOrderResult = await db.query<{
          payment_status: string;
      }>(
          'SELECT payment_status FROM orders WHERE id = $1',
          [secondOrder.id],
      );

      assert.equal(
          secondOrderResult.rows[0].payment_status,
          'pending',
      );
  });

  test('does not save a payment event for a nonexistent order', async (t) => {
      const db = new Pool({
          connectionString: process.env.DATABASE_URL!,
      });

      t.after(() => db.end());

      const eventId = 'payment-missing-order-001';

      await assert.rejects(
          () => processPaymentEvent(db, eventId, 2147483647),
          { code: '23503' },
      );

      const result = await db.query<{ count: number }>(
          `SELECT COUNT(*)::integer AS count
           FROM payment_events
           WHERE event_id = $1`,
          [eventId],
      );

      assert.equal(result.rows[0].count, 0);
  });

  test('handles concurrent deliveries of the same payment event', async (t) => {
      const db = new Pool({
          connectionString: process.env.DATABASE_URL!,
      });

      t.after(() => db.end());

      const orderResult = await db.query<{ id: number }>(
          `INSERT INTO orders (customer_id, total_cents)
           SELECT id, $1 FROM users WHERE email = $2
           RETURNING id`,
          [2500, 'customer@example.com'],
      );

      const orderId = orderResult.rows[0].id;
      const eventId = 'payment-concurrent-001';

      await Promise.all([
          processPaymentEvent(db, eventId, orderId),
          processPaymentEvent(db, eventId, orderId),
      ]);

      const events = await db.query<{ count: number }>(
          `SELECT COUNT(*)::integer AS count
           FROM payment_events
           WHERE event_id = $1`,
          [eventId],
      );

      assert.equal(events.rows[0].count, 1);

      const order = await db.query<{ payment_status: string }>(
          'SELECT payment_status FROM orders WHERE id = $1',
          [orderId],
      );

      assert.equal(order.rows[0].payment_status, 'paid');
  });

  test('prevents a customer from simulating a payment', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const token = await login(app);

      const response = await request(app)
          .post('/payments/simulate')
          .set('Authorization', `Bearer ${token}`)
          .send({
              eventId: 'payment-forbidden-001',
              orderId: 1,
          });

      assert.equal(response.status, 403);
  });

  test('allows an admin to simulate a payment', async (t) => {
      const databaseUrl = process.env.DATABASE_URL!;
      const { app, close } = buildApp(databaseUrl);
      const db = new Pool({ connectionString: databaseUrl });

      t.after(close);
      t.after(() => db.end());

      const token = await login(app, 'admin@example.com');

      const orderResult = await db.query<{ id: number }>(
          `INSERT INTO orders (customer_id, total_cents)
           SELECT id, $1 FROM users WHERE email = $2
           RETURNING id`,
          [2500, 'customer@example.com'],
      );

      const orderId = orderResult.rows[0].id;

      const response = await request(app)
          .post('/payments/simulate')
          .set('Authorization', `Bearer ${token}`)
          .send({
              eventId: 'payment-admin-001',
              orderId,
          });

      assert.equal(response.status, 204);

      const result = await db.query<{ payment_status: string }>(
          'SELECT payment_status FROM orders WHERE id = $1',
          [orderId],
      );

      assert.equal(result.rows[0].payment_status, 'paid');
  });

  test('rejects invalid payment event data', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const token = await login(app, 'admin@example.com');

      const response = await request(app)
          .post('/payments/simulate')
          .set('Authorization', `Bearer ${token}`)
          .send({
              eventId: '',
              orderId: 0,
          });

      assert.equal(response.status, 400);
      assert.equal(
          response.body.error,
          'Invalid payment event data.',
      );
  });

  test('requires authentication to simulate a payment', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const response = await request(app)
          .post('/payments/simulate')
          .send({
              eventId: 'payment-unauthenticated-001',
              orderId: 1,
          });

      assert.equal(response.status, 401);
  });

  test('returns 404 when simulating payment for a nonexistent order', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const token = await login(app, 'admin@example.com');

      const response = await request(app)
          .post('/payments/simulate')
          .set('Authorization', `Bearer ${token}`)
          .send({
              eventId: 'payment-route-missing-order-001',
              orderId: 2147483647,
          });

      assert.equal(response.status, 404);
      assert.equal(response.body.error, 'Order not found.');
  });

  test('returns 409 when a payment event is reused for another order', async (t) => {
      const databaseUrl = process.env.DATABASE_URL!;
      const { app, close } = buildApp(databaseUrl);
      const db = new Pool({ connectionString: databaseUrl });

      t.after(close);
      t.after(() => db.end());

      const token = await login(app, 'admin@example.com');
      const orderIds: number[] = [];

      for (let index = 0; index < 2; index++) {
          const result = await db.query<{ id: number }>(
              `INSERT INTO orders (customer_id, total_cents)
               SELECT id, $1 FROM users WHERE email = $2
               RETURNING id`,
              [2500, 'customer@example.com'],
          );
          orderIds.push(result.rows[0].id);
      }

      const eventId = 'payment-route-conflict-001';

      const first = await request(app)
          .post('/payments/simulate')
          .set('Authorization', `Bearer ${token}`)
          .send({ eventId, orderId: orderIds[0] });

      assert.equal(first.status, 204);

      const second = await request(app)
          .post('/payments/simulate')
          .set('Authorization', `Bearer ${token}`)
          .send({ eventId, orderId: orderIds[1] });

      assert.equal(second.status, 409);
      assert.equal(
          second.body.error,
          'Payment event belongs to a different order.',
      );

      const order = await db.query<{ payment_status: string }>(
          'SELECT payment_status FROM orders WHERE id = $1',
          [orderIds[1]],
      );

      assert.equal(order.rows[0].payment_status, 'pending');

      const event = await db.query<{ order_id: number }>(
          'SELECT order_id FROM payment_events WHERE event_id = $1',
          [eventId],
      );

      assert.equal(event.rows.length, 1);
      assert.equal(event.rows[0].order_id, orderIds[0]);
  });

  test('does not expose payment simulation in production', async (t) => {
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

      const token = await login(app, 'admin@example.com');

      const response = await request(app)
          .post('/payments/simulate')
          .set('Authorization', `Bearer ${token}`)
          .send({
              eventId: 'payment-production-disabled-001',
              orderId: 1,
          });

      assert.equal(response.status, 404);
  });

  test('accepts repeated payment events through the simulation route', async (t) => {
      const databaseUrl = process.env.DATABASE_URL!;
      const { app, close } = buildApp(databaseUrl);
      const db = new Pool({ connectionString: databaseUrl });

      t.after(close);
      t.after(() => db.end());

      const token = await login(app, 'admin@example.com');
      const orderResult = await db.query<{ id: number }>(
          `INSERT INTO orders (customer_id, total_cents)
           SELECT id, $1 FROM users WHERE email = $2
           RETURNING id`,
          [2500, 'customer@example.com'],
      );

      const orderId = orderResult.rows[0].id;
      const eventId = 'payment-route-repeated-001';

      for (let delivery = 0; delivery < 2; delivery++) {
          const response = await request(app)
              .post('/payments/simulate')
              .set('Authorization', `Bearer ${token}`)
              .send({ eventId, orderId });

          assert.equal(response.status, 204);
      }

      const events = await db.query<{ order_id: number }>(
          'SELECT order_id FROM payment_events WHERE event_id = $1',
          [eventId],
      );

      assert.equal(events.rows.length, 1);
      assert.equal(events.rows[0].order_id, orderId);

      const order = await db.query<{ payment_status: string }>(
          'SELECT payment_status FROM orders WHERE id = $1',
          [orderId],
      );

      assert.equal(order.rows[0].payment_status, 'paid');
  });
});
