import assert from 'node:assert/strict';
import test, { before, describe } from 'node:test';
import { Pool } from 'pg';
import request from 'supertest';
import { buildApp } from '../app.js';
import { resetTestDatabase } from '../test/setup.js';
import { login } from '../test/helpers.js';

describe('Ecommerce expansion', { concurrency: false }, () => {
  before(resetTestDatabase);
  test('restricts product administration to administrators', async (t) => {
    const { app, close } = buildApp(process.env.DATABASE_URL!); t.after(close);
    assert.equal((await request(app).get('/admin/products')).status, 401);
    const token = await login(app);
    assert.equal((await request(app).get('/admin/products').set('Authorization', `Bearer ${token}`)).status, 403);
    assert.equal((await request(app).patch('/admin/products/1').set('Authorization', `Bearer ${token}`).send({})).status, 403);
  });
  test('edits and deactivates products without deleting order history', async (t) => {
    const { app, close } = buildApp(process.env.DATABASE_URL!); t.after(close);
    const customer = await login(app); const admin = await login(app, 'admin@example.com');
    const created = await request(app).post('/products').set('Authorization', `Bearer ${admin}`).send({ sku: 'EXPANSION-001', name: 'Expansion product', priceCents: 1200, stock: 3 });
    assert.equal(created.status, 201);
    const order = await request(app).post('/orders').set('Authorization', `Bearer ${customer}`).send({ items: [{ productId: created.body.id, quantity: 1 }] });
    assert.equal(order.status, 201);
    const input = { ...created.body, name: 'Edited expansion product', priceCents: 2000, active: false };
    const updated = await request(app).patch(`/admin/products/${created.body.id}`).set('Authorization', `Bearer ${admin}`).send(input);
    assert.equal(updated.status, 200); assert.equal(updated.body.active, false);
    const catalog = await request(app).get('/products');
    assert.ok(!catalog.body.items.some((item: { id: number }) => item.id === created.body.id));
    const adminList = await request(app).get('/admin/products').set('Authorization', `Bearer ${admin}`);
    assert.ok(adminList.body.items.some((item: { id: number; active: boolean }) => item.id === created.body.id && !item.active));
    const unavailable = await request(app).post('/orders').set('Authorization', `Bearer ${customer}`).send({ items: [{ productId: created.body.id, quantity: 1 }] });
    assert.equal(unavailable.status, 409);
    const history = await request(app).get(`/orders/${order.body.id}`).set('Authorization', `Bearer ${customer}`);
    assert.equal(history.status, 200); assert.equal(history.body.items[0].unitPriceCents, 1200);
    const enabled = await request(app).patch(`/admin/products/${created.body.id}`).set('Authorization', `Bearer ${admin}`).send({ ...input, active: true });
    assert.equal(enabled.status, 200);
  });
  test('edits only the authenticated profile and never changes its role', async (t) => {
    const { app, close } = buildApp(process.env.DATABASE_URL!); t.after(close);
    const token = await login(app);
    const updated = await request(app).patch('/profile').set('Authorization', `Bearer ${token}`).send({ displayName: 'Customer Name', email: 'customer@example.com', role: 'admin', id: 2 });
    assert.equal(updated.status, 200); assert.equal(updated.body.id, 1); assert.equal(updated.body.role, 'customer');
    assert.equal(updated.body.displayName, 'Customer Name');
    const duplicate = await request(app).patch('/profile').set('Authorization', `Bearer ${token}`).send({ displayName: 'Customer', email: 'other@example.com' });
    assert.equal(duplicate.status, 409);
    assert.equal((await request(app).patch('/profile').send({})).status, 401);
  });
  test('isolates wishlists and deduplicates their products', async (t) => {
    const { app, close } = buildApp(process.env.DATABASE_URL!); t.after(close);
    const token = await login(app); const other = await login(app, 'other@example.com');
    const created = await request(app).post('/wishlists').set('Authorization', `Bearer ${token}`).send({ name: 'My favorites', customerId: 2 });
    assert.equal(created.status, 201);
    const path = `/wishlists/${created.body.id}`;
    for (let i = 0; i < 2; i++) assert.equal((await request(app).put(`${path}/items/1`).set('Authorization', `Bearer ${token}`)).status, 204);
    const list = await request(app).get(path).set('Authorization', `Bearer ${token}`);
    assert.equal(list.body.items.length, 1);
    for (const method of ['get', 'delete'] as const) assert.equal((await request(app)[method](path).set('Authorization', `Bearer ${other}`)).status, 404);
    for (const method of ['put', 'delete'] as const) assert.equal((await request(app)[method](`${path}/items/1`).set('Authorization', `Bearer ${other}`)).status, 404);
    const others = await request(app).get('/wishlists').set('Authorization', `Bearer ${other}`);
    assert.deepEqual(others.body.items, []);
    assert.equal((await request(app).delete(`${path}/items/1`).set('Authorization', `Bearer ${token}`)).status, 204);
    assert.equal((await request(app).get(path).set('Authorization', `Bearer ${token}`)).body.items.length, 0);
    assert.equal((await request(app).delete(path).set('Authorization', `Bearer ${token}`)).status, 204);
    assert.equal((await request(app).get(path).set('Authorization', `Bearer ${token}`)).status, 404);
  });
  test('persists the customer cart with current prices and isolates other customers', async (t) => {
    const databaseUrl = process.env.DATABASE_URL!;
    const { app, close } = buildApp(databaseUrl); t.after(close);
    const db = new Pool({ connectionString: databaseUrl }); t.after(() => db.end());
    const token = await login(app); const other = await login(app, 'other@example.com');
    assert.equal((await request(app).put('/cart').set('Authorization', `Bearer ${token}`).send({ items: [{ productId: 2, quantity: 2 }], customerId: 2 })).status, 204);
    await db.query('UPDATE products SET price_cents=450 WHERE id=2');
    const saved = await request(app).get('/cart').set('Authorization', `Bearer ${token}`);
    assert.equal(saved.body.items.length, 1); assert.equal(saved.body.items[0].quantity, 2); assert.equal(saved.body.items[0].product.priceCents, 450);
    const others = await request(app).get('/cart').set('Authorization', `Bearer ${other}`);
    assert.deepEqual(others.body.items, []);
    assert.equal((await request(app).put('/cart').set('Authorization', `Bearer ${token}`).send({ items: [{ productId: 2147483647, quantity: 1 }] })).status, 409);
    assert.equal((await request(app).get('/cart').set('Authorization', `Bearer ${token}`)).body.items[0].product.id, 2);
    const order = await request(app).post('/orders').set('Authorization', `Bearer ${token}`).send({ items: [{ productId: 2, quantity: 2 }] });
    assert.equal(order.status, 201); assert.equal(order.body.totalCents, 900);
    assert.deepEqual((await request(app).get('/cart').set('Authorization', `Bearer ${token}`)).body.items, []);
    assert.equal((await request(app).put('/cart').set('Authorization', `Bearer ${token}`).send({ items: [] })).status, 204);
    assert.deepEqual((await request(app).get('/cart').set('Authorization', `Bearer ${token}`)).body.items, []);
  });
  test('rejects invalid wishlist and cart input', async (t) => {
    const { app, close } = buildApp(process.env.DATABASE_URL!); t.after(close);
    const token = await login(app);
    assert.equal((await request(app).post('/wishlists').set('Authorization', `Bearer ${token}`).send({ name: ' ' })).status, 400);
    for (const items of [[{ productId: 1, quantity: 0 }], [{ productId: 1, quantity: 1 }, { productId: 1, quantity: 2 }]]) {
      assert.equal((await request(app).put('/cart').set('Authorization', `Bearer ${token}`).send({ items })).status, 400);
    }
    assert.equal((await request(app).get('/cart')).status, 401);
    assert.equal((await request(app).get('/wishlists')).status, 401);
  });

  test('groups variants and reserves and restores each SKU independently', async t => {
    const { app, close } = buildApp(process.env.DATABASE_URL!);
    t.after(close);
    const admin = 'Bearer ' + await login(app, 'admin@example.com');
    const user = 'Bearer ' + await login(app);
    const create = (body: object) => request(app).post('/products').set('Authorization', admin)
      .send({ name: 'Variant watch', stock: 2, priceCents: 100, ...body }).expect(201);
    const first = await create({ sku: 'TEST-SAGE', colorName: 'Sage', colorHex: '#869681' });
    const second = await create({ sku: 'TEST-GREEN', parentSku: 'TEST-SAGE',
      colorName: 'Green', colorHex: '#218259', priceCents: 200, stock: 1 });
    async function stocks() {
      const result = await request(app).get('/products?q=Variant%20watch').expect(200);
      assert.equal(result.body.items.length, 1);
      return result.body.items[0].variants.map((v: { stock: number }) => v.stock);
    }
    assert.deepEqual(await stocks(), [2, 1]);
    const items = [first, second].map(r => ({ variantId: r.body.id, quantity: 1 }));
    await request(app).put('/cart').set('Authorization', user).send({ items }).expect(204);
    const cart = await request(app).get('/cart').set('Authorization', user).expect(200);
    assert.deepEqual(cart.body.items.map((i: {product: {colorName: string}}) => i.product.colorName), ['Sage', 'Green']);
    const order = await request(app).post('/orders').set('Authorization', user).send({ items }).expect(201);
    assert.equal(order.body.totalCents, 300);
    assert.deepEqual(await stocks(), [1, 0]);
    await request(app).post('/orders').set('Authorization', user).send({ items }).expect(409);
    assert.deepEqual(await stocks(), [1, 0]);
    const url = '/orders/' + order.body.id;
    const detail = await request(app).get(url).set('Authorization', user).expect(200);
    assert.equal(detail.body.items[1].sku, 'TEST-GREEN');
    await request(app).post(url + '/cancel').set('Authorization', user);
    assert.deepEqual(await stocks(), [2, 1]);
  });
});
