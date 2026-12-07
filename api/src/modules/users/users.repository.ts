import type { Pool } from 'pg';

type UserProfile = {
  id: number;
  email: string;
  role: 'customer' | 'admin';
};

export async function findUserProfileById(
  db: Pool,
  userId: number,
): Promise<UserProfile | undefined> {
  const result = await db.query<UserProfile>(
    `SELECT id, email, role
     FROM users
     WHERE id = $1`,
    [userId],
  );

  return result.rows[0];
}

export async function insertCustomer(
  db: Pool,
  email: string,
  passwordHash: string,
): Promise<UserProfile> {
  const result = await db.query<UserProfile>(
    `INSERT INTO users (email, password_hash, role)
         VALUES ($1, $2, 'customer')
         RETURNING id, email, role`,
    [email, passwordHash],
  );

  return result.rows[0];
}

export async function recordRegistrationAttempt(
  db: Pool,
  originKey: string,
): Promise<{ attemptCount: number; retryAfter: number }> {
  const result = await db.query<{
    attemptCount: number;
    retryAfter: number;
  }>(
    `INSERT INTO registration_attempts
            (origin_key, attempt_count, expires_at)
         VALUES ($1, 1, CURRENT_TIMESTAMP + INTERVAL '15 minutes')
         ON CONFLICT (origin_key) DO UPDATE
         SET attempt_count = CASE
                 WHEN registration_attempts.expires_at <= CURRENT_TIMESTAMP
                 THEN 1
                 ELSE registration_attempts.attempt_count + 1
             END,
             expires_at = CASE
                 WHEN registration_attempts.expires_at <= CURRENT_TIMESTAMP
                 THEN CURRENT_TIMESTAMP + INTERVAL '15 minutes'
                 ELSE registration_attempts.expires_at
             END
         RETURNING
             attempt_count AS "attemptCount",
             GREATEST(
                 1,
                 CEIL(EXTRACT(EPOCH FROM (expires_at - CURRENT_TIMESTAMP)))
             )::integer AS "retryAfter"`,
    [originKey],
  );

  return result.rows[0];
}