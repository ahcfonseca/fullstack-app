'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { revokeSession } from '@/lib/api/auth';

export type LogoutState = {
    error?: string;
};

export async function logoutAction(): Promise<LogoutState> {
    const cookieStore = await cookies();
    const token = cookieStore.get('session')?.value;

    if (token) {
        try {
            await revokeSession(token);
        } catch {
            return {
                error: 'Unable to sign out right now. Please try again.',
            };
        }
    }

    cookieStore.delete('session');
    redirect('/');
}
