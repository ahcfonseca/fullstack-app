ALTER TABLE orders
ADD CONSTRAINT orders_payment_state_check
CHECK (order_status <> 'cancelled' OR payment_status = 'pending');
