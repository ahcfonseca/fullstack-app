import { createHash } from 'node:crypto';
import type { Pool } from 'pg';
import { recordAccountLoginAttempt } from './auth.repository.js';

export async function consumeLoginAttempt(db: Pool, email: string) {
    const accountKey = createHash('sha256')
        .update(email.trim().toLowerCase())
        .digest('hex');

    const attempt = await recordAccountLoginAttempt(db, accountKey);

    return {
        allowed: attempt.attempt_count <= 5,
        retryAfter: attempt.retry_after,
        accountKey,
        expiresAt: attempt.expires_at,
    };
}
