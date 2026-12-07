import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { createApiHeaders } from './headers';
import { getCurrentUser } from './user';

export async function requireAccount(admin = false) {
    const user = await getCurrentUser();
    if (!user) redirect('/login');
    if (admin && user.role !== 'admin') throw new Error('Administrator access required.');
    return user;
}

export async function accountRequest(path: string, options: RequestInit = {}) {
    const token = (await cookies()).get('session')?.value;
    if (!token) redirect('/login');
    const apiUrl = process.env.API_URL;
    if (!apiUrl) throw new Error('API_URL is missing.');
    const response = await fetch(new URL(path, apiUrl), {
        ...options,
        headers: createApiHeaders({
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
        }),
        cache: 'no-store',
        signal: AbortSignal.timeout(5000),
    });
    if (response.status === 401) redirect('/login');
    return response;
}

export const profileSchema = z.object({
    id: z.number().int().positive(), email: z.string().email(),
    role: z.enum(['customer', 'admin']), displayName: z.string(),
});
export async function getProfile() {
    const response = await accountRequest('/profile');
    if (!response.ok) throw new Error('Unable to load your profile.');
    return profileSchema.parse(await response.json());
}
