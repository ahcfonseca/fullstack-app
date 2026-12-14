ALTER TABLE orders
ADD COLUMN order_status text NOT NULL DEFAULT 'placed'
CHECK (order_status IN ('placed', 'cancelled'));