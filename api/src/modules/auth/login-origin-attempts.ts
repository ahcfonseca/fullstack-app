import { createHash } from 'node:crypto';
import { isIP } from 'node:net';
import type { Pool } from 'pg';
import { recordOriginLoginAttempt } from './auth.repository.js';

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

    const attempt = await recordOriginLoginAttempt(db, originKey);

    return {
        allowed: attempt.attempt_count <= 30,
        retryAfter: attempt.retry_after,
    };
}
