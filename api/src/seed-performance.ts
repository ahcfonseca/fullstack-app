import { Pool } from 'pg';

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
    throw new Error('DATABASE_URL is required.');
}

const target = new URL(databaseUrl);

if (
    process.env.NODE_ENV === 'production' ||
    target.pathname !== '/b2b_performance' ||
    !['localhost', '127.0.0.1', '[::1]'].includes(target.hostname)
) {
    throw new Error('Performance seed must use the local b2b_performance database.');
}

const db = new Pool({
    connectionString: databaseUrl,
    connectionTimeoutMillis: 10000,
    statement_timeout: 60000,
    max: 1,
});

try {
    const client = await db.connect();

    try {
        await client.query('BEGIN');

        const existing = await client.query<{ populated: boolean }>(
            'SELECT EXISTS (SELECT 1 FROM orders) AS populated',
        );

        if (existing.rows[0].populated) {
            throw new Error('Performance orders already exist. No data was changed.');
        }

        // These fixtures are not login accounts and have no usable password hash.
        await client.query(
            `INSERT INTO users (email, password_hash, role)
             SELECT 'benchmark-' || number || '@example.invalid',
                    'benchmark-login-disabled', 'customer'
             FROM generate_series(1, 100) AS series(number)
             ON CONFLICT (email) DO NOTHING`,
        );

        // Order headers are sufficient to measure the customer history query.
        const orders = await client.query(
            `WITH customers AS (
                 SELECT id, row_number() OVER (ORDER BY id) AS position
                 FROM users
                 WHERE email IN (
                     SELECT 'benchmark-' || number || '@example.invalid'
                     FROM generate_series(1, 100) AS series(number)
                 )
             )
             INSERT INTO orders (customer_id, total_cents, created_at)
             SELECT customers.id, 2500,
                    CURRENT_TIMESTAMP - series.number * INTERVAL '1 second'
             FROM generate_series(1, 100000) AS series(number)
             JOIN customers ON customers.position = ((series.number - 1) % 100) + 1`,
        );

        await client.query('ANALYZE orders');
        await client.query('COMMIT');

        console.log(`Performance seed completed. Inserted ${orders.rowCount} orders.`);
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
} finally {
    await db.end();
}
