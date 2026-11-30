import { createHash } from 'node:crypto';
import type { Pool } from 'pg';

export async function consumeLoginAttempt(db: Pool, email: string) {
    const accountKey = createHash('sha256')
        .update(email.trim().toLowerCase())
        .digest('hex');

    const result = await db.query<{
        attempt_count: number;
        expires_at: string;
        retry_after: number;
    }>(
        `INSERT INTO login_attempts
       (account_key, attempt_count, expires_at)
     VALUES ($1, 1, CURRENT_TIMESTAMP + INTERVAL '15 minutes')
     ON CONFLICT (account_key) DO UPDATE
     SET attempt_count = CASE
           WHEN login_attempts.expires_at <= CURRENT_TIMESTAMP THEN 1
           ELSE LEAST(login_attempts.attempt_count + 1, 6)
         END,
         expires_at = CASE
           WHEN login_attempts.expires_at <= CURRENT_TIMESTAMP
             THEN CURRENT_TIMESTAMP + INTERVAL '15 minutes'
           ELSE login_attempts.expires_at
         END
     RETURNING attempt_count, expires_at::text AS expires_at,
       GREATEST(
         1,
         CEIL(EXTRACT(EPOCH FROM (expires_at - CURRENT_TIMESTAMP)))
       )::integer AS retry_after`,
        [accountKey],
    );

    const attempt = result.rows[0];

    return {
        allowed: attempt.attempt_count <= 5,
        retryAfter: attempt.retry_after,
        accountKey,
        expiresAt: attempt.expires_at,
    };
}
