import assert from 'node:assert/strict';
import test, { before, describe } from 'node:test';
import { loadConfig } from './env.js';
import { resetTestDatabase } from '../test/setup.js';

describe('Environment configuration', { concurrency: false }, () => {
  before(resetTestDatabase);

  test('requires an internal API key in production configuration', () => {
      const previousNodeEnv = process.env.NODE_ENV;
      const previousInternalKey = process.env.API_INTERNAL_KEY;

      try {
          process.env.NODE_ENV = 'production';
          delete process.env.API_INTERNAL_KEY;

          assert.throws(
              () => loadConfig(),
              { message: 'Invalid environment configuration: API_INTERNAL_KEY.' },
          );
      } finally {
          if (previousNodeEnv === undefined) {
              delete process.env.NODE_ENV;
          } else {
              process.env.NODE_ENV = previousNodeEnv;
          }

          if (previousInternalKey === undefined) {
              delete process.env.API_INTERNAL_KEY;
          } else {
              process.env.API_INTERNAL_KEY = previousInternalKey;
          }
      }
  });
});
