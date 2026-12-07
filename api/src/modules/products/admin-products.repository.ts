import type { Pool } from 'pg';
import type { Product } from './products.types.js';

export type AdminProduct = Product & { active: boolean };
const columns = 'id, sku, name, description, category, price_cents AS "priceCents", image_url AS "imageUrl", stock, active';

export async function listAdminProducts(db: Pool, limit: number, offset: number) {
  const result = await db.query<AdminProduct>(
    `SELECT ${columns} FROM products ORDER BY id LIMIT $1 OFFSET $2`, [limit, offset],
  );
  return result.rows;
}

export async function updateAdminProduct(db: Pool, id: number, input: Omit<AdminProduct, 'id' | 'stock'>) {
  const result = await db.query<AdminProduct>(
    `UPDATE products SET sku=$2, name=$3, description=$4, category=$5,
       price_cents=$6, image_url=$7, active=$8 WHERE id=$1 RETURNING ${columns}`,
    [id, input.sku, input.name, input.description, input.category, input.priceCents, input.imageUrl, input.active],
  );
  return result.rows[0];
}
