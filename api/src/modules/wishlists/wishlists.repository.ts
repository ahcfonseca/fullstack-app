import type { Pool } from 'pg';
import type { Product } from '../products/products.types.js';
type Wishlist = { id: number; name: string };
export async function listWishlists(db: Pool, customerId: number) {
  return (await db.query<Wishlist>('SELECT id, name FROM wishlists WHERE customer_id=$1 ORDER BY id', [customerId])).rows;
}
export async function createWishlist(db: Pool, customerId: number, name: string) {
  return (await db.query<Wishlist>('INSERT INTO wishlists (customer_id, name) VALUES ($1,$2) RETURNING id, name', [customerId, name])).rows[0];
}
export async function findWishlist(db: Pool, customerId: number, id: number) {
  return (await db.query<Wishlist>('SELECT id, name FROM wishlists WHERE id=$1 AND customer_id=$2', [id, customerId])).rows[0];
}
export async function listWishlistProducts(db: Pool, customerId: number, id: number) {
  return (await db.query<Product & { active: boolean }>(
    `SELECT p.id, p.sku, p.name, p.description, p.category, p.price_cents AS "priceCents",
       p.image_url AS "imageUrl", p.stock, p.active
     FROM wishlist_items i JOIN wishlists w ON w.id=i.wishlist_id
     JOIN products p ON p.id=i.product_id
     WHERE w.id=$1 AND w.customer_id=$2 ORDER BY p.id`, [id, customerId],
  )).rows;
}
export async function addWishlistProduct(db: Pool, customerId: number, id: number, productId: number) {
  await db.query(
    `INSERT INTO wishlist_items (wishlist_id, product_id)
     SELECT w.id, p.id FROM wishlists w CROSS JOIN products p
     WHERE w.id=$1 AND w.customer_id=$2 AND p.id=$3 AND p.active
     ON CONFLICT DO NOTHING`, [id, customerId, productId],
  );
}
export async function removeWishlistProduct(db: Pool, customerId: number, id: number, productId: number) {
  await db.query(
    `DELETE FROM wishlist_items i USING wishlists w
     WHERE i.wishlist_id=w.id AND w.id=$1 AND w.customer_id=$2 AND i.product_id=$3`, [id, customerId, productId],
  );
}
export async function deleteWishlist(db: Pool, customerId: number, id: number) {
  return (await db.query('DELETE FROM wishlists WHERE id=$1 AND customer_id=$2 RETURNING id', [id, customerId])).rowCount;
}
