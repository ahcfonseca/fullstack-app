import * as argon2 from 'argon2';
import type { Express } from 'express';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import test, { before } from 'node:test';
import { Pool } from 'pg';
import request from 'supertest';
import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { consumeLoginOriginAttempt } from './modules/auth/login-origin-attempts.js';
import { processPaymentEvent } from './payments.js';
import { runMigrations } from './migrations.js';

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

before(async () => {
    const databaseUrl = process.env.DATABASE_URL;

    if (!databaseUrl || new URL(databaseUrl).pathname !== '/b2b_test') {
        throw new Error('Tests must use the b2b_test database.');
    }

    const db = new Pool({ connectionString: databaseUrl });

    try {
        await db.query(
            'TRUNCATE TABLE login_origin_attempts, payment_events, idempotency_keys, login_attempts, sessions, order_items, orders, products, users RESTART IDENTITY',
        );
        const passwordHash = await argon2.hash('TestPassword123!', {
            type: argon2.argon2id,
        });

        await db.query(
            `INSERT INTO users (email, password_hash, role)
   VALUES ($1, $2, $3), ($4, $5, $6), ($7, $8, $9)`,
            [
                'customer@example.com', passwordHash, 'customer',
                'other@example.com', passwordHash, 'customer',
                'admin@example.com', passwordHash, 'admin',
            ],
        );

        await db.query(
            `INSERT INTO products (sku, name, price_cents, stock)
       VALUES ($1, $2, $3, $4), ($5, $6, $7, $8)`,
            ['PROD-001', 'Notebook', 1500, 10, 'PROD-002', 'Pen', 300, 50],
        );
    } finally {
        await db.end();
    }
});

async function login(
    app: Express,
    email = 'customer@example.com',
): Promise<string> {
    const response = await request(app)
        .post('/login')
        .send({
            email,
            password: 'TestPassword123!',
        });

    assert.equal(response.status, 200);
    assert.equal(typeof response.body.token, 'string');

    return response.body.token;
}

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

test('returns a safe JSON error for malformed JSON', async (t) => {
    const { app, close } = buildApp(process.env.DATABASE_URL!);
    t.after(close);

    const response = await request(app)
        .post('/login')
        .set('Content-Type', 'application/json')
        .send('{"email":');

    assert.equal(response.status, 400);
    assert.deepEqual(response.body, {
        error: 'Invalid JSON body.',
    });
});

test('rejects oversized JSON bodies', async (t) => {
    const { app, close } = buildApp(process.env.DATABASE_URL!);
    t.after(close);

    const response = await request(app)
        .post('/login')
        .send({
            email: 'customer@example.com',
            password: 'x'.repeat(20 * 1024),
        });

    assert.equal(response.status, 413);
    assert.deepEqual(response.body, {
        error: 'Request body is too large.',
    });
});

