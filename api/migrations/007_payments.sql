ALTER TABLE orders
ADD COLUMN payment_status text NOT NULL DEFAULT 'pending'
  CHECK (payment_status IN ('pending', 'paid'));

CREATE TABLE payment_events (
  event_id text PRIMARY KEY,
  order_id integer NOT NULL REFERENCES orders(id),
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);
