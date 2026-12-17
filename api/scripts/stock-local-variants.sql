-- Seed only the additional storefront colors in the local development database.
UPDATE products AS sku
SET stock = 10
FROM product_variants AS v
JOIN products AS parent ON parent.id = v.product_id
WHERE current_database() = 'b2b'
  AND sku.id = v.variant_id
  AND sku.id <> parent.id
  AND parent.sku IN ('ARC-WATCH', 'BUDS-AIR', 'PHONE-2A', 'STUDIO-ONE')
  AND sku.sku IN (parent.sku || '-GRAPHITE', parent.sku || '-GREEN', parent.sku || '-ORANGE')
  AND sku.active AND sku.stock = 0
RETURNING sku.sku, sku.stock;
