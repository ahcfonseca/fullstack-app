CREATE INDEX orders_customer_created_id_idx
ON orders (customer_id, created_at DESC, id DESC);