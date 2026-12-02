import { createHash } from 'node:crypto';
import { isIP } from 'node:net';
import type { Pool } from 'pg';

export async function consumeLoginOriginAttempt(
    db: Pool,
    origin: string,
) {

    const ipVersion = isIP(origin);

    if (ipVersion === 0) {
        throw new Error('Invalid login origin.');
    }

    const normalizedOrigin = ipVersion === 6
        ? new URL(`http://[${origin}]/`).hostname.slice(1, -1)
        : origin;

    const originKey = createHash('sha256')
        .update(normalizedOrigin)
        .digest('hex');

    const result = await db.query<{
        attempt_count: number;
        retry_after: number;
    }>(
        `INSERT INTO login_origin_attempts
            (origin_key, attempt_count, expires_at)
         VALUES ($1, 1, CURRENT_TIMESTAMP + INTERVAL '15 minutes')
         ON CONFLICT (origin_key) DO UPDATE
         SET attempt_count = CASE
               WHEN login_origin_attempts.expires_at <= CURRENT_TIMESTAMP
                 THEN 1
               ELSE LEAST(login_origin_attempts.attempt_count + 1, 31)
             END,
             expires_at = CASE
               WHEN login_origin_attempts.expires_at <= CURRENT_TIMESTAMP
                 THEN CURRENT_TIMESTAMP + INTERVAL '15 minutes'
               ELSE login_origin_attempts.expires_at
             END
         RETURNING attempt_count,
           GREATEST(
             1,
             CEIL(EXTRACT(EPOCH FROM (expires_at - CURRENT_TIMESTAMP)))
           )::integer AS retry_after`,
        [originKey],
    );

    const attempt = result.rows[0];

    return {
        allowed: attempt.attempt_count <= 30,
        retryAfter: attempt.retry_after,
    };
}
