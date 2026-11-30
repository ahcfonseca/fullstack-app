CREATE TABLE idempotency_keys (
  customer_id integer NOT NULL REFERENCES users(id),
  key text NOT NULL CHECK (char_length(key) BETWEEN 1 AND 128),
  payload_hash text NOT NULL,
  order_id integer REFERENCES orders(id),
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (customer_id, key)
);