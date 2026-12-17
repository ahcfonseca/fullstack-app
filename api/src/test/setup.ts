import * as argon2 from 'argon2';
import { Pool } from 'pg';

export async function resetTestDatabase() {
    const databaseUrl = process.env.DATABASE_URL;

    if (!databaseUrl || new URL(databaseUrl).pathname !== '/b2b_test') {
        throw new Error('Tests must use the b2b_test database.');
    }

    const db = new Pool({ connectionString: databaseUrl });

    try {
        await db.query(
            'TRUNCATE TABLE order_audit_events, order_outbox, cart_items, carts, wishlist_items, wishlists, registration_attempts, login_origin_attempts, payment_events, idempotency_keys, login_attempts, sessions, order_items, orders, product_variants, products, users RESTART IDENTITY',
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
}
