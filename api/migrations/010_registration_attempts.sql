CREATE TABLE registration_attempts (
    origin_key text PRIMARY KEY,
    attempt_count integer NOT NULL CHECK (attempt_count >= 0),
    expires_at timestamptz NOT NULL
);

CREATE INDEX registration_attempts_expires_at_idx
ON registration_attempts (expires_at);