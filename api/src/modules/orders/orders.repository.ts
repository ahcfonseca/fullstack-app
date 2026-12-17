import type { Pool, PoolClient } from 'pg';
import type { PricedOrderItem } from './orders.types.js';

export async function clearPurchasedCart(client: PoolClient, customerId: number) {
  await client.query('DELETE FROM cart_items WHERE customer_id=$1', [customerId]);
}

type CustomerOrder = {
  id: number;
  totalCents: number;
  createdAt: Date;
  paymentStatus: 'pending' | 'paid';
  orderStatus: 'placed' | 'cancelled' | 'expired';
  reservationExpiresAt: Date | null;
};

export async function findCustomerOrderById(
  db: Pool,
  orderId: number,
  customerId: number,
): Promise<CustomerOrder | undefined> {
  const result = await db.query<CustomerOrder>(
    `SELECT
    id,
    total_cents AS "totalCents",
    created_at AS "createdAt",
    payment_status AS "paymentStatus",
    order_status AS "orderStatus",
    reservation_expires_at AS "reservationExpiresAt"
     FROM orders
     WHERE id = $1 AND customer_id = $2`,
    [orderId, customerId],
  );

  return result.rows[0];
}

export async function claimIdempotencyKey(
  client: PoolClient,
  customerId: number,
  key: string,
  payloadHash: string,
): Promise<boolean> {
  const result = await client.query(
    `INSERT INTO idempotency_keys (customer_id, key, payload_hash)
     VALUES ($1, $2, $3)
     ON CONFLICT (customer_id, key) DO NOTHING
     RETURNING key`,
    [customerId, key, payloadHash],
  );

  return result.rows.length > 0;
}

export async function findOrderByIdempotencyKey(
  client: PoolClient,
  customerId: number,
  key: string,
): Promise<{ payload_hash: string; id: number; totalCents: number } | undefined> {
  const result = await client.query<{
    payload_hash: string;
    id: number;
    totalCents: number;
  }>(
    `SELECT k.payload_hash, o.id, o.total_cents AS "totalCents"
     FROM idempotency_keys k
     JOIN orders o
       ON o.id = k.order_id
      AND o.customer_id = k.customer_id
     WHERE k.customer_id = $1 AND k.key = $2`,
    [customerId, key],
  );

  return result.rows[0];
}

export async function linkIdempotencyKeyToOrder(
  client: PoolClient,
  customerId: number,
  key: string,
  orderId: number,
): Promise<void> {
  await client.query(
    `UPDATE idempotency_keys
     SET order_id = $3
     WHERE customer_id = $1 AND key = $2`,
    [customerId, key, orderId],
  );
}

export async function deductProductStock(
  client: PoolClient,
  productId: number,
  quantity: number,
): Promise<{ price_cents: number } | undefined> {
  const result = await client.query<{ price_cents: number }>(
    `UPDATE products
     SET stock = stock - $2
     WHERE id = $1 AND active AND stock >= $2
     RETURNING price_cents`,
    [productId, quantity],
  );

  return result.rows[0];
}

export async function insertOrder(
  client: PoolClient,
  customerId: number,
  totalCents: number,
  reserveStock = false,
): Promise<{ id: number; totalCents: number }> {
  const result = await client.query<{ id: number; totalCents: number }>(
    `INSERT INTO orders (customer_id, total_cents, reservation_expires_at)
     VALUES ($1, $2, CASE WHEN $3 THEN CURRENT_TIMESTAMP + INTERVAL '15 minutes' ELSE NULL END)
     RETURNING id, total_cents AS "totalCents"`,
    [customerId, totalCents, reserveStock],
  );

  return result.rows[0];
}

export async function insertOrderItem(
  client: PoolClient,
  orderId: number,
  item: PricedOrderItem,
): Promise<void> {
  await client.query(
    `INSERT INTO order_items
       (order_id, product_id, quantity, unit_price_cents)
     VALUES ($1, $2, $3, $4)`,
    [orderId, item.productId, item.quantity, item.unitPriceCents],
  );
}

export async function listCustomerOrders(
  db: Pool,
  customerId: number,
  limit = 20,
  offset = 0,
): Promise<CustomerOrder[]> {
  const result = await db.query<CustomerOrder>(
    `SELECT
    id,
    total_cents AS "totalCents",
    created_at AS "createdAt",
    payment_status AS "paymentStatus",
    order_status AS "orderStatus",
    reservation_expires_at AS "reservationExpiresAt"
     FROM orders
     WHERE customer_id = $1
     ORDER BY created_at DESC, id DESC
     LIMIT $2 OFFSET $3`,
    [customerId, limit, offset],
  );

  return result.rows;
}

type CustomerOrderItem = {
  productId: number;
  name: string;
  quantity: number;
  unitPriceCents: number;
};

export async function listCustomerOrderItems(
  db: Pool,
  orderId: number,
  customerId: number,
): Promise<CustomerOrderItem[]> {
  const result = await db.query<CustomerOrderItem & {colorName: string | null; sku: string; imageUrl: string | null}>(
    `SELECT
            oi.product_id AS "productId",
            p.name, v.color_name AS "colorName", p.sku, p.image_url AS "imageUrl",
            oi.quantity,
            oi.unit_price_cents AS "unitPriceCents"
         FROM order_items oi
         JOIN orders o ON o.id = oi.order_id
         JOIN products p ON p.id = oi.product_id
         LEFT JOIN product_variants v ON v.variant_id=p.id
         WHERE oi.order_id = $1 AND o.customer_id = $2
         ORDER BY oi.product_id`,
    [orderId, customerId],
  );

  return result.rows.map(({ colorName, sku, imageUrl, ...item }) => ({
    ...item,
    ...(imageUrl && { imageUrl }),
    ...(colorName && { colorName, sku }),
  }));
}

type LockedCustomerOrder = {
  id: number;
  orderStatus: 'placed' | 'cancelled' | 'expired';
  paymentStatus: 'pending' | 'paid';
};

export async function lockCustomerOrder(
  client: PoolClient,
  orderId: number,
  customerId: number,
): Promise<LockedCustomerOrder | undefined> {
  const result = await client.query<LockedCustomerOrder>(
    `SELECT
       id,
       order_status AS "orderStatus",
       payment_status AS "paymentStatus"
     FROM orders
     WHERE id = $1 AND customer_id = $2
     FOR UPDATE`,
    [orderId, customerId],
  );

  return result.rows[0];
}

export async function listOrderStockItems(
  client: PoolClient,
  orderId: number,
): Promise<{ productId: number; quantity: number }[]> {
  const result = await client.query<{
    productId: number;
    quantity: number;
  }>(
    `SELECT product_id AS "productId", quantity
     FROM order_items
     WHERE order_id = $1
     ORDER BY product_id`,
    [orderId],
  );

  return result.rows;
}

export async function restoreProductStock(
  client: PoolClient,
  productId: number,
  quantity: number,
): Promise<void> {
  const result = await client.query(
    `UPDATE products
     SET stock = stock + $2
     WHERE id = $1
     RETURNING id`,
    [productId, quantity],
  );

  if (result.rows.length === 0) {
    throw new Error('Unable to restore product stock.');
  }
}

export async function markOrderCancelled(
  client: PoolClient,
  orderId: number,
): Promise<void> {
  await client.query(
    `UPDATE orders
     SET order_status = 'cancelled'
     WHERE id = $1`,
    [orderId],
  );
}
