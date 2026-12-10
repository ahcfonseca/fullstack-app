import 'server-only';

import { cache } from 'react';
import { cookies } from 'next/headers';
import { userSchema, type User } from '@/features/auth/user.schema';
import { createApiHeaders } from './headers';

export const getCurrentUser = cache(async (): Promise<User | null> => {
    const cookieStore = await cookies();
    const token = cookieStore.get('session')?.value;

    if (!token) {
        return null;
    }

    const apiUrl = process.env.API_URL;

    if (!apiUrl) {
        throw new Error('API_URL is missing.');
    }

    const response = await fetch(new URL('/me', apiUrl), {
        headers: createApiHeaders({
            Authorization: `Bearer ${token}`,
        }),
        cache: 'no-store',
        signal: AbortSignal.timeout(5000),
    });

    if (response.status === 401) {
        return null;
    }

    if (!response.ok) {
        throw new Error('Unable to load the current user.');
    }

    const data: unknown = await response.json();

    return userSchema.parse(data);
});
