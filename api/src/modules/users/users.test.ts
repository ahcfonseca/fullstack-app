import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test, { before, describe } from 'node:test';
import * as argon2 from 'argon2';
import { Pool } from 'pg';
import request from 'supertest';
import { buildApp } from '../../app.js';
import { resetTestDatabase } from '../../test/setup.js';
import { login } from '../../test/helpers.js';

describe('Users', { concurrency: false }, () => {
  before(resetTestDatabase);

  test('registers a customer and stores an Argon2id password hash', async (t) => {
      const databaseUrl = process.env.DATABASE_URL!;
      const { app, close } = buildApp(databaseUrl);
      const db = new Pool({ connectionString: databaseUrl });

      t.after(close);
      t.after(() => db.end());

      const email = 'new-customer@example.com';
      const password = 'RegistrationPassword123!';
      const response = await request(app)
          .post('/users')
          .send({ email, password });

      assert.equal(response.status, 201);
      assert.ok(Number.isInteger(response.body.id));
      assert.ok(response.body.id > 0);
      assert.deepEqual(response.body, {
          id: response.body.id,
          email,
          role: 'customer',
      });

      const result = await db.query<{
          email: string;
          role: string;
          password_hash: string;
      }>(
          'SELECT email, role, password_hash FROM users WHERE id = $1',
          [response.body.id],
      );

      assert.equal(result.rows.length, 1);
      const user = result.rows[0];
      assert.equal(user.email, email);
      assert.equal(user.role, 'customer');
      assert.match(user.password_hash, /^\$argon2id\$/);
      assert.equal(await argon2.verify(user.password_hash, password), true);
  });

  test('rejects registration with an already registered email', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const response = await request(app)
          .post('/users')
          .send({
              email: 'customer@example.com',
              password: 'RegistrationPassword123!',
          });

      assert.equal(response.status, 409);
      assert.deepEqual(response.body, {
          error: 'Email already registered.',
      });
  });

  test('registers only a customer when an admin role is requested', async (t) => {
      const databaseUrl = process.env.DATABASE_URL!;
      const { app, close } = buildApp(databaseUrl);
      const db = new Pool({ connectionString: databaseUrl });

      t.after(close);
      t.after(() => db.end());

      const email = 'role-test@example.com';
      const response = await request(app)
          .post('/users')
          .send({
              email,
              password: 'RegistrationPassword123!',
              role: 'admin',
          });

      assert.equal(response.status, 201);
      assert.deepEqual(response.body, {
          id: response.body.id,
          email,
          role: 'customer',
      });

      const result = await db.query<{ role: string }>(
          'SELECT role FROM users WHERE email = $1',
          [email],
      );

      assert.equal(result.rows.length, 1);
      assert.equal(result.rows[0].role, 'customer');
  });

  for (const { name, email, password } of [
      {
          name: 'an invalid email',
          email: 'invalid-email',
          password: 'RegistrationPassword123!',
      },
      {
          name: 'a password shorter than 15 characters',
          email: 'short-password@example.com',
          password: 'a'.repeat(14),
      },
  ]) {
      test(`rejects registration with ${name} without creating a user`, async (t) => {
          const databaseUrl = process.env.DATABASE_URL!;
          const { app, close } = buildApp(databaseUrl);
          const db = new Pool({ connectionString: databaseUrl });

          t.after(close);
          t.after(() => db.end());

          const response = await request(app)
              .post('/users')
              .send({ email, password });

          assert.equal(response.status, 400);
          assert.deepEqual(response.body, {
              error: 'Invalid registration data.',
          });

          const result = await db.query<{ count: number }>(
              'SELECT COUNT(*)::integer AS count FROM users WHERE email = $1',
              [email],
          );

          assert.equal(result.rows[0].count, 0);
      });
  }

  test('normalizes registration emails and rejects duplicates with different casing', async (t) => {
      const databaseUrl = process.env.DATABASE_URL!;
      const { app, close } = buildApp(databaseUrl);
      const db = new Pool({ connectionString: databaseUrl });

      t.after(close);
      t.after(() => db.end());

      const email = 'normalized-customer@example.com';
      const password = 'RegistrationPassword123!';
      const created = await request(app)
          .post('/users')
          .send({
              email: '  Normalized-Customer@Example.COM  ',
              password,
          });

      assert.equal(created.status, 201);
      assert.equal(created.body.email, email);

      const duplicate = await request(app)
          .post('/users')
          .send({
              email: 'NORMALIZED-CUSTOMER@EXAMPLE.COM',
              password,
          });

      assert.equal(duplicate.status, 409);
      assert.deepEqual(duplicate.body, {
          error: 'Email already registered.',
      });

      const result = await db.query<{ email: string }>(
          'SELECT email FROM users WHERE lower(trim(email)) = $1',
          [email],
      );

      assert.deepEqual(result.rows, [{ email }]);
  });

  test('allows a registered customer to sign in and read their profile', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const email = 'registration-login@example.com';
      const password = 'RegistrationPassword123!';
      const registered = await request(app)
          .post('/users')
          .send({ email, password });

      assert.equal(registered.status, 201);

      const signedIn = await request(app)
          .post('/login')
          .send({ email, password });

      assert.equal(signedIn.status, 200);
      assert.equal(typeof signedIn.body.token, 'string');

      const profile = await request(app)
          .get('/me')
          .set('Authorization', `Bearer ${signedIn.body.token}`);

      assert.equal(profile.status, 200);
      assert.deepEqual(profile.body, {
          id: registered.body.id,
          email,
          role: 'customer',
      });
  });

  test('limits registration to five attempts per trusted origin', async (t) => {
      const databaseUrl = process.env.DATABASE_URL!;
      const internalApiKey = 'a'.repeat(64);
      const { app, close } = buildApp(databaseUrl, { internalApiKey });
      const db = new Pool({ connectionString: databaseUrl });

      t.after(close);
      t.after(() => db.end());

      const emails = Array.from(
          { length: 6 },
          (_, index) => `registration-limit-${index}@example.com`,
      );

      for (const email of emails.slice(0, 5)) {
          const response = await request(app)
              .post('/users')
              .set('X-Internal-Api-Key', internalApiKey)
              .set('X-Registration-Origin', '192.0.2.120')
              .send({ email, password: 'RegistrationPassword123!' });

          assert.equal(response.status, 201);
      }

      const blocked = await request(app)
          .post('/users')
          .set('X-Internal-Api-Key', internalApiKey)
          .set('X-Registration-Origin', '192.0.2.120')
          .send({
              email: emails[5],
              password: 'RegistrationPassword123!',
          });

      assert.equal(blocked.status, 429);
      assert.deepEqual(blocked.body, {
          error: 'Too many registration attempts. Please try again later.',
      });

      const retryAfter = Number(blocked.headers['retry-after']);
      assert.ok(Number.isInteger(retryAfter));
      assert.ok(retryAfter >= 1 && retryAfter <= 15 * 60);

      const result = await db.query<{ email: string }>(
          'SELECT email FROM users WHERE email = ANY($1::text[]) ORDER BY email',
          [emails],
      );

      assert.deepEqual(result.rows, emails.slice(0, 5).map((email) => ({ email })));
  });

  test('requires a registration origin on protected API requests', async (t) => {
      const databaseUrl = process.env.DATABASE_URL!;
      const internalApiKey = 'a'.repeat(64);
      const { app, close } = buildApp(databaseUrl, { internalApiKey });
      const db = new Pool({ connectionString: databaseUrl });
      t.after(close);
      t.after(() => db.end());

      const email = 'missing-registration-origin@example.com';
      const response = await request(app)
          .post('/users')
          .set('X-Internal-Api-Key', internalApiKey)
          .send({ email, password: 'RegistrationPassword123!' });

      assert.equal(response.status, 400);
      assert.deepEqual(response.body, {
          error: 'Registration origin is required.',
      });

      const result = await db.query(
          'SELECT id FROM users WHERE email = $1',
          [email],
      );
      assert.equal(result.rows.length, 0);
  });

  test('rejects invalid registration origins on protected API requests', async (t) => {
      const databaseUrl = process.env.DATABASE_URL!;
      const internalApiKey = 'a'.repeat(64);
      const { app, close } = buildApp(databaseUrl, { internalApiKey });
      const db = new Pool({ connectionString: databaseUrl });
      t.after(close);
      t.after(() => db.end());

      const email = 'invalid-registration-origin@example.com';

      for (const origin of ['unknown', '192.0.2.1, 192.0.2.2', '999.1.1.1']) {
          const response = await request(app)
              .post('/users')
              .set('X-Internal-Api-Key', internalApiKey)
              .set('X-Registration-Origin', origin)
              .send({ email, password: 'RegistrationPassword123!' });

          assert.equal(response.status, 400);
          assert.deepEqual(response.body, {
              error: 'Invalid registration origin.',
          });
      }

      const result = await db.query(
          'SELECT id FROM users WHERE email = $1',
          [email],
      );
      assert.equal(result.rows.length, 0);
  });

  test('allows registration and resets the counter after the origin window expires', async (t) => {
      const databaseUrl = process.env.DATABASE_URL!;
      const internalApiKey = 'a'.repeat(64);
      const { app, close } = buildApp(databaseUrl, { internalApiKey });
      const db = new Pool({ connectionString: databaseUrl });
      t.after(close);
      t.after(() => db.end());

      const origin = '192.0.2.121';
      const originKey = createHash('sha256').update(origin).digest('hex');

      await db.query(
          `INSERT INTO registration_attempts
              (origin_key, attempt_count, expires_at)
           VALUES ($1, 6, CURRENT_TIMESTAMP - INTERVAL '1 minute')`,
          [originKey],
      );

      const email = 'expired-registration-window@example.com';
      const response = await request(app)
          .post('/users')
          .set('X-Internal-Api-Key', internalApiKey)
          .set('X-Registration-Origin', origin)
          .send({ email, password: 'RegistrationPassword123!' });

      assert.equal(response.status, 201);
      assert.equal(response.body.email, email);
      assert.equal(response.body.role, 'customer');

      const result = await db.query<{
          attemptCount: number;
          remainingSeconds: number;
      }>(
          `SELECT attempt_count AS "attemptCount",
                  EXTRACT(EPOCH FROM (expires_at - CURRENT_TIMESTAMP))::double precision
                      AS "remainingSeconds"
           FROM registration_attempts
           WHERE origin_key = $1`,
          [originKey],
      );

      assert.equal(result.rows.length, 1);
      assert.equal(result.rows[0].attemptCount, 1);
      assert.ok(result.rows[0].remainingSeconds > 0);
      assert.ok(result.rows[0].remainingSeconds <= 15 * 60);
  });

  test('returns the authenticated user', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const token = await login(app);

      const response = await request(app)
          .get('/me')
          .set('Authorization', `Bearer ${token}`);

      assert.equal(response.status, 200);
      assert.deepEqual(response.body, {
          id: 1,
          email: 'customer@example.com',
          role: 'customer',
      });
  });
});
