import { createHash } from 'node:crypto';
import { isIP } from 'node:net';
import type { Pool } from 'pg';
import { recordRegistrationAttempt } from './users.repository.js';

export async function checkRegistrationLimit(
    db: Pool,
    origin: string,
) {
    const ipVersion = isIP(origin);

    if (ipVersion === 0) {
        throw new Error('Invalid registration origin.');
    }

    const normalizedOrigin = ipVersion === 6
        ? new URL(`http://[${origin}]/`).hostname
        : origin;

    const originKey = createHash('sha256')
        .update(normalizedOrigin)
        .digest('hex');

    const { attemptCount, retryAfter } =
        await recordRegistrationAttempt(db, originKey);

    return {
        allowed: attemptCount <= 5,
        retryAfter,
    };
}