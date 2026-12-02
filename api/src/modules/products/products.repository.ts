import type { Pool } from 'pg';

type ListProductsInput = {
  limit: number;
  offset: number;
  query: string;
};

export type CreateProductInput = {
  sku: string;
  name: string;
  priceCents: number;
  stock: number;
  description: string;
  category: 'phones' | 'audio' | 'wearables' | 'other';
  imageUrl: string | null;
};

export async function listProducts(
  db: Pool,
  input: ListProductsInput,
) {
  const result = await db.query(
    `SELECT id, sku, name, description, category,
       price_cents AS "priceCents",
       image_url AS "imageUrl", stock
     FROM products
     WHERE name ILIKE $3
     ORDER BY id
     LIMIT $1 OFFSET $2`,
    [input.limit, input.offset, `%${input.query.trim()}%`],
  );

  return result.rows;
}

export async function createProduct(db: Pool, input: CreateProductInput) {
  const result = await db.query(
    `INSERT INTO products
       (sku, name, price_cents, stock, description, category, image_url)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id, sku, name, description, category,
               price_cents AS "priceCents",
               image_url AS "imageUrl", stock`,
    [
      input.sku,
      input.name,
      input.priceCents,
      input.stock,
      input.description,
      input.category,
      input.imageUrl,
    ],
  );

  return result.rows[0];
}

export async function adjustProductStock(
  db: Pool,
  productId: number,
  adjustment: number,
): Promise<{ id: number; stock: number } | undefined> {
  const result = await db.query<{ id: number; stock: number }>(
    `UPDATE products
     SET stock = (stock::bigint + $2::bigint)::integer
     WHERE id = $1
       AND stock::bigint + $2::bigint BETWEEN 0 AND 2147483647
     RETURNING id, stock`,
    [productId, adjustment],
  );

  return result.rows[0];
}