test('sets security headers on API responses', async (t) => {
    const { app, close } = buildApp(process.env.DATABASE_URL!);
    t.after(close);

    const response = await request(app).get('/health');

    assert.equal(response.status, 200);
    assert.equal(response.headers['x-content-type-options'], 'nosniff');
    assert.equal(response.headers['x-powered-by'], undefined);
    assert.ok(response.headers['content-security-policy']);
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

test('rejects an idempotency key reused with different quantities', async (t) => {
    const { app, close } = buildApp(process.env.DATABASE_URL!);
    t.after(close);

    const adminToken = await login(app, 'admin@example.com');
    const customerToken = await login(app);

    const product = await request(app)
        .post('/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
            sku: 'IDEMPOTENCY-CONFLICT-001',
            name: 'Idempotency conflict product',
            priceCents: 1000,
            stock: 5,
        });

    assert.equal(product.status, 201);

    const key = 'f8024121-d12b-40a3-8380-533ca782fd98';

    const first = await request(app)
        .post('/orders')
        .set('Authorization', `Bearer ${customerToken}`)
        .set('Idempotency-Key', key)
        .send({
            items: [{ productId: product.body.id, quantity: 1 }],
        });

    assert.equal(first.status, 201);

    const repeated = await request(app)
        .post('/orders')
        .set('Authorization', `Bearer ${customerToken}`)
        .set('Idempotency-Key', key)
        .send({
            items: [{ productId: product.body.id, quantity: 2 }],
        });

    assert.equal(repeated.status, 409);
    assert.deepEqual(repeated.body, {
        code: 'IDEMPOTENCY_CONFLICT',
        error: 'Idempotency key was already used for a different order.',
    });

    const catalog = await request(app)
        .get('/products')
        .query({ q: 'Idempotency conflict product' });

    assert.equal(catalog.status, 200);
    assert.equal(catalog.body.items[0].stock, 4);
});

test('isolates idempotency keys between customers', async (t) => {
    const { app, close } = buildApp(process.env.DATABASE_URL!);
    t.after(close);

    const adminToken = await login(app, 'admin@example.com');
    const firstToken = await login(app);
    const secondToken = await login(app, 'other@example.com');

    const product = await request(app)
        .post('/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
            sku: 'IDEMPOTENCY-CUSTOMERS-001',
            name: 'Customer isolation product',
            priceCents: 1000,
            stock: 5,
        });

    assert.equal(product.status, 201);

    const key = '89150520-2679-48e5-b872-c28c8ea80772';
    const payload = {
        items: [{ productId: product.body.id, quantity: 1 }],
    };

    const first = await request(app)
        .post('/orders')
        .set('Authorization', `Bearer ${firstToken}`)
        .set('Idempotency-Key', key)
        .send(payload);

    const second = await request(app)
        .post('/orders')
        .set('Authorization', `Bearer ${secondToken}`)
        .set('Idempotency-Key', key)
        .send(payload);

    assert.equal(first.status, 201);
    assert.equal(second.status, 201);
    assert.notEqual(first.body.id, second.body.id);

    const denied = await request(app)
        .get(`/orders/${first.body.id}`)
        .set('Authorization', `Bearer ${secondToken}`);

    assert.equal(denied.status, 404);

    const catalog = await request(app)
        .get('/products')
        .query({ q: 'Customer isolation product' });

    assert.equal(catalog.status, 200);
    assert.equal(catalog.body.items[0].stock, 3);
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

test('reports unavailability when the database cannot be accessed', async (t) => {
    const databaseUrl = new URL(process.env.DATABASE_URL!);
    databaseUrl.pathname = `/b2b_missing_readiness_${process.pid}`;

    const { app, close } = buildApp(databaseUrl.toString());
    t.after(close);

    const readiness = await request(app).get('/ready');

    assert.equal(readiness.status, 503);
    assert.deepEqual(readiness.body, { status: 'not_ready' });

    const health = await request(app).get('/health');

    assert.equal(health.status, 200);
    assert.deepEqual(health.body, { status: 'ok' });
});

test('rejects API requests without the configured internal key', async (t) => {
    const { app, close } = buildApp(process.env.DATABASE_URL!, {
        internalApiKey: 'a'.repeat(64),
    });
    t.after(close);

    const response = await request(app).get('/products');

    assert.equal(response.status, 401);
    assert.deepEqual(response.body, {
        error: 'Internal API authentication required.',
    });
});

test('accepts API requests with the configured internal key', async (t) => {
    const internalApiKey = 'a'.repeat(64);
    const { app, close } = buildApp(process.env.DATABASE_URL!, {
        internalApiKey,
    });
    t.after(close);

    const log = t.mock.method(console, 'info', () => {});
    const response = await request(app)
        .get('/products')
        .set('X-Internal-Api-Key', internalApiKey);

    assert.equal(response.status, 200);
    assert.ok(Array.isArray(response.body.items));
    assert.equal(log.mock.calls.length, 1);

    const message = log.mock.calls[0].arguments[0];
    assert.equal(typeof message, 'string');
    assert.ok(!message.includes(internalApiKey));
});

test('rejects incorrect internal keys regardless of their length', async (t) => {
    const { app, close } = buildApp(process.env.DATABASE_URL!, {
        internalApiKey: 'a'.repeat(64),
    });
    t.after(close);

    for (const suppliedKey of ['b'.repeat(64), 'short', 'c'.repeat(128)]) {
        const response = await request(app)
            .get('/products')
            .set('X-Internal-Api-Key', suppliedKey);

        assert.equal(response.status, 401);
        assert.deepEqual(response.body, {
            error: 'Internal API authentication required.',
        });
    }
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

test('assigns a unique request ID to each response', async (t) => {
    const { app, close } = buildApp(process.env.DATABASE_URL!);
    t.after(close);

    const first = await request(app).get('/health');
    const second = await request(app).get('/health');

    assert.equal(first.status, 200);
    assert.equal(second.status, 200);

    const firstId = first.headers['x-request-id'];
    const secondId = second.headers['x-request-id'];
    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

    assert.equal(typeof firstId, 'string');
    assert.equal(typeof secondId, 'string');
    assert.match(firstId, uuidPattern);
    assert.match(secondId, uuidPattern);
    assert.notEqual(firstId, secondId);
});

test('assigns a server-generated request ID to malformed requests', async (t) => {
    const { app, close } = buildApp(process.env.DATABASE_URL!);
    t.after(close);

    const suppliedId = 'client-supplied-request-id';
    const response = await request(app)
        .post('/login')
        .set('X-Request-Id', suppliedId)
        .set('Content-Type', 'application/json')
        .send('{"email":');

    assert.equal(response.status, 400);
    assert.equal(response.body.error, 'Invalid JSON body.');

    const requestId = response.headers['x-request-id'];

    assert.equal(typeof requestId, 'string');
    assert.match(
        requestId,
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    assert.notEqual(requestId, suppliedId);
});

test('logs completed requests without exposing credentials or query values', async (t) => {
    const { app, close } = buildApp(process.env.DATABASE_URL!);
    t.after(close);

    const log = t.mock.method(console, 'info', () => {});
    const response = await request(app)
        .get('/health?token=sensitive-query-token')
        .set('Authorization', 'Bearer sensitive-access-token');

    assert.equal(response.status, 200);
    assert.equal(log.mock.calls.length, 1);

    const message = log.mock.calls[0].arguments[0];
    assert.equal(typeof message, 'string');

    const entry = JSON.parse(message);

    assert.equal(entry.level, 'info');
    assert.equal(entry.event, 'request_completed');
    assert.equal(entry.requestId, response.headers['x-request-id']);
    assert.equal(entry.method, 'GET');
    assert.equal(entry.route, '/health');
    assert.equal(entry.status, 200);
    assert.equal(typeof entry.timestamp, 'string');
    assert.ok(Number.isFinite(Date.parse(entry.timestamp)));
    assert.equal(typeof entry.durationMs, 'number');
    assert.ok(Number.isFinite(entry.durationMs));
    assert.ok(entry.durationMs >= 0);
    assert.ok(!message.includes('sensitive-query-token'));
    assert.ok(!message.includes('sensitive-access-token'));
});

test('logs route patterns instead of resource IDs', async (t) => {
    const { app, close } = buildApp(process.env.DATABASE_URL!);
    t.after(close);

    const log = t.mock.method(console, 'info', () => {});
    const response = await request(app).get('/orders/987654321');

    assert.equal(response.status, 401);
    assert.equal(log.mock.calls.length, 1);

    const message = log.mock.calls[0].arguments[0];
    assert.equal(typeof message, 'string');

    const entry = JSON.parse(message);

    assert.equal(entry.route, '/orders/:id');
    assert.equal(entry.status, 401);
    assert.equal(entry.requestId, response.headers['x-request-id']);
    assert.ok(!message.includes('987654321'));
});

test('correlates unexpected error logs with the response request ID', async (t) => {
    const databaseUrl = new URL(process.env.DATABASE_URL!);
    databaseUrl.pathname = `/b2b_missing_error_${process.pid}`;

    const { app, close } = buildApp(databaseUrl.toString());
    t.after(close);

    const log = t.mock.method(console, 'error', () => {});
    t.mock.method(console, 'info', () => {});

    const response = await request(app)
        .get('/products?q=sensitive-search-value')
        .set('Authorization', 'Bearer sensitive-access-token');

    assert.equal(response.status, 500);
    assert.deepEqual(response.body, { error: 'Internal server error.' });
    assert.equal(log.mock.calls.length, 1);

    const message = log.mock.calls[0].arguments[0];
    assert.equal(typeof message, 'string');

    const entry = JSON.parse(message);

    assert.equal(entry.level, 'error');
    assert.equal(entry.event, 'request_failed');
    assert.equal(entry.requestId, response.headers['x-request-id']);
    assert.equal(entry.method, 'GET');
    assert.equal(entry.route, '/products');
    assert.equal(entry.status, 500);
    assert.equal(typeof entry.timestamp, 'string');
    assert.ok(Number.isFinite(Date.parse(entry.timestamp)));
    assert.ok(!message.includes('sensitive-search-value'));
    assert.ok(!message.includes('sensitive-access-token'));
    assert.ok(!message.includes(databaseUrl.toString()));
    assert.ok(!message.includes(databaseUrl.pathname.slice(1)));
});

test('reports readiness when the database is available', async (t) => {
    const { app, close } = buildApp(process.env.DATABASE_URL!);
    t.after(close);

    const response = await request(app).get('/ready');

    assert.equal(response.status, 200);
    assert.deepEqual(response.body, { status: 'ready' });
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
