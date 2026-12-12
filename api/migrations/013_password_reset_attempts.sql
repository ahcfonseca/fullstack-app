CREATE TABLE password_reset_attempts (
  email_key text PRIMARY KEY,
  attempt_count integer NOT NULL CHECK (attempt_count > 0),
  expires_at timestamptz NOT NULL
);

CREATE INDEX password_reset_attempts_expires_at_idx
  ON password_reset_attempts (expires_at);