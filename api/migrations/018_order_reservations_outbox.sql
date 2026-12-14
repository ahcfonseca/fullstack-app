ALTER TABLE orders DROP CONSTRAINT orders_order_status_check;
ALTER TABLE orders ADD CONSTRAINT orders_order_status_check
  CHECK (order_status IN ('placed', 'cancelled', 'expired'));
ALTER TABLE orders DROP CONSTRAINT orders_payment_state_check;
ALTER TABLE orders ADD CONSTRAINT orders_payment_state_check
  CHECK (order_status = 'placed' OR payment_status = 'pending');
ALTER TABLE orders ADD COLUMN reservation_expires_at timestamptz;

CREATE INDEX orders_expiring_reservations_idx ON orders (reservation_expires_at, id)
  WHERE order_status = 'placed' AND payment_status = 'pending'
    AND reservation_expires_at IS NOT NULL;

CREATE TABLE order_outbox (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id integer NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  event_type text NOT NULL CHECK (event_type IN ('placed', 'paid', 'cancelled', 'expired')),
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  available_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  processed_at timestamptz,
  dead_at timestamptz,
  last_error_code text,
  UNIQUE (order_id, event_type)
);
CREATE INDEX order_outbox_pending_idx ON order_outbox (available_at, id)
  WHERE processed_at IS NULL AND dead_at IS NULL;

CREATE TABLE order_audit_events (
  event_id bigint PRIMARY KEY REFERENCES order_outbox(id) ON DELETE CASCADE,
  order_id integer NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  event_type text NOT NULL CHECK (event_type IN ('placed', 'paid', 'cancelled', 'expired')),
  occurred_at timestamptz NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);
