import assert from 'node:assert/strict';
import test, { before, describe } from 'node:test';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { runMigrations } from './migrations.js';
import { resetTestDatabase } from '../test/setup.js';

describe('Database migrations', { concurrency: false }, () => {
  before(resetTestDatabase);

  test('applies a migration and records its name', async (t) => {
      const connectionString = process.env.DATABASE_URL!;
      const schemaName = `migration_test_${randomUUID().replaceAll('-', '')}`;
      const adminDb = new Pool({ connectionString });
      const db = new Pool({
          connectionString,
          options: `-c search_path=${schemaName}`,
      });

      t.after(async () => {
          try {
              await db.end();
              await adminDb.query(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`);
          } finally {
              await adminDb.end();
          }
      });

      await adminDb.query(`CREATE SCHEMA "${schemaName}"`);

      await runMigrations(db, [
          {
              name: '001_create_probe.sql',
              sql: 'CREATE TABLE migration_probe (id integer PRIMARY KEY)',
          },
      ]);

      await db.query('INSERT INTO migration_probe (id) VALUES ($1)', [1]);

      const probe = await db.query<{ id: number }>(
          'SELECT id FROM migration_probe',
      );
      assert.deepEqual(probe.rows, [{ id: 1 }]);

      const migrations = await db.query<{ name: string }>(
          'SELECT name FROM schema_migrations ORDER BY name',
      );
      assert.deepEqual(migrations.rows, [{ name: '001_create_probe.sql' }]);
  });

  test('does not reapply completed migrations', async (t) => {
      const connectionString = process.env.DATABASE_URL!;
      const schemaName = `migration_test_${randomUUID().replaceAll('-', '')}`;
      const adminDb = new Pool({ connectionString });
      const db = new Pool({
          connectionString,
          options: `-c search_path=${schemaName}`,
      });

      t.after(async () => {
          try {
              await db.end();
              await adminDb.query(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`);
          } finally {
              await adminDb.end();
          }
      });

      await adminDb.query(`CREATE SCHEMA "${schemaName}"`);

      const migrations = [
          {
              name: '001_create_probe.sql',
              sql: 'CREATE TABLE migration_probe (id integer PRIMARY KEY)',
          },
          {
              name: '002_insert_probe.sql',
              sql: 'INSERT INTO migration_probe (id) VALUES (1)',
          },
      ];

      await runMigrations(db, migrations);
      await runMigrations(db, migrations);

      const probe = await db.query<{ id: number }>(
          'SELECT id FROM migration_probe ORDER BY id',
      );
      assert.deepEqual(probe.rows, [{ id: 1 }]);

      const applied = await db.query<{ name: string }>(
          'SELECT name FROM schema_migrations ORDER BY name',
      );
      assert.deepEqual(applied.rows, [
          { name: '001_create_probe.sql' },
          { name: '002_insert_probe.sql' },
      ]);
  });

  test('rolls back a failed migration without recording it', async (t) => {
      const connectionString = process.env.DATABASE_URL!;
      const schemaName = `migration_test_${randomUUID().replaceAll('-', '')}`;
      const adminDb = new Pool({ connectionString });
      const db = new Pool({
          connectionString,
          options: `-c search_path=${schemaName}`,
      });

      t.after(async () => {
          try {
              await db.end();
              await adminDb.query(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`);
          } finally {
              await adminDb.end();
          }
      });

      await adminDb.query(`CREATE SCHEMA "${schemaName}"`);

      await assert.rejects(
          () => runMigrations(db, [
              {
                  name: '001_failing_probe.sql',
                  sql: `CREATE TABLE migration_probe (id integer PRIMARY KEY);
                        INSERT INTO migration_probe (id) VALUES (1);
                        INSERT INTO migration_probe (id) VALUES (1);`,
              },
          ]),
          { code: '23505' },
      );

      const table = await db.query<{ table_name: string | null }>(
          'SELECT to_regclass($1)::text AS table_name',
          [`${schemaName}.migration_probe`],
      );
      assert.equal(table.rows[0].table_name, null);

      const applied = await db.query<{ name: string }>(
          'SELECT name FROM schema_migrations',
      );
      assert.deepEqual(applied.rows, []);
  });

  test('applies only pending migrations in filename order', async (t) => {
      const connectionString = process.env.DATABASE_URL!;
      const schemaName = `migration_test_${randomUUID().replaceAll('-', '')}`;
      const adminDb = new Pool({ connectionString });
      const db = new Pool({
          connectionString,
          options: `-c search_path=${schemaName}`,
      });

      t.after(async () => {
          try {
              await db.end();
              await adminDb.query(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`);
          } finally {
              await adminDb.end();
          }
      });

      await adminDb.query(`CREATE SCHEMA "${schemaName}"`);

      const firstMigration = {
          name: '001_create_probe.sql',
          sql: 'CREATE TABLE migration_probe (id integer PRIMARY KEY, value integer NOT NULL)',
      };

      await runMigrations(db, [firstMigration]);

      await runMigrations(db, [
          {
              name: '003_update_probe.sql',
              sql: 'UPDATE migration_probe SET value = value + 1 WHERE id = 1',
          },
          firstMigration,
          {
              name: '002_insert_probe.sql',
              sql: 'INSERT INTO migration_probe (id, value) VALUES (1, 10)',
          },
      ]);

      const probe = await db.query<{ id: number; value: number }>(
          'SELECT id, value FROM migration_probe',
      );
      assert.deepEqual(probe.rows, [{ id: 1, value: 11 }]);

      const applied = await db.query<{ name: string }>(
          'SELECT name FROM schema_migrations ORDER BY name',
      );
      assert.deepEqual(applied.rows, [
          { name: '001_create_probe.sql' },
          { name: '002_insert_probe.sql' },
          { name: '003_update_probe.sql' },
      ]);
  });

  test('serializes concurrent migration runners', async (t) => {
      const connectionString = process.env.DATABASE_URL!;
      const schemaName = `migration_test_${randomUUID().replaceAll('-', '')}`;
      const adminDb = new Pool({ connectionString });
      const firstDb = new Pool({
          connectionString,
          options: `-c search_path=${schemaName}`,
      });
      const secondDb = new Pool({
          connectionString,
          options: `-c search_path=${schemaName}`,
      });

      t.after(async () => {
          try {
              await Promise.all([firstDb.end(), secondDb.end()]);
              await adminDb.query(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`);
          } finally {
              await adminDb.end();
          }
      });

      await adminDb.query(`CREATE SCHEMA "${schemaName}"`);
      await runMigrations(firstDb, []);

      const migrations = [
          {
              name: '001_concurrent_probe.sql',
              sql: `SELECT pg_sleep(0.3);
                    CREATE TABLE migration_probe (id integer PRIMARY KEY);
                    INSERT INTO migration_probe (id) VALUES (1);`,
          },
      ];

      const results = await Promise.allSettled([
          runMigrations(firstDb, migrations),
          runMigrations(secondDb, migrations),
      ]);

      for (const result of results) {
          if (result.status === 'rejected') {
              throw result.reason;
          }
      }

      const probe = await firstDb.query<{ id: number }>(
          'SELECT id FROM migration_probe',
      );
      assert.deepEqual(probe.rows, [{ id: 1 }]);

      const applied = await firstDb.query<{ name: string }>(
          'SELECT name FROM schema_migrations',
      );
      assert.deepEqual(applied.rows, [
          { name: '001_concurrent_probe.sql' },
      ]);
  });
});
