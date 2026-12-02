import assert from 'node:assert/strict';
import test, { before, describe } from 'node:test';
import request from 'supertest';
import { buildApp } from '../../app.js';
import { resetTestDatabase } from '../../test/setup.js';
import { login } from '../../test/helpers.js';

describe('Users', { concurrency: false }, () => {
  before(resetTestDatabase);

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
