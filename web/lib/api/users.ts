import 'server-only';

import type { RegisterInput } from '@/features/auth/register.schema';
import { userSchema } from '@/features/auth/user.schema';
import { createApiHeaders } from './headers';
import { getLoginOrigin } from './login-origin';

export async function registerCustomer(input: RegisterInput) {
    const apiUrl = process.env.API_URL;

    if (!apiUrl) {
        throw new Error('API_URL is missing.');
    }

    const origin = await getLoginOrigin();

    const response = await fetch(new URL('/users', apiUrl), {
        method: 'POST',
        headers: createApiHeaders({
            'Content-Type': 'application/json',
            'X-Registration-Origin': origin,
        }),
        body: JSON.stringify(input),
        cache: 'no-store',
        signal: AbortSignal.timeout(5000),
    });

    if (response.status === 409) {
        return { status: 'email-already-registered' } as const;
    }

    if (response.status === 400) {
        return { status: 'invalid-data' } as const;
    }

    if (response.status === 429) {
        return { status: 'rate-limited' } as const;
    }

    if (!response.ok) {
        throw new Error('Unable to register the customer.');
    }

    const data: unknown = await response.json();
    const user = userSchema.parse(data);

    return { status: 'created', user } as const;
}