import assert from 'node:assert/strict';
import test, { before, describe } from 'node:test';
import { Pool } from 'pg';
import request from 'supertest';
import { buildApp } from '../../app.js';
import { resetTestDatabase } from '../../test/setup.js';
import { login } from '../../test/helpers.js';

describe('Products', { concurrency: false }, () => {
  before(resetTestDatabase);

  test('applies limit and offset to products', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const response = await request(app)
          .get('/products?limit=1&offset=1');

      assert.equal(response.status, 200);
      assert.deepEqual(response.body.items, [
          {
              id: 2,
              sku: 'PROD-002',
              name: 'Pen',
              description: '',
              category: 'other',
              imageUrl: null,
              priceCents: 300,
              stock: 50,
          },
      ]);
  });

  test('rejects a zero limit', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const response = await request(app).get('/products?limit=0');

      assert.equal(response.status, 400);
  });

  test('creates a product', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const adminToken = await login(app, 'admin@example.com');

      const product = {
          sku: 'TEST-001',
          name: 'Keyboard',
          priceCents: 15000,
          stock: 5,
      };

      const response = await request(app)
          .post('/products').set('Authorization', `Bearer ${adminToken}`)
          .send(product);

      assert.equal(response.status, 201);
      assert.ok(Number.isInteger(response.body.id));

      assert.deepEqual(response.body, {
          id: response.body.id,
          ...product,
          description: '',
          category: 'other',
          imageUrl: null,
      });

      const catalog = await request(app).get('/products');

      assert.equal(catalog.status, 200);
      assert.ok(
          catalog.body.items.some(
              (item: { id: number }) => item.id === response.body.id,
          ),
      );
  });

  test('rejects a duplicate SKU', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const adminToken = await login(app, 'admin@example.com');

      const response = await request(app)
          .post('/products').set('Authorization', `Bearer ${adminToken}`)
          .send({
              sku: 'PROD-001',
              name: 'Another product',
              priceCents: 2000,
              stock: 3,
          });

      assert.equal(response.status, 409);
      assert.deepEqual(response.body, {
          error: 'A product with this SKU already exists.',
      });
  });

  test('rejects negative stock', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const adminToken = await login(app, 'admin@example.com');

      const response = await request(app)
          .post('/products').set('Authorization', `Bearer ${adminToken}`)
          .send({
              sku: 'INVALID-001',
              name: 'Invalid product',
              priceCents: 2000,
              stock: -1,
          });

      assert.equal(response.status, 400);

      const catalog = await request(app).get('/products');

      assert.equal(catalog.status, 200);
      assert.equal(
          catalog.body.items.some(
              (item: { sku: string }) => item.sku === 'INVALID-001',
          ),
          false,
      );
  });

  test('searches products by name ignoring case', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const response = await request(app)
          .get('/products')
          .query({ q: 'NOTE' });

      assert.equal(response.status, 200);
      assert.deepEqual(response.body.items, [
          {
              id: 1,
              sku: 'PROD-001',
              name: 'Notebook',
              description: '',
              category: 'other',
              imageUrl: null,
              priceCents: 1500,
              stock: 10,
          },
      ]);
  });

  test('supports wildcards in product name searches', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const response = await request(app)
          .get('/products')
          .query({ q: 'N_te%' });

      assert.equal(response.status, 200);
      assert.deepEqual(response.body.items, [
          {
              id: 1,
              sku: 'PROD-001',
              name: 'Notebook',
              description: '',
              category: 'other',
              imageUrl: null,
              priceCents: 1500,
              stock: 10,
          },
      ]);
  });

  test('prevents a customer from adjusting stock', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const token = await login(app);

      const response = await request(app)
          .patch('/products/1/stock')
          .set('Authorization', `Bearer ${token}`)
          .send({ adjustment: 5 });

      assert.equal(response.status, 403);
      assert.deepEqual(response.body, {
          error: 'Admin access required.',
      });
  });

  test('allows an admin to adjust stock', async (t) => {
      const databaseUrl = process.env.DATABASE_URL!;
      const { app, close } = buildApp(databaseUrl);
      const db = new Pool({ connectionString: databaseUrl });

      t.after(close);

      const adminToken = await login(app, 'admin@example.com');
      t.after(() => db.end());

      const token = await login(app, 'admin@example.com');

      const product = await request(app)
          .post('/products').set('Authorization', `Bearer ${adminToken}`)
          .send({
              sku: 'ADMIN-STOCK-001',
              name: 'Stock adjustment product',
              priceCents: 1000,
              stock: 3,
          });

      assert.equal(product.status, 201);

      const response = await request(app)
          .patch(`/products/${product.body.id}/stock`)
          .set('Authorization', `Bearer ${token}`)
          .send({ adjustment: 5 });

      assert.equal(response.status, 200);
      assert.equal(response.body.stock, 8);

      const result = await db.query(
          'SELECT stock FROM products WHERE id = $1',
          [product.body.id],
      );

      assert.equal(result.rows[0].stock, 8);
  });

  test('rejects a stock adjustment below zero', async (t) => {
      const databaseUrl = process.env.DATABASE_URL!;
      const { app, close } = buildApp(databaseUrl);
      const db = new Pool({ connectionString: databaseUrl });

      t.after(close);

      const adminToken = await login(app, 'admin@example.com');
      t.after(() => db.end());

      const token = await login(app, 'admin@example.com');

      const product = await request(app)
          .post('/products').set('Authorization', `Bearer ${adminToken}`)
          .send({
              sku: 'ADMIN-STOCK-002',
              name: 'Limited stock product',
              priceCents: 1000,
              stock: 3,
          });

      assert.equal(product.status, 201);

      const response = await request(app)
          .patch(`/products/${product.body.id}/stock`)
          .set('Authorization', `Bearer ${token}`)
          .send({ adjustment: -4 });

      assert.equal(response.status, 409);

      const result = await db.query(
          'SELECT stock FROM products WHERE id = $1',
          [product.body.id],
      );

      assert.equal(result.rows[0].stock, 3);
  });

  test('creates a product with storefront details', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const adminToken = await login(app, 'admin@example.com');

      const product = {
          sku: 'DETAILS-001',
          name: 'Studio headphones',
          priceCents: 24900,
          stock: 5,
          description: 'Wireless, without limits.',
          category: 'audio',
          imageUrl: '/images/headphones.png',
      };

      const created = await request(app)
          .post('/products').set('Authorization', `Bearer ${adminToken}`)
          .send(product);

      assert.equal(created.status, 201);
      assert.ok(Number.isInteger(created.body.id));
      assert.deepEqual(created.body, {
          id: created.body.id,
          ...product,
      });

      const catalog = await request(app)
          .get('/products')
          .query({ q: product.name });

      assert.equal(catalog.status, 200);
      assert.deepEqual(catalog.body.items, [created.body]);
  });

  test('rejects an invalid product category', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const adminToken = await login(app, 'admin@example.com');

      const response = await request(app)
          .post('/products').set('Authorization', `Bearer ${adminToken}`)
          .send({
              sku: 'INVALID-CATEGORY-001',
              name: 'Invalid category product',
              priceCents: 1000,
              stock: 5,
              category: 'invalid',
          });

      assert.equal(response.status, 400);
      assert.equal(response.body.error, 'Invalid product details.');

      const catalog = await request(app)
          .get('/products')
          .query({ q: 'Invalid category product' });

      assert.equal(catalog.status, 200);
      assert.deepEqual(catalog.body.items, []);
  });

  test('rejects product creation without authentication', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const response = await request(app)
          .post('/products')
          .send({
              sku: 'UNAUTHORIZED-001',
              name: 'Unauthorized product',
              priceCents: 1000,
              stock: 5,
          });

      assert.equal(response.status, 401);
  });

  test('prevents a customer from creating products', async (t) => {
      const { app, close } = buildApp(process.env.DATABASE_URL!);
      t.after(close);

      const token = await login(app);

      const response = await request(app)
          .post('/products')
          .set('Authorization', `Bearer ${token}`)
          .send({
              sku: 'FORBIDDEN-001',
              name: 'Forbidden product',
              priceCents: 1000,
              stock: 5,
          });

      assert.equal(response.status, 403);
      assert.deepEqual(response.body, {
          error: 'Admin access required.',
      });
  });
});
