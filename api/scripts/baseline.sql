BEGIN;

CREATE TABLE IF NOT EXISTS schema_migrations (
    name text PRIMARY KEY,
    applied_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO schema_migrations (name)
VALUES
    ('001_catalog.sql'),
    ('002_orders.sql'),
    ('003_auth.sql'),
    ('004_product_details.sql'),
    ('005_login_attempts.sql'),
    ('006_idempotency.sql'),
    ('007_payments.sql')
ON CONFLICT (name) DO NOTHING;

COMMIT;