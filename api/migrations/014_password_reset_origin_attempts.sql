CREATE TABLE password_reset_origin_attempts (
  origin_key text PRIMARY KEY,
  attempt_count integer NOT NULL CHECK (attempt_count > 0),
  expires_at timestamptz NOT NULL
);

CREATE INDEX password_reset_origin_attempts_expires_at_idx
  ON password_reset_origin_attempts (expires_at);