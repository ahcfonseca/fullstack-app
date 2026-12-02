import assert from 'node:assert/strict';
import test, { before, describe } from 'node:test';
import * as argon2 from 'argon2';
import { createHash } from 'node:crypto';
import { Pool } from 'pg';
import request from 'supertest';
import { buildApp } from '../../app.js';
import { consumeLoginOriginAttempt } from './login-origin-attempts.js';
import { resetTestDatabase } from '../../test/setup.js';
import { login } from '../../test/helpers.js';

describe('Authentication', { concurrency: false }, () => {
  before(resetTestDatabase);

  test('limits login attempts from the same origin', async (t) => {
      const db = new Pool({ connectionString: process.env.DATABASE_URL! });
      t.after(() => db.end());

      const origin = '192.0.2.100';

      for (let attempt = 0; attempt < 30; attempt++) {
          const result = await consumeLoginOriginAttempt(db, origin);
          assert.equal(result.allowed, true);
      }

      const blocked = await consumeLoginOriginAttempt(db, origin);

      assert.equal(blocked.allowed, false);
      assert.ok(Number.isInteger(blocked.retryAfter));
      assert.ok(blocked.retryAfter >= 1);
      assert.ok(blocked.retryAfter <= 15 * 60);
  });

  test('resets the login origin limit after its window expires', async (t) => {
      const db = new Pool({ connectionString: process.env.DATABASE_URL! });
      t.after(() => db.end());

      const origin = '192.0.2.101';
      const originKey = createHash('sha256').update(origin).digest('hex');

      await db.query(
          `INSERT INTO login_origin_attempts
              (origin_key, attempt_count, expires_at)
           VALUES ($1, 31, CURRENT_TIMESTAMP - INTERVAL '1 second')`,
          [originKey],
      );

      const result = await consumeLoginOriginAttempt(db, origin);

      assert.equal(result.allowed, true);
      assert.ok(result.retryAfter >= 1);
      assert.ok(result.retryAfter <= 15 * 60);

      const stored = await db.query<{
          attempt_count: number;
          active: boolean;
      }>(
          `SELECT attempt_count, expires_at > CURRENT_TIMESTAMP AS active
           FROM login_origin_attempts
           WHERE origin_key = $1`,
          [originKey],
      );

      assert.equal(stored.rows[0].attempt_count, 1);
      assert.equal(stored.rows[0].active, true);
  });

  test('isolates login limits between origins', async (t) => {
      const db = new Pool({ connectionString: process.env.DATABASE_URL! });
      t.after(() => db.end());

      const blockedOrigin = '192.0.2.102';
      const originKey = createHash('sha256').update(blockedOrigin).digest('hex');

      await db.query(
          `INSERT INTO login_origin_attempts
              (origin_key, attempt_count, expires_at)
           VALUES ($1, 31, CURRENT_TIMESTAMP + INTERVAL '15 minutes')`,
          [originKey],
      );

      const blocked = await consumeLoginOriginAttempt(db, blockedOrigin);
      const other = await consumeLoginOriginAttempt(db, '192.0.2.103');

      assert.equal(blocked.allowed, false);
      assert.equal(other.allowed, true);
  });

  test('shares the login origin limit between concurrent database pools', async (t) => {
      const connectionString = process.env.DATABASE_URL!;
      const firstDb = new Pool({ connectionString });
      const secondDb = new Pool({ connectionString });
      t.after(async () => {
          await Promise.all([firstDb.end(), secondDb.end()]);
      });

      const origin = '192.0.2.104';
      const originKey = createHash('sha256').update(origin).digest('hex');

      await firstDb.query(
          `INSERT INTO login_origin_attempts
              (origin_key, attempt_count, expires_at)
           VALUES ($1, 29, CURRENT_TIMESTAMP + INTERVAL '15 minutes')`,
          [originKey],
      );

      const results = await Promise.allSettled(
          Array.from({ length: 8 }, (_, index) =>
              consumeLoginOriginAttempt(index % 2 === 0 ? firstDb : secondDb, origin),
          ),
      );

      let allowedCount = 0;
      for (const result of results) {
          if (result.status === 'rejected') {
              throw result.reason;
          }
          if (result.value.allowed) allowedCount++;
      }

      assert.equal(allowedCount, 1);

      const stored = await firstDb.query<{ attempt_count: number }>(
          'SELECT attempt_count FROM login_origin_attempts WHERE origin_key = $1',
          [originKey],
      );
      assert.equal(stored.rows[0].attempt_count, 31);
  });

  test('shares the login limit between equivalent IPv6 representations', async (t) => {
      const db = new Pool({ connectionString: process.env.DATABASE_URL! });
      t.after(() => db.end());

      const compressedOrigin = '2001:db8::1';
      const expandedOrigin = '2001:0DB8:0000:0000:0000:0000:0000:0001';

      for (let attempt = 0; attempt < 30; attempt++) {
          const result = await consumeLoginOriginAttempt(db, compressedOrigin);
          assert.equal(result.allowed, true);
      }

      const blocked = await consumeLoginOriginAttempt(db, expandedOrigin);
      assert.equal(blocked.allowed, false);
  });

  test('logs in with valid credentials', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const response = await request(app)
          .post('/login')
          .send({
              email: 'customer@example.com',
              password: 'TestPassword123!',
          });

      assert.equal(response.status, 200);
      assert.match(response.body.token, /^[a-f0-9]{64}$/);
  });

  test('rejects an incorrect password', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const response = await request(app)
          .post('/login')
          .send({
              email: 'customer@example.com',
              password: 'WrongPassword123!',
          });

      assert.equal(response.status, 401);
      assert.deepEqual(response.body, {
          error: 'Invalid email or password.',
      });
  });

  test('rejects an unknown email', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const response = await request(app)
          .post('/login')
          .send({
              email: 'unknown@example.com',
              password: 'TestPassword123!',
          });

      assert.equal(response.status, 401);
      assert.deepEqual(response.body, {
          error: 'Invalid email or password.',
      });
  });

  test('rejects an expired session', async (t) => {
      const databaseUrl = process.env.DATABASE_URL!;
      const { app, close } = buildApp(databaseUrl);
      const db = new Pool({ connectionString: databaseUrl });

      t.after(close);
      t.after(() => db.end());

      const token = await login(app);

      const { createHash } = await import('node:crypto');
      const tokenHash = createHash('sha256')
          .update(token)
          .digest('hex');

      await db.query(
          `UPDATE sessions
       SET expires_at = CURRENT_TIMESTAMP - INTERVAL '1 minute'
       WHERE token_hash = $1`,
          [tokenHash],
      );

      const response = await request(app)
          .post('/orders')
          .set('Authorization', `Bearer ${token}`)
          .send({
              items: [{ productId: 1, quantity: 1 }],
          });

      assert.equal(response.status, 401);
      assert.deepEqual(response.body, {
          error: 'Invalid or expired session.',
      });
  });

  test('revokes the session on logout', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const token = await login(app);

      const response = await request(app)
          .post('/logout')
          .set('Authorization', `Bearer ${token}`);

      assert.equal(response.status, 204);

      const currentUser = await request(app)
          .get('/me')
          .set('Authorization', `Bearer ${token}`);

      assert.equal(currentUser.status, 401);
  });

  test('limits repeated failed login attempts', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const credentials = {
          email: 'rate-limit@example.com',
          password: 'WrongPassword123!',
      };

      for (let attempt = 0; attempt < 5; attempt++) {
          const response = await request(app)
              .post('/login')
              .send(credentials);

          assert.equal(response.status, 401);
      }

      const blocked = await request(app)
          .post('/login')
          .send(credentials);

      assert.equal(blocked.status, 429);
      assert.equal(blocked.body.error, 'Too many login attempts. Please try again later.');
      assert.ok(Number(blocked.headers['retry-after']) > 0);
  });

  test('resets failed login attempts after a successful login', async (t) => {
      const databaseUrl = process.env.DATABASE_URL!;
      const { app, close } = buildApp(databaseUrl);
      const db = new Pool({ connectionString: databaseUrl });
      t.after(close);
      t.after(() => db.end());

      const email = 'rate-reset@example.com';
      const passwordHash = await argon2.hash('TestPassword123!', {
          type: argon2.argon2id,
      });

      await db.query(
          `INSERT INTO users (email, password_hash, role)
           VALUES ($1, $2, $3)`,
          [email, passwordHash, 'customer'],
      );

      const credentials = {
          email,
          password: 'WrongPassword123!',
      };

      for (let attempt = 0; attempt < 4; attempt++) {
          const response = await request(app)
              .post('/login')
              .send(credentials);

          assert.equal(response.status, 401);
      }

      await login(app, credentials.email);

      for (let attempt = 0; attempt < 5; attempt++) {
          const response = await request(app)
              .post('/login')
              .send(credentials);

          assert.equal(response.status, 401);
      }

      const blocked = await request(app)
          .post('/login')
          .send(credentials);

      assert.equal(blocked.status, 429);
  });

  test('allows login attempts after the rate limit expires', async (t) => {
      const databaseUrl = process.env.DATABASE_URL!;
      const { app, close } = buildApp(databaseUrl);
      const db = new Pool({ connectionString: databaseUrl });

      t.after(close);
      t.after(() => db.end());

      const email = 'expired-limit@example.com';
      const { createHash } = await import('node:crypto');
      const accountKey = createHash('sha256')
          .update(email)
          .digest('hex');

      await db.query(
          `INSERT INTO login_attempts
         (account_key, attempt_count, expires_at)
       VALUES ($1, 6, CURRENT_TIMESTAMP - INTERVAL '1 minute')`,
          [accountKey],
      );

      const response = await request(app)
          .post('/login')
          .send({
              email,
              password: 'WrongPassword123!',
          });

      assert.equal(response.status, 401);

      const result = await db.query(
          `SELECT attempt_count,
              expires_at > CURRENT_TIMESTAMP AS active
       FROM login_attempts
       WHERE account_key = $1`,
          [accountKey],
      );

      assert.equal(result.rows[0].attempt_count, 1);
      assert.equal(result.rows[0].active, true);
  });

  test('shares the login limit across concurrent app instances', async (t) => {
      const databaseUrl = process.env.DATABASE_URL!;
      const first = buildApp(databaseUrl);
      const second = buildApp(databaseUrl);

      t.after(first.close);
      t.after(second.close);

      const credentials = {
          email: 'concurrent-limit@example.com',
          password: 'WrongPassword123!',
      };

      const responses = await Promise.all(
          Array.from({ length: 10 }, (_, index) =>
              request(index % 2 === 0 ? first.app : second.app)
                  .post('/login')
                  .send(credentials),
          ),
      );

      assert.equal(
          responses.filter((response) => response.status === 401).length,
          5,
      );

      assert.equal(
          responses.filter((response) => response.status === 429).length,
          5,
      );
  });

  test('requires a login origin when internal API protection is enabled', async (t) => {
      const internalApiKey = 'a'.repeat(64);
      const { app, close } = buildApp(process.env.DATABASE_URL!, {
          internalApiKey,
      });
      t.after(close);

      const response = await request(app)
          .post('/login')
          .set('X-Internal-Api-Key', internalApiKey)
          .send({
              email: 'customer@example.com',
              password: 'TestPassword123!',
          });

      assert.equal(response.status, 400);
      assert.deepEqual(response.body, {
          error: 'Login origin is required.',
      });
  });

  test('rejects invalid login origins on protected API requests', async (t) => {
      const internalApiKey = 'a'.repeat(64);
      const { app, close } = buildApp(process.env.DATABASE_URL!, {
          internalApiKey,
      });
      t.after(close);

      for (const origin of ['unknown', '192.0.2.1, 192.0.2.2', '999.1.1.1']) {
          const response = await request(app)
              .post('/login')
              .set('X-Internal-Api-Key', internalApiKey)
              .set('X-Login-Origin', origin)
              .send({
                  email: 'customer@example.com',
                  password: 'TestPassword123!',
              });

          assert.equal(response.status, 400);
          assert.deepEqual(response.body, {
              error: 'Invalid login origin.',
          });
      }
  });

  test('blocks login when the trusted origin has exhausted its limit', async (t) => {
      const connectionString = process.env.DATABASE_URL!;
      const internalApiKey = 'a'.repeat(64);
      const { app, close } = buildApp(connectionString, { internalApiKey });
      const db = new Pool({ connectionString });
      t.after(close);
      t.after(() => db.end());

      const beforeSessions = await db.query<{ count: number }>(
          `SELECT COUNT(*)::integer AS count
           FROM sessions
           WHERE user_id = (SELECT id FROM users WHERE email = $1)`,
          ['customer@example.com'],
      );

      const origin = '192.0.2.105';
      const originKey = createHash('sha256').update(origin).digest('hex');

      await db.query(
          `INSERT INTO login_origin_attempts
              (origin_key, attempt_count, expires_at)
           VALUES ($1, 30, CURRENT_TIMESTAMP + INTERVAL '15 minutes')`,
          [originKey],
      );

      const response = await request(app)
          .post('/login')
          .set('X-Internal-Api-Key', internalApiKey)
          .set('X-Login-Origin', origin)
          .send({
              email: 'customer@example.com',
              password: 'TestPassword123!',
          });

      assert.equal(response.status, 429);
      assert.deepEqual(response.body, {
          error: 'Too many login attempts. Please try again later.',
      });

      const retryAfter = Number(response.headers['retry-after']);
      assert.ok(Number.isInteger(retryAfter));
      assert.ok(retryAfter >= 1 && retryAfter <= 15 * 60);

      const sessions = await db.query<{ count: number }>(
          `SELECT COUNT(*)::integer AS count
           FROM sessions
           WHERE user_id = (SELECT id FROM users WHERE email = $1)`,
          ['customer@example.com'],
      );
      assert.equal(sessions.rows[0].count, beforeSessions.rows[0].count);
      assert.equal(Object.hasOwn(response.body, 'token'), false);
  });

  test('does not reset the origin limit after a successful login', async (t) => {
      const connectionString = process.env.DATABASE_URL!;
      const internalApiKey = 'a'.repeat(64);
      const { app, close } = buildApp(connectionString, { internalApiKey });
      const db = new Pool({ connectionString });
      t.after(close);
      t.after(() => db.end());

      const origin = '192.0.2.106';
      const originKey = createHash('sha256').update(origin).digest('hex');

      await db.query(
          `INSERT INTO login_origin_attempts
              (origin_key, attempt_count, expires_at)
           VALUES ($1, 29, CURRENT_TIMESTAMP + INTERVAL '15 minutes')`,
          [originKey],
      );

      const first = await request(app)
          .post('/login')
          .set('X-Internal-Api-Key', internalApiKey)
          .set('X-Login-Origin', origin)
          .send({
              email: 'customer@example.com',
              password: 'TestPassword123!',
          });

      assert.equal(first.status, 200);
      assert.equal(typeof first.body.token, 'string');

      const second = await request(app)
          .post('/login')
          .set('X-Internal-Api-Key', internalApiKey)
          .set('X-Login-Origin', origin)
          .send({
              email: 'other@example.com',
              password: 'TestPassword123!',
          });

      assert.equal(second.status, 429);
      assert.deepEqual(second.body, {
          error: 'Too many login attempts. Please try again later.',
      });

      const stored = await db.query<{ attempt_count: number }>(
          'SELECT attempt_count FROM login_origin_attempts WHERE origin_key = $1',
          [originKey],
      );
      assert.equal(stored.rows[0].attempt_count, 31);
  });
});
