import 'server-only';

import { loginResponseSchema } from '@/features/auth/login.schema';
import { createApiHeaders } from './headers';
import { getLoginOrigin } from './login-origin';

type LoginCredentials = {
    email: string;
    password: string;
};

export async function authenticateUser(credentials: LoginCredentials) {
    const apiUrl = process.env.API_URL;

    if (!apiUrl) {
        throw new Error('API_URL is missing.');
    }

    const loginOrigin = await getLoginOrigin();

    const response = await fetch(new URL('/login', apiUrl), {
        method: 'POST',
        headers: createApiHeaders({
            'Content-Type': 'application/json',
            'X-Login-Origin': loginOrigin,
        }),
        body: JSON.stringify(credentials),
        cache: 'no-store',
        signal: AbortSignal.timeout(5000),
    });

    if (response.status === 401) {
        return null;
    }

    if (!response.ok) {
        throw new Error('Authentication service is unavailable.');
    }

    const data: unknown = await response.json();

    return loginResponseSchema.parse(data);
}

export async function revokeSession(token: string): Promise<void> {
    const apiUrl = process.env.API_URL;

    if (!apiUrl) {
        throw new Error('API_URL is missing.');
    }

    const response = await fetch(new URL('/logout', apiUrl), {
        method: 'POST',
        headers: createApiHeaders({
            Authorization: `Bearer ${token}`,
        }),
        cache: 'no-store',
        signal: AbortSignal.timeout(5000),
    });

    if (!response.ok && response.status !== 401) {
        throw new Error('Unable to revoke the session.');
    }
}
