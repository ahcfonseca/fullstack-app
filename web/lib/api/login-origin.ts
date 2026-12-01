import 'server-only';

import { headers } from 'next/headers';
import { isIP } from 'node:net';

export async function getLoginOrigin(): Promise<string> {
    if (process.env.VERCEL !== '1') {
        if (
            process.env.NODE_ENV === 'production' &&
            process.env.E2E_TEST !== '1'
        ) {
            throw new Error('Trusted login origin is unavailable.');
        }

        return '127.0.0.1';
    }

    const requestHeaders = await headers();
    const origin = requestHeaders.get('x-forwarded-for')?.trim();

    if (!origin || isIP(origin) === 0) {
        throw new Error('Invalid trusted login origin.');
    }

    return origin;
}