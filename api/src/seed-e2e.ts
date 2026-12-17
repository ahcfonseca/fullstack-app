import * as argon2 from 'argon2';
import { Pool } from 'pg';

const databaseUrl = process.env.DATABASE_URL;

if (
  process.env.NODE_ENV !== 'test' ||
  !databaseUrl ||
  new URL(databaseUrl).pathname !== '/b2b_e2e'
) {
  throw new Error('E2E seed must use the b2b_e2e test database.');
}

const db = new Pool({ connectionString: databaseUrl });

try {
  const passwordHash = await argon2.hash('E2EPassword123!', {
    type: argon2.argon2id,
  });
  const client = await db.connect();

  try {
    await client.query('BEGIN');

    await client.query(
      `TRUNCATE TABLE order_audit_events, order_outbox, cart_items, carts, wishlist_items, wishlists, registration_attempts, login_origin_attempts, payment_events, idempotency_keys, login_attempts, sessions,
         order_items, orders, product_variants, products, users RESTART IDENTITY`,
    );

    await client.query(
      `INSERT INTO users (email, password_hash, role)
       VALUES ($1, $2, $3)`,
      ['customer@example.com', passwordHash, 'customer'],
    );
    await client.query(
      'INSERT INTO users (email, password_hash, role) VALUES ($1,$2,$3)',
      ['admin@example.com', passwordHash, 'admin'],
    );

    await client.query(
      `INSERT INTO products
         (sku, name, description, category, price_cents, stock, image_url)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        'E2E-HEADPHONES',
        'E2E Headphones',
        'Headphones for browser tests.',
        'audio',
        2500,
        5,
        '/images/Studio%20One%20product%20image.png',
      ],
    );

    await client.query(
      `INSERT INTO products
         (sku, name, description, category, price_cents, stock, image_url)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        'E2E-LAST-UNIT',
        'E2E Last Unit',
        'Product for stock conflict tests.',
        'audio',
        1000,
        1,
        '/images/Studio%20One%20product%20image.png',
      ],
    );

    await client.query(
      `INSERT INTO products
         (sku, name, description, category, price_cents, stock, image_url)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        'E2E-RETRY',
        'E2E Retry Headphones',
        'Product for lost response tests.',
        'audio',
        3500,
        3,
        '/images/Studio%20One%20product%20image.png',
      ],
    );

    const expiredCustomer = await client.query<{ id: number }>(
      'INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3) RETURNING id',
      ['expired-order@example.com', passwordHash, 'customer'],
    );
    const expiredOrder = await client.query<{ id: number }>(
      `INSERT INTO orders (customer_id, total_cents, order_status, reservation_expires_at)
       VALUES ($1, 2500, 'expired', CURRENT_TIMESTAMP - INTERVAL '1 minute') RETURNING id`,
      [expiredCustomer.rows[0].id],
    );
    await client.query(
      `INSERT INTO order_items (order_id, product_id, quantity, unit_price_cents)
       SELECT $1, id, 1, 2500 FROM products WHERE sku = 'E2E-HEADPHONES'`,
      [expiredOrder.rows[0].id],
    );

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
} finally {
  await db.end();
}
