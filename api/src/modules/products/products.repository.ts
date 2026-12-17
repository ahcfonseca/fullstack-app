import type { Pool } from 'pg';
import type { CreateProductInput, Product } from './products.types.js';

type ListProductsInput = {
  limit: number;
  offset: number;
  query: string;
};

export async function listProducts(
  db: Pool,
  input: ListProductsInput,
) {
  const result = await db.query<Product & { variants: unknown }>(
    `SELECT id, sku, name, description, category,
       price_cents AS "priceCents",
       image_url AS "imageUrl", stock,
       (SELECT json_agg(json_build_object(
          'id', v.variant_id, 'sku', sku.sku, 'colorName', v.color_name,
          'colorHex', v.color_hex, 'imageUrl', sku.image_url,
          'priceCents', sku.price_cents, 'stock', sku.stock
        ) ORDER BY (v.variant_id = p.id) DESC, v.variant_id)
        FROM product_variants v JOIN products sku ON sku.id=v.variant_id
        WHERE v.product_id=p.id AND sku.active) AS variants
     FROM products p
     WHERE active AND NOT EXISTS (
       SELECT 1 FROM product_variants v WHERE v.variant_id=p.id AND v.product_id<>p.id
     ) AND name ILIKE $3
     ORDER BY id
     LIMIT $1 OFFSET $2`,
    [input.limit, input.offset, `%${input.query.trim()}%`],
  );

  return result.rows.map(({ variants, ...product }) => variants ? { ...product, variants } : product);
}

export async function createProduct(db: Pool, input: CreateProductInput) {
  const result = await db.query<Product>(
    `WITH parent AS (
       SELECT p.id FROM products p JOIN product_variants v ON v.variant_id=p.id
       WHERE p.sku=$8 AND v.product_id=p.id FOR UPDATE OF p
     ), created AS (
     INSERT INTO products
       (sku, name, price_cents, stock, description, category, image_url)
     SELECT $1, $2, $3, $4, $5, $6, $7 WHERE $8::text IS NULL OR EXISTS (SELECT 1 FROM parent)
     RETURNING id, sku, name, description, category,
               price_cents AS "priceCents",
               image_url AS "imageUrl", stock
     ), linked AS (
       INSERT INTO product_variants (product_id,variant_id,color_name,color_hex)
       SELECT coalesce((SELECT id FROM parent),id), id, $9, $10 FROM created WHERE $9::text IS NOT NULL
     )
     SELECT * FROM created`,
    [
      input.sku,
      input.name,
      input.priceCents,
      input.stock,
      input.description,
      input.category,
      input.imageUrl,
      input.parentSku ?? null, input.colorName ?? null, input.colorHex ?? null,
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
