import type { Pool } from 'pg';
import type { Product } from '../products/products.types.js';
export type CartInput = { productId: number; quantity: number }[];
export async function readCart(db: Pool, customerId: number) {
  const result = await db.query<Product & { quantity: number; colorName: string | null; colorHex: string | null }>(
    `SELECT p.id, p.sku, p.name, p.description, p.category, p.price_cents AS "priceCents",
      p.image_url AS "imageUrl", CASE WHEN p.active THEN p.stock ELSE 0 END AS stock, i.quantity, v.color_name AS "colorName", v.color_hex AS "colorHex"
     FROM cart_items i JOIN products p ON p.id=i.product_id
     LEFT JOIN product_variants v ON v.variant_id=p.id
     WHERE i.customer_id=$1 ORDER BY p.id`, [customerId],
  );
  return result.rows.map(({ quantity, colorName, colorHex, ...product }) => ({ product: colorName ? { ...product, colorName, colorHex } : product, quantity }));
}
export class CartProductUnavailable extends Error {}
export async function replaceCart(db: Pool, customerId: number, items: CartInput) {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    await client.query('INSERT INTO carts (customer_id) VALUES ($1) ON CONFLICT DO NOTHING', [customerId]);
    await client.query('SELECT customer_id FROM carts WHERE customer_id=$1 FOR UPDATE', [customerId]);
    if (items.length) {
      const result = await client.query('SELECT id FROM products WHERE id=ANY($1::integer[])', [items.map((item) => item.productId)]);
      if (result.rows.length !== items.length) throw new CartProductUnavailable();
    }
    await client.query('DELETE FROM cart_items WHERE customer_id=$1', [customerId]);
    for (const item of [...items].sort((a, b) => a.productId - b.productId)) {
      await client.query('INSERT INTO cart_items (customer_id,product_id,quantity) VALUES ($1,$2,$3)', [customerId, item.productId, item.quantity]);
    }
    await client.query('UPDATE carts SET updated_at=CURRENT_TIMESTAMP WHERE customer_id=$1', [customerId]);
    await client.query('COMMIT');
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}
