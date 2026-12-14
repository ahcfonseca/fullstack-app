import { Pool } from 'pg';

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
    throw new Error('DATABASE_URL is required.');
}

const target = new URL(databaseUrl);

if (
    process.env.NODE_ENV === 'production' ||
    target.pathname !== '/b2b_load' ||
    !['localhost', '127.0.0.1', '[::1]'].includes(target.hostname)
) {
    throw new Error('Load seed must use the local b2b_load database.');
}

const db = new Pool({
    connectionString: databaseUrl,
    connectionTimeoutMillis: 5000,
});

try {
    const result = await db.query(
        `INSERT INTO products
       (sku, name, price_cents, stock, category)
     SELECT
       'LOAD-' || number,
       'Load test product ' || number,
       1000 + number,
       100,
       'audio'
     FROM generate_series(1, 1000) AS series(number)
     ON CONFLICT (sku) DO NOTHING`,
    );

    await db.query('ANALYZE products');

    console.log(`Load seed completed. Inserted ${result.rowCount} products.`);
} finally {
    await db.end();
}