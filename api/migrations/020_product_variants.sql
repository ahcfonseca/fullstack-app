-- A product row remains the sellable SKU. The original SKU anchors its catalog group.
CREATE TABLE product_variants (
  variant_id integer PRIMARY KEY REFERENCES products(id) ON DELETE CASCADE,
  product_id integer NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  color_name text NOT NULL CHECK (length(trim(color_name)) BETWEEN 1 AND 40),
  color_hex text NOT NULL CHECK (color_hex ~ '^#[0-9a-fA-F]{6}$'),
  UNIQUE (product_id, color_name)
);

CREATE FUNCTION seed_storefront_variants() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO product_variants (product_id, variant_id, color_name, color_hex)
  SELECT p.id, p.id, c.name, c.hex FROM products p
  JOIN (VALUES ('STUDIO-ONE','Sage','#869681'), ('PHONE-2A','Silver','#d1d1ce'),
               ('ARC-WATCH','Sand','#d2bea3'), ('BUDS-AIR','Ivory','#ede7df')) c(sku,name,hex)
    ON p.sku=c.sku
  ON CONFLICT (variant_id) DO NOTHING;

  WITH candidates AS (
    SELECT p.*, c.color, c.hex FROM products p
    CROSS JOIN (VALUES ('Graphite','#383839'), ('Green','#218259'), ('Orange','#f27930')) c(color,hex)
    WHERE p.sku IN ('STUDIO-ONE','PHONE-2A','ARC-WATCH','BUDS-AIR')
      AND NOT EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id=p.id AND v.color_name=c.color)
  ), inserted AS (
    INSERT INTO products (sku,name,description,category,price_cents,image_url,stock,active)
    SELECT sku || '-' || upper(color), name, description, category, price_cents,
           '/images/' || lower(sku || '-' || color) || '.webp', 0, active
    FROM candidates ORDER BY id, color RETURNING id, sku
  )
  INSERT INTO product_variants (product_id,variant_id,color_name,color_hex)
  SELECT c.id,i.id,c.color,c.hex FROM candidates c JOIN inserted i ON i.sku=c.sku || '-' || upper(c.color);
END;
$$;

SELECT seed_storefront_variants();

-- Expand the previous per-unit color selections without changing historical orders.
WITH old_items AS (
  DELETE FROM cart_items WHERE finishes IS NOT NULL RETURNING *
)
INSERT INTO cart_items (customer_id,product_id,quantity)
SELECT i.customer_id, coalesce(v.variant_id,i.product_id), count(*)
FROM old_items i CROSS JOIN LATERAL unnest(i.finishes) AS f(color)
LEFT JOIN product_variants v ON v.product_id=i.product_id AND v.color_name=f.color
GROUP BY i.customer_id, coalesce(v.variant_id,i.product_id);

ALTER TABLE cart_items DROP COLUMN finishes;
