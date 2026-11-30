CREATE TABLE login_attempts (
  account_key text PRIMARY KEY,
  attempt_count integer NOT NULL
    CHECK (attempt_count >= 0),
  expires_at timestamptz NOT NULL
);

CREATE INDEX login_attempts_expires_at_idx
ON login_attempts (expires_at);