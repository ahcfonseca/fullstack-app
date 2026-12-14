import assert from 'node:assert/strict';
import test, { beforeEach, describe, type TestContext } from 'node:test';
import { Pool } from 'pg';
import request from 'supertest';
import { buildApp } from '../../app.js';
import { resetTestDatabase } from '../../test/setup.js';
import { login } from '../../test/helpers.js';
import { cancelOrder, createOrder } from './orders.service.js';
import { processPaymentEvent } from '../payments/payments.service.js';
import { PaymentEventConflict } from '../payments/payments.errors.js';
import {
    expireNextReservation, processNextOutboxEvent, recordOrderAuditEvent,
    retryDeadOutboxEvent, runOrderWorkerCycle,
} from './order-worker.js';

async function fixture(t: TestContext) {
    const db = new Pool({ connectionString: process.env.DATABASE_URL! });
    t.after(() => db.end());
    const order = await createOrder(db, 1, [{ productId: 1, quantity: 2 }], undefined, true);
    return { db, order };
}

async function expire(db: Pool, orderId: number) {
    await db.query("UPDATE orders SET reservation_expires_at = CURRENT_TIMESTAMP - INTERVAL '1 minute' WHERE id = $1", [orderId]);
}

describe('Order reservations and transactional outbox', { concurrency: false }, () => {
    beforeEach(resetTestDatabase);

    test('creates a bounded reservation only when explicitly enabled', async (t) => {
        const { db, order } = await fixture(t);
        const stored = await db.query<{ seconds: number }>(
            `SELECT EXTRACT(EPOCH FROM (reservation_expires_at - CURRENT_TIMESTAMP))::float8 AS seconds
             FROM orders WHERE id = $1`, [order.id],
        );
        assert.ok(stored.rows[0].seconds > 14 * 60);
        assert.ok(stored.rows[0].seconds <= 15 * 60);
        const unlimited = await createOrder(db, 1, [{ productId: 2, quantity: 1 }]);
        const other = await db.query('SELECT reservation_expires_at FROM orders WHERE id = $1', [unlimited.id]);
        assert.equal(other.rows[0].reservation_expires_at, null);
    });

    test('expires a reservation once across concurrent workers and exposes its final status', async (t) => {
        const { db, order } = await fixture(t);
        await expire(db, order.id);
        const other = new Pool({ connectionString: process.env.DATABASE_URL! });
        t.after(() => other.end());
        const outcomes = await Promise.all([expireNextReservation(db), expireNextReservation(other)]);
        assert.equal(outcomes.filter(Boolean).length, 1);
        assert.equal(await expireNextReservation(db), false);
        const stock = await db.query('SELECT stock FROM products WHERE id = 1');
        assert.equal(stock.rows[0].stock, 10);
        const { app, close } = buildApp(process.env.DATABASE_URL!);
        t.after(close);
        const token = await login(app);
        const details = await request(app).get(`/orders/${order.id}`).set('Authorization', `Bearer ${token}`);
        assert.equal(details.status, 200);
        assert.equal(details.body.orderStatus, 'expired');
        const cancel = await request(app).post(`/orders/${order.id}/cancel`).set('Authorization', `Bearer ${token}`);
        assert.equal(cancel.status, 409);
        assert.deepEqual(cancel.body, { error: 'Expired orders cannot be cancelled.' });
    });

    test('does not release stock twice when cancellation and expiration race', async (t) => {
        const { db, order } = await fixture(t);
        await expire(db, order.id);
        const [cancellation] = await Promise.all([cancelOrder(db, 1, order.id), expireNextReservation(db)]);
        assert.ok(['cancelled', 'expired'].includes(cancellation));
        const stored = await db.query('SELECT order_status FROM orders WHERE id = $1', [order.id]);
        assert.ok(['cancelled', 'expired'].includes(stored.rows[0].order_status));
        const stock = await db.query('SELECT stock FROM products WHERE id = 1');
        assert.equal(stock.rows[0].stock, 10);
    });

    test('never expires a paid order', async (t) => {
        const { db, order } = await fixture(t);
        await processPaymentEvent(db, 'paid-before-expiry', order.id);
        await expire(db, order.id);
        assert.equal(await expireNextReservation(db), false);
        const stock = await db.query('SELECT stock FROM products WHERE id = 1');
        assert.equal(stock.rows[0].stock, 8);
        const state = await db.query('SELECT order_status, payment_status FROM orders WHERE id = $1', [order.id]);
        assert.deepEqual(state.rows[0], { order_status: 'placed', payment_status: 'paid' });
    });

    test('rejects late payment even before the expiration worker runs', async (t) => {
        const { db, order } = await fixture(t);
        await expire(db, order.id);
        await assert.rejects(processPaymentEvent(db, 'late-payment', order.id), PaymentEventConflict);
        const events = await db.query('SELECT * FROM payment_events');
        assert.equal(events.rows.length, 0);
        assert.equal(await expireNextReservation(db), true);
    });

    test('keeps reservation state and outbox unchanged when stock restoration fails', async (t) => {
        const { db, order } = await fixture(t);
        await expire(db, order.id);
        await db.query('UPDATE products SET stock = 2147483647 WHERE id = 1');
        await assert.rejects(expireNextReservation(db), { code: '22003' });
        const state = await db.query('SELECT order_status FROM orders WHERE id = $1', [order.id]);
        assert.equal(state.rows[0].order_status, 'placed');
        const events = await db.query('SELECT event_type FROM order_outbox');
        assert.deepEqual(events.rows.map((event) => event.event_type), ['placed']);
    });

    test('retains events while the worker is stopped and drains them after restart', async (t) => {
        const { db, order } = await fixture(t);
        const stopped = await db.query('SELECT processed_at FROM order_outbox');
        assert.equal(stopped.rows.length, 1);
        assert.equal(stopped.rows[0].processed_at, null);
        await cancelOrder(db, 1, order.id);
        const result = await runOrderWorkerCycle(db);
        assert.equal(result.processed, 2);
        const audit = await db.query('SELECT event_type FROM order_audit_events ORDER BY event_id');
        assert.deepEqual(audit.rows.map((event) => event.event_type), ['placed', 'cancelled']);
        assert.equal((await runOrderWorkerCycle(db)).processed, 0);
    });

    test('deduplicates audit delivery across concurrent workers', async (t) => {
        const { db } = await fixture(t);
        const other = new Pool({ connectionString: process.env.DATABASE_URL! });
        t.after(() => other.end());
        const results = await Promise.all([processNextOutboxEvent(db), processNextOutboxEvent(other)]);
        assert.equal(results.filter((result) => result === 'processed').length, 1);
        const audit = await db.query('SELECT * FROM order_audit_events');
        assert.equal(audit.rows.length, 1);
    });

    test('recovers an event after a worker connection ends before commit', async (t) => {
        const { db } = await fixture(t);
        const interrupted = await db.connect();
        try {
            await interrupted.query('BEGIN');
            const claimed = await interrupted.query(
                'SELECT * FROM order_outbox ORDER BY id LIMIT 1 FOR UPDATE',
            );
            await recordOrderAuditEvent(interrupted, claimed.rows[0]);
        } finally {
            // Discarding the connection simulates a worker dying with an open transaction.
            interrupted.release(true);
        }
        assert.equal(await processNextOutboxEvent(db), 'processed');
        assert.equal((await db.query('SELECT * FROM order_audit_events')).rows.length, 1);
        assert.equal(await processNextOutboxEvent(db), 'idle');
    });

    test('repeated payment delivery does not enqueue duplicate paid events', async (t) => {
        const { db, order } = await fixture(t);
        await processPaymentEvent(db, 'repeated-outbox-payment', order.id);
        await processPaymentEvent(db, 'repeated-outbox-payment', order.id);
        const events = await db.query('SELECT event_type FROM order_outbox ORDER BY id');
        assert.deepEqual(events.rows.map((event) => event.event_type), ['placed', 'paid']);
    });

    test('rolls back task effects, retries with delay, and permits controlled replay after failure', async (t) => {
        const { db } = await fixture(t);
        const row = await db.query<{ id: string }>('SELECT id FROM order_outbox');
        const eventId = row.rows[0].id;
        for (let attempt = 1; attempt <= 5; attempt++) {
            await db.query('UPDATE order_outbox SET available_at = CURRENT_TIMESTAMP WHERE id = $1', [eventId]);
            const result = await processNextOutboxEvent(db, async (client, event) => {
                await recordOrderAuditEvent(client, event);
                throw new Error('Sensitive failure details must not be stored.');
            });
            assert.equal(result, attempt === 5 ? 'dead' : 'retry');
            const state = await db.query('SELECT * FROM order_outbox WHERE id = $1', [eventId]);
            assert.equal(state.rows[0].attempts, attempt);
            assert.equal(state.rows[0].last_error_code, 'TASK_FAILED');
            assert.equal(state.rows[0].processed_at, null);
            const audit = await db.query('SELECT * FROM order_audit_events');
            assert.equal(audit.rows.length, 0);
            assert.equal(await processNextOutboxEvent(db), 'idle');
        }
        assert.equal(await retryDeadOutboxEvent(db, eventId), true);
        assert.equal(await processNextOutboxEvent(db), 'processed');
        assert.equal(await retryDeadOutboxEvent(db, eventId), false);
        assert.equal((await db.query('SELECT * FROM order_audit_events')).rows.length, 1);
    });

    test('rolls back a failed checkout without publishing an outbox event', async (t) => {
        const db = new Pool({ connectionString: process.env.DATABASE_URL! });
        t.after(() => db.end());
        await assert.rejects(createOrder(db, 1, [{ productId: 1, quantity: 2 }, { productId: 2, quantity: 100 }]));
        assert.equal((await db.query('SELECT * FROM order_outbox')).rows.length, 0);
        assert.equal((await db.query('SELECT stock FROM products WHERE id = 1')).rows[0].stock, 10);
    });

    test('checkout replay does not enqueue the placed event twice', async (t) => {
        const db = new Pool({ connectionString: process.env.DATABASE_URL! });
        t.after(() => db.end());
        const items = [{ productId: 1, quantity: 2 }];
        const first = await createOrder(db, 1, items, 'outbox-replay', true);
        assert.deepEqual(await createOrder(db, 1, items, 'outbox-replay', true), first);
        assert.equal((await db.query('SELECT * FROM order_outbox')).rows.length, 1);
    });
});
